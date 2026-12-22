/** Everything that writes to the database goes through here. */
import { ACHIEVEMENTS, type Stats } from '../data/achievements';
import { EX } from '../data/exercises';
import { DEFAULT_MEALS, DEFAULT_ROUTINES, DEFAULT_SCHEDULE } from '../data/program';
import { DEFAULT_SETTINGS, db } from '../lib/db';
import { addDays, range, sleepMinutes, today, weekStart } from '../lib/dates';
import type { Feedback, Meal, Profile, Session, Sleep, XpEvent } from '../lib/types';
import * as R from './rules';

export interface Notice { kind: 'xp' | 'level' | 'achievement' | 'rank' | 'info'; title: string; body: string }
type Listener = (n: Notice) => void;
let listener: Listener = () => {};
export const onNotice = (l: Listener) => { listener = l; };
const notify = (n: Notice) => listener(n);

export const totalXp = async () => (await db.xp.toArray()).reduce((a, e) => a + e.amount, 0);

/** Grants XP once per key. Returns false if this reward was already given. */
export async function award(e: XpEvent) {
  const before = R.levelFor(await totalXp()).level;
  const fresh = await db.transaction('rw', db.xp, async () => {
    if (await db.xp.get(e.key)) return false;
    await db.xp.add(e);
    return true;
  });
  if (!fresh) return false;
  notify({ kind: 'xp', title: `+${e.amount} XP`, body: e.label });
  const after = R.levelFor(await totalXp()).level;
  if (after > before) notify({ kind: 'level', title: `Level ${after}`, body: 'Your growth has been recorded.' });
  return true;
}

export async function createPlayer(p: Omit<Profile, 'id' | 'schedule' | 'startDate'>, trainingDays: number[], results: Record<string, number>, now = new Date()) {
  const date = today(now);
  // Keep the default weekly shape; drop unselected days and give extra selected days light work.
  const schedule = DEFAULT_SCHEDULE.map((slot, d) => (!trainingDays.includes(d) ? 'rest' : slot === 'rest' ? 'mobility' : slot));
  const swap = R.startingAdjustments(results);
  const routines = DEFAULT_ROUTINES.map((r) => ({ ...r, items: r.items.map((i) => ({ ...i, exId: swap[i.exId] ?? i.exId })) }));
  await db.transaction('rw', [db.profile, db.settings, db.progress, db.routines, db.savedMeals, db.trials, db.days], async () => {
    await db.profile.put({ ...p, id: 'me', schedule, startDate: date });
    await db.settings.put(DEFAULT_SETTINGS);
    await db.progress.put({ id: 'p', rank: 0, title: null, lastReconciled: date, comeback: false });
    await db.routines.bulkPut(routines);
    await db.savedMeals.bulkAdd(DEFAULT_MEALS.map((m) => ({ ...m })));
    await db.trials.add({ date, kind: 'awakening', results });
  });
  await reconcile(now);
}

/** Brings history up to date after midnight or after days with the app closed. Safe to run repeatedly. */
export async function reconcile(now = new Date()) {
  const date = today(now);
  await db.transaction('rw', [db.profile, db.progress, db.days, db.sessions, db.pauses], async () => {
    const profile = await db.profile.get('me');
    const progress = await db.progress.get('p');
    if (!profile || !progress) return;
    const pauses = await db.pauses.toArray();
    const sessions = await db.sessions.toArray();

    // Expire stale sessions. One touched in the last 3 hours may be finishing just past midnight.
    for (const s of sessions) {
      if (s.status === 'active' && s.date < date && now.getTime() - s.updatedAt > 3 * 3600e3) {
        s.status = 'abandoned';
        await db.sessions.put(s);
      }
    }

    // If the device clock moved backwards, leave history alone.
    const from = progress.lastReconciled < date ? progress.lastReconciled : date;
    for (const d of range(from, date)) {
      const existing = await db.days.get(d);
      if (existing && (existing.status === 'completed' || (d < date && existing.status !== 'pending'))) continue;
      const routineId = R.routineFor(d, profile);
      const trained = sessions.some((s) => s.date === d && s.status === 'completed' && R.countsAsWorkout(s));
      const status = trained ? 'completed'
        : R.isPaused(d, pauses) ? 'paused'
        : !routineId ? 'rest'
        // The day you awaken is never counted against you.
        : d >= date || d === profile.startDate ? 'pending' : 'missed';
      // A first-day session that never happened is simply a rest day in history.
      await db.days.put({ date: d, routineId, status: status === 'pending' && d < date ? 'rest' : status });
    }

    const days = await db.days.toArray();
    if (!progress.comeback && R.trailingMisses(days, progress.comebackClearedThrough) >= 3) progress.comeback = true;
    if (date > progress.lastReconciled) progress.lastReconciled = date;
    await db.progress.put(progress);
  });
  await evaluate(now);
}

export async function stats(): Promise<Stats> {
  const [sessions, days, progress, trials, xp] = await Promise.all([
    db.sessions.toArray(), db.days.toArray(), db.progress.get('p'), db.trials.toArray(), db.xp.toArray(),
  ]);
  const done = sessions.filter((s) => s.status === 'completed').sort((a, b) => a.startedAt - b.startedAt);
  const rec = R.records(done);
  const fromTrials = (k: string) => Math.max(0, ...trials.map((t) => t.results[k] ?? 0));
  const best: Record<string, number> = {};
  let prBeaten = 0;
  for (const s of done) for (const i of s.items) {
    if (!i.done.length) continue;
    const top = Math.max(...i.done);
    if (best[i.exId] !== undefined && top > best[i.exId]) prBeaten++;
    best[i.exId] = Math.max(best[i.exId] ?? 0, top);
  }
  return {
    workouts: done.filter(R.countsAsWorkout).length,
    bestStreak: R.bestStreak(days),
    fullPushups: Math.max(rec['pushup']?.best ?? 0, fromTrials('pushup')),
    pullups: Math.max(rec['pullup']?.best ?? 0, fromTrials('pullup')),
    rank: progress?.rank ?? 0,
    mastered: Object.values(R.skillStates(done)).filter((s) => s === 'mastered').length,
    prBeaten,
    comebacks: xp.filter((e) => e.key.startsWith('comeback:')).length,
  };
}

export interface WeeklyQuest { id: string; name: string; value: number; goal: number }
export async function weeklyQuests(date: string): Promise<WeeklyQuest[]> {
  const from = weekStart(date), to = addDays(from, 6);
  const [profile, settings, days, water, sleeps] = await Promise.all([
    db.profile.get('me'), db.settings.get('s'), db.days.where('date').between(from, to, true, true).toArray(),
    db.water.where('date').between(from, to, true, true).toArray(), db.sleep.where('date').between(from, to, true, true).toArray(),
  ]);
  const planned = profile ? profile.schedule.filter((s) => s !== 'rest').length : 5;
  const perDay: Record<string, number> = {};
  for (const w of water) perDay[w.date] = (perDay[w.date] ?? 0) + w.ml;
  return [
    { id: 'train', name: 'Complete training days', value: days.filter((d) => d.status === 'completed').length, goal: Math.max(1, Math.min(4, planned)) },
    { id: 'water', name: 'Reach your water goal', value: Object.values(perDay).filter((v) => v >= (settings?.waterGoal ?? 2000)).length, goal: 4 },
    { id: 'sleep', name: 'Record your sleep', value: sleeps.length, goal: 5 },
  ];
}

/** Checks every derived reward. Unique keys make repeat calls harmless. */
export async function evaluate(now = new Date()) {
  const date = today(now);
  if (!(await db.profile.get('me'))) return;
  for (const q of await weeklyQuests(date)) {
    if (q.value >= q.goal) await award({ key: `weekly:${weekStart(date)}:${q.id}`, date, amount: R.XP.weekly, label: `Weekly quest: ${q.name}` });
  }
  const s = await stats();
  for (const a of ACHIEVEMENTS) {
    if (!a.test(s) || (await db.unlocks.get(a.id))) continue;
    await db.unlocks.put({ id: a.id, date });
    notify({ kind: 'achievement', title: a.name, body: a.title ? `New title unlocked: ${a.title}` : a.desc });
    await award({ key: `ach:${a.id}`, date, amount: R.XP.achievement, label: `Achievement: ${a.name}` });
  }
}

// ---------- Workouts ----------
export async function startSession(routineId: string, now = new Date(), comeback = false): Promise<Session> {
  const active = await db.sessions.where('status').equals('active').first();
  if (active) return active;
  const [routine, profile, pain] = await Promise.all([db.routines.get(routineId), db.profile.get('me'), db.pain.toArray()]);
  if (!routine || !profile) throw new Error('Routine not found.');
  const blocked = new Set(pain.map((p) => p.exId));
  const items = R.planSession(routine, profile, today(now)).filter((i) => !blocked.has(i.exId));
  if (!items.length) throw new Error('No exercises available. Check your equipment and paused movements.');
  const s: Session = {
    id: crypto.randomUUID(), date: today(now), routineId, name: routine.name, status: 'active',
    startedAt: now.getTime(), updatedAt: now.getTime(), elapsed: 0, index: 0, comeback,
    items: items.map((i) => ({ ...i, done: [] })),
  };
  await db.sessions.add(s);
  return s;
}

export const saveSession = (s: Session, now = Date.now()) => db.sessions.put({ ...s, updatedAt: now });

export async function setFeedback(s: Session, index: number, feedback: Feedback) {
  s.items[index].feedback = feedback;
  if (feedback === 'pain') {
    await db.pain.put({ exId: s.items[index].exId, date: s.date });
    s.items[index].skipped = true;
  }
}

export async function finishSession(s: Session, now = new Date()) {
  const done: Session = { ...s, status: 'completed', endedAt: now.getTime(), updatedAt: now.getTime(), restUntil: undefined };
  if (R.doneSets(done) === 0) {
    await db.sessions.put({ ...done, status: 'abandoned' });
    return { counted: false, ratio: 0 };
  }
  await db.sessions.put(done);
  const ratio = R.completionRatio(done);
  const counted = R.countsAsWorkout(done);
  const day = await db.days.get(done.date);
  const scheduled = !!day?.routineId;
  const progress = await db.progress.get('p');

  if (done.comeback && progress?.comeback && counted) {
    // Forgive only the gap since the last completed day, not older history.
    const earlier = await db.days.where('date').below(done.date).reverse().toArray();
    for (const d of earlier) {
      if (d.status === 'completed') break;
      if (d.status === 'missed') await db.days.put({ ...d, recovered: true });
    }
    await db.progress.put({ ...progress, comeback: false, comebackClearedThrough: addDays(done.date, -1) });
    await award({ key: `comeback:${done.date}`, date: done.date, amount: R.XP.comeback, label: 'Comeback quest complete. Streak restored.' });
  }
  if (counted) {
    await db.days.put({ date: done.date, routineId: day?.routineId ?? null, status: 'completed' });
    const base = scheduled ? R.XP.workout : R.XP.extra;
    await award({ key: `workout:${done.date}`, date: done.date, amount: Math.round(base * ratio), label: done.name });
    // On-time bonus only when finished on the scheduled date.
    if (scheduled && today(now) === done.date) await award({ key: `ontime:${done.date}`, date: done.date, amount: R.XP.onTime, label: 'Daily quest bonus' });
  }
  await evaluate(now);
  return { counted, ratio };
}

export const abandonSession = (s: Session) => db.sessions.put({ ...s, status: 'abandoned' });

// ---------- Daily logs ----------
async function syncReward(key: string, met: boolean, date: string, amount: number, label: string) {
  if (met) await award({ key, date, amount, label });
  else await db.xp.delete(key); // undoing the log removes its reward
}

export async function syncWater(date: string) {
  const goal = (await db.settings.get('s'))?.waterGoal ?? 2000;
  const total = (await db.water.where('date').equals(date).toArray()).reduce((a, w) => a + w.ml, 0);
  await syncReward(`water:${date}`, total >= goal, date, R.XP.water, 'Hydration goal reached');
}
export async function addWater(ml: number, now = new Date()) {
  if (!(ml > 0 && ml <= 3000)) throw new Error('Enter an amount between 1 and 3000 ml.');
  const date = today(now);
  await db.water.add({ date, ml: Math.round(ml), at: now.getTime() });
  await syncWater(date);
  await evaluate(now);
}
export async function undoWater(now = new Date()) {
  const date = today(now);
  const last = (await db.water.where('date').equals(date).sortBy('at')).pop();
  if (last?.id) await db.water.delete(last.id);
  await syncWater(date);
}

async function syncMeals(date: string) {
  const slots = new Set((await db.meals.where('date').equals(date).toArray()).map((m) => m.slot));
  await syncReward(`meals:${date}`, slots.size >= 3, date, R.XP.meals, 'Three meals logged');
}
export async function addMeal(meal: Omit<Meal, 'id' | 'date'>, now = new Date()) {
  const date = today(now);
  await db.meals.add({ ...meal, date });
  await syncMeals(date);
  await evaluate(now);
}
export async function removeMeal(id: number) {
  const m = await db.meals.get(id);
  await db.meals.delete(id);
  if (m) await syncMeals(m.date);
}

export async function saveSleep(s: Omit<Sleep, 'minutes' | 'date'>, now = new Date()) {
  const date = today(now); // keyed by the morning you woke up
  await db.sleep.put({ ...s, date, minutes: sleepMinutes(s.bed, s.wake) });
  await award({ key: `sleep:${date}`, date, amount: R.XP.sleep, label: 'Sleep recorded' });
  await evaluate(now);
}

export async function completeRecovery(now = new Date()) {
  const date = today(now);
  await award({ key: `recovery:${date}`, date, amount: R.XP.recovery, label: 'Recovery quest' });
}

// ---------- Rank, pauses ----------
export async function attemptRank(results: Record<string, number>, now = new Date()) {
  const [progress, profile] = await Promise.all([db.progress.get('p'), db.profile.get('me')]);
  if (!progress || !profile) return { ok: false, reason: 'No player.' };
  const verdict = R.judgeTrial(progress.rank, R.levelFor(await totalXp()).level, results, profile.equipment);
  const date = today(now);
  await db.trials.add({ date, kind: 'rank', rank: progress.rank + 1, results, passed: verdict.ok });
  if (verdict.ok) {
    const rank = progress.rank + 1;
    await db.progress.put({ ...progress, rank });
    notify({ kind: 'rank', title: `${R.RANKS[rank]} Rank`, body: 'Rank trial passed.' });
    await award({ key: `rank:${rank}`, date, amount: R.XP.rank, label: `Promoted to ${R.RANKS[rank]} rank` });
    await evaluate(now);
  }
  return verdict;
}

export async function startPause(reason: 'Illness' | 'Injury' | 'Other', now = new Date()) {
  const date = today(now);
  if ((await db.pauses.toArray()).some((p) => !p.end)) return;
  await db.pauses.add({ start: date, reason });
  const d = await db.days.get(date);
  if (d && d.status !== 'completed') await db.days.put({ ...d, status: 'paused' });
}
export async function endPause(now = new Date()) {
  const date = today(now);
  for (const p of await db.pauses.toArray()) {
    if (p.end) continue;
    if (p.start >= date) await db.pauses.delete(p.id!);
    else await db.pauses.put({ ...p, end: addDays(date, -1) });
  }
  const d = await db.days.get(date);
  if (d?.status === 'paused') await db.days.put({ ...d, status: d.routineId ? 'pending' : 'rest' });
  await reconcile(now);
}

/** After editing the schedule, today's unfinished quest follows the new plan. Past days are untouched. */
export async function replanToday(now = new Date()) {
  const date = today(now);
  const [profile, d] = await Promise.all([db.profile.get('me'), db.days.get(date)]);
  if (!profile || !d || d.status === 'completed' || d.status === 'paused') return;
  const routineId = R.routineFor(date, profile);
  await db.days.put({ date, routineId, status: routineId ? 'pending' : 'rest' });
}

export const exerciseName = (id: string) => EX[id]?.name ?? id;
