/** Pure game rules. No database access here, so everything is easy to test. */
import { EX, canDo } from '../data/exercises';
import { SKILLS } from '../data/skills';
import { diffDays, weekStart, weekday } from '../lib/dates';
import type {
  Attr, DayRecord, Equipment, Muscle, Pause, Profile, Routine, RoutineItem, Session, SessionItem, Trial,
} from '../lib/types';

// ---------- XP and levels ----------
export const XP = { workout: 120, onTime: 30, extra: 40, water: 15, meals: 15, sleep: 10, recovery: 20, weekly: 80, achievement: 50, rank: 300, comeback: 60 };

/** XP needed to go from `level` to the next one. Grows with level. */
export const xpToNext = (level: number) => Math.round(150 * Math.pow(level, 1.35) / 10) * 10;
export function levelFor(total: number) {
  let level = 1, rest = total;
  while (rest >= xpToNext(level)) rest -= xpToNext(level++);
  return { level, into: rest, need: xpToNext(level) };
}

// ---------- Schedule ----------
/** Which routine is scheduled on a date. A/B slots swap every Monday-based week. */
export function routineFor(date: string, p: Pick<Profile, 'schedule' | 'startDate'>): string | null {
  const slot = p.schedule[weekday(date)];
  if (!slot || slot === 'rest') return null;
  if (!slot.startsWith('alt-')) return slot;
  const week = Math.floor(diffDays(weekStart(p.startDate), date) / 7);
  const even = ((week % 2) + 2) % 2 === 0;
  return (slot === 'alt-primary') === even ? 'full-a' : 'full-b';
}

export const isPaused = (date: string, pauses: Pause[]) => pauses.some((p) => date >= p.start && (!p.end || date <= p.end));

/** First week is one set; equipment the player does not have is swapped for something they can do. */
export function planSession(routine: Routine, profile: Pick<Profile, 'equipment' | 'startDate'>, date: string): RoutineItem[] {
  const intro = diffDays(profile.startDate, date) < 7;
  const out: RoutineItem[] = [];
  for (const item of routine.items) {
    let exId = item.exId;
    if (!canDo(exId, profile.equipment)) {
      const sub = EX[exId]?.category === 'Back' ? 'superman' : EX[exId]?.easier;
      if (!sub || !canDo(sub, profile.equipment)) continue;
      exId = sub;
    }
    const swapped = exId !== item.exId;
    out.push({ ...item, exId, sets: intro ? 1 : item.sets, ...(swapped && exId === 'superman' ? { min: 6, max: 10 } : {}) });
  }
  return out;
}

// ---------- Sessions ----------
export const plannedSets = (s: Session) => s.items.reduce((a, i) => a + i.sets, 0);
export const doneSets = (s: Session) => s.items.reduce((a, i) => a + i.done.length, 0);
export const completionRatio = (s: Session) => (plannedSets(s) ? Math.min(1, doneSets(s) / plannedSets(s)) : 0);
/** A workout counts when at least half of the planned sets were done. */
export const countsAsWorkout = (s: Session) => completionRatio(s) >= 0.5;

// ---------- Streak and comeback ----------
/** Completed training days in a row. Rest, paused and recovered days do not break it; today pending does not either. */
export function streak(days: DayRecord[]) {
  let n = 0;
  for (const d of [...days].sort((a, b) => (a.date < b.date ? 1 : -1))) {
    if (d.status === 'completed') n++;
    else if (d.status === 'missed' && !d.recovered) break;
  }
  return n;
}
export function bestStreak(days: DayRecord[]) {
  let best = 0, n = 0;
  for (const d of [...days].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    if (d.status === 'completed') best = Math.max(best, ++n);
    else if (d.status === 'missed' && !d.recovered) n = 0;
  }
  return best;
}
/** Consecutive missed scheduled workouts at the end of history. */
export function trailingMisses(days: DayRecord[], after = '') {
  let n = 0;
  for (const d of [...days].sort((a, b) => (a.date < b.date ? 1 : -1))) {
    if (d.date <= after || d.status === 'completed') break;
    if (d.status === 'missed' && !d.recovered) n++;
  }
  return n;
}

// ---------- Attributes (game statistics, not clinical measurements) ----------
export const ATTRS: Attr[] = ['STR', 'END', 'AGI', 'BAL', 'MOB', 'DIS'];
export const ATTR_NAMES: Record<Attr, string> = { STR: 'Strength', END: 'Endurance', AGI: 'Agility', BAL: 'Balance', MOB: 'Mobility', DIS: 'Discipline' };

export function attributePoints(sessions: Session[], days: DayRecord[], logs = 0) {
  const p: Record<Attr, number> = { STR: 0, END: 0, AGI: 0, BAL: 0, MOB: 0, DIS: 0 };
  for (const s of sessions) {
    if (s.status !== 'completed') continue;
    for (const i of s.items) for (const [a, w] of Object.entries(EX[i.exId]?.attrs ?? {})) p[a as Attr] += i.done.length * (w ?? 0);
  }
  p.DIS = days.filter((d) => d.status === 'completed').length * 4 + logs;
  return p;
}
export const attrValue = (points: number) => 1 + Math.floor(Math.sqrt(points) * 1.5);

// ---------- Personal records ----------
export interface Best { best: number; date: string; sessions: number; hits: number }
export function records(sessions: Session[]) {
  const out: Record<string, Best> = {};
  const hitDays = new Set<string>(); // one mastery hit per exercise per day
  for (const s of [...sessions].filter((x) => x.status === 'completed').sort((a, b) => a.startedAt - b.startedAt)) {
    for (const i of s.items) {
      if (!i.done.length) continue;
      const top = Math.max(...i.done);
      const r = (out[i.exId] ??= { best: 0, date: s.date, sessions: 0, hits: 0 });
      r.sessions++;
      const target = SKILLS.find((k) => k.id === i.exId)?.target;
      if (target && top >= target && !hitDays.has(`${i.exId}:${s.date}`)) { r.hits++; hitDays.add(`${i.exId}:${s.date}`); }
      if (top > r.best) { r.best = top; r.date = s.date; }
    }
  }
  return out;
}

export type SkillState = 'locked' | 'available' | 'learning' | 'mastered';
export function skillStates(sessions: Session[]): Record<string, SkillState> {
  const rec = records(sessions);
  const out: Record<string, SkillState> = {};
  const mastered = (id: string) => (rec[id]?.hits ?? 0) >= 2;
  for (const k of SKILLS) {
    out[k.id] = mastered(k.id) ? 'mastered' : rec[k.id] ? 'learning' : k.pre.every(mastered) ? 'available' : 'locked';
  }
  return out;
}

// ---------- Hunter rank ----------
export const RANKS = ['Unranked', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS'];
export interface Req { key: string; label: string; min: number; unit: string; needsBar?: boolean }
const r = (key: string, label: string, min: number, unit = 'reps', needsBar = false): Req => ({ key, label, min, unit, needsBar });

/** RANK_TRIALS[n] is the trial that promotes from rank n to n+1. */
export const RANK_TRIALS: { level: number; reqs: Req[] }[] = [
  { level: 2, reqs: [r('incline', 'Incline push-ups', 8), r('squat', 'Bodyweight squats', 12), r('plank', 'Plank hold', 20, 'sec')] },
  { level: 5, reqs: [r('knee', 'Knee push-ups', 12), r('squat', 'Bodyweight squats', 20), r('plank', 'Plank hold', 35, 'sec'), r('assisted', 'Foot-assisted pull-ups', 5, 'reps', true)] },
  { level: 9, reqs: [r('pushup', 'Full push-ups', 8), r('squat', 'Bodyweight squats', 30), r('plank', 'Plank hold', 60, 'sec'), r('negative', 'Negative pull-ups (3s+ lowering)', 3, 'reps', true)] },
  { level: 14, reqs: [r('pushup', 'Full push-ups', 20), r('lunge', 'Reverse lunges per leg', 20), r('plank', 'Plank hold', 90, 'sec'), r('pullup', 'Pull-ups', 3, 'reps', true)] },
  { level: 20, reqs: [r('pushup', 'Full push-ups', 30), r('pullup', 'Pull-ups', 8, 'reps', true), r('legraise', 'Hanging leg raises', 8, 'reps', true), r('lsit', 'L-sit hold', 10, 'sec')] },
  { level: 27, reqs: [r('diamond', 'Diamond push-ups', 20), r('pullup', 'Pull-ups', 12, 'reps', true), r('pistol', 'Pistol squats per leg', 5), r('lsit', 'L-sit hold', 20, 'sec')] },
  { level: 35, reqs: [r('archer', 'Archer push-ups per side', 8), r('pullup', 'Pull-ups', 18, 'reps', true), r('muscleup', 'Muscle-ups', 1, 'reps', true), r('lsit', 'L-sit hold', 30, 'sec')] },
  { level: 45, reqs: [r('onearm', 'One-arm push-ups per side', 3), r('muscleup', 'Muscle-ups', 5, 'reps', true), r('dragon', 'Dragon flags', 5)] },
];

export function judgeTrial(rank: number, level: number, results: Record<string, number>, equipment: Equipment[]) {
  const trial = RANK_TRIALS[rank];
  if (!trial) return { ok: false, reason: 'You already hold the highest rank.' };
  if (level < trial.level) return { ok: false, reason: `Reach level ${trial.level} to attempt this trial.` };
  if (trial.reqs.some((q) => q.needsBar) && !equipment.includes('pullupBar')) return { ok: false, reason: 'This trial needs a confirmed pull-up bar.' };
  const failed = trial.reqs.filter((q) => (results[q.key] ?? 0) < q.min);
  return failed.length ? { ok: false, reason: `Not yet: ${failed.map((f) => f.label).join(', ')}.` } : { ok: true, reason: 'Trial passed.' };
}

// ---------- Adaptive difficulty ----------
export interface Suggestion { exId: string; text: string; change: Partial<RoutineItem>; key: string }

/** Transparent rules. Nothing is applied until the player confirms. */
export function suggest(item: RoutineItem, history: SessionItem[], equipment: Equipment[]): Suggestion | null {
  const h = history.filter((i) => i.exId === item.exId && i.feedback); // oldest first
  const last = h[h.length - 1]?.feedback;
  const prev = h[h.length - 2]?.feedback;
  const e = EX[item.exId];
  if (!last || !e || last === 'pain') return null;
  const step = e.unit === 'sec' ? 5 : 2;
  const make = (text: string, change: Partial<RoutineItem>): Suggestion => ({ exId: item.exId, text, change, key: `${item.exId}:${h.length}` });
  if (last === 'easy' && prev === 'easy') {
    if (item.max >= (e.unit === 'sec' ? 60 : 15) && e.harder && canDo(e.harder, equipment))
      return make(`Easy twice in a row at the top of the range. Progress to ${EX[e.harder].name}.`, { exId: e.harder, min: e.unit === 'sec' ? 10 : 4, max: e.unit === 'sec' ? 20 : 8 });
    return make(`Easy twice in a row. Raise the target to ${item.min + step}-${item.max + step}.`, { min: item.min + step, max: item.max + step });
  }
  if (last === 'unable' || (last === 'hard' && (prev === 'hard' || prev === 'unable'))) {
    if (e.easier && canDo(e.easier, equipment)) return make(`This has been a struggle. Switch to ${EX[e.easier].name} to build up.`, { exId: e.easier });
    return make('This has been a struggle. Lower the target slightly.', { min: Math.max(1, item.min - step), max: Math.max(2, item.max - step) });
  }
  return null;
}

// ---------- Assessment ----------
export function startingAdjustments(results: Record<string, number>): Record<string, string> {
  const swap: Record<string, string> = {};
  // Undefined means skipped: keep the gentle default.
  if (results.pushup !== undefined && results.pushup < 4) swap['knee-pushup'] = 'incline-pushup';
  if (results.pushup !== undefined && results.pushup === 0) swap['incline-pushup'] = 'wall-pushup';
  if (results.assisted !== undefined && results.assisted === 0) swap['assisted-pullup'] = 'scap-pull';
  return swap;
}

export const monthlyDue = (date: string, trials: Trial[]) =>
  !trials.some((t) => (t.kind === 'monthly' || t.kind === 'awakening') && t.date.slice(0, 7) === date.slice(0, 7));

// ---------- Muscle activity (which muscles the logged sets targeted, not growth or fatigue) ----------
export interface Activity { primary: number; secondary: number; exercises: Record<string, number>; days: string[]; last?: string }

/** Completed sets per muscle for sessions dated `from` or later. `last` looks at all history. */
export function muscleActivity(sessions: Session[], from: string) {
  const out: Partial<Record<Muscle, Activity>> = {};
  for (const s of sessions) for (const item of s.items) {
    const e = EX[item.exId], sets = item.done.length;
    if (!e || !sets) continue;
    for (const kind of ['primary', 'secondary'] as const) for (const m of e[kind]) {
      const a = (out[m] ??= { primary: 0, secondary: 0, exercises: {}, days: [] });
      if (!a.last || s.date > a.last) a.last = s.date;
      if (s.date < from) continue;
      a[kind] += sets;
      a.exercises[e.id] = (a.exercises[e.id] ?? 0) + sets;
      if (!a.days.includes(s.date)) a.days.push(s.date);
    }
  }
  return out;
}
/** A secondary set counts half. */
export const activityScore = (a?: Activity) => (a ? a.primary + a.secondary / 2 : 0);
/** 0 none, 1 low, 2 moderate, 3 high. Thresholds grow with the length of the period. */
export function activityLevel(score: number, days: number) {
  const [moderate, high] = days <= 1 ? [3, 6] : days <= 7 ? [6, 12] : [20, 48];
  return !score ? 0 : score < moderate ? 1 : score < high ? 2 : 3;
}
