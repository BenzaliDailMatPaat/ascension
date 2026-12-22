import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Droplets, Flame, Moon, Play, Utensils } from 'lucide-react';
import { useState } from 'react';
import { ACHIEVEMENTS } from '../data/achievements';
import { EX } from '../data/exercises';
import { addMeal, addWater, completeRecovery, endPause, saveSleep, startPause, startSession, undoWater } from '../engine/actions';
import * as R from '../engine/rules';
import { db } from '../lib/db';
import { DAY_NAMES, addDays, duration, manilaTime, pretty, weekStart, weekday } from '../lib/dates';
import type { Meal, Routine, RoutineItem, Session, Sleep } from '../lib/types';
import { useApp } from '../ui/context';
import { ExerciseSheet } from '../ui/ExerciseSheet';
import { Bar, Field, Mark, Modal, Page, Ring, go } from '../ui/kit';
import { Thumb } from '../ui/Thumb';

const target = (i: RoutineItem) => `${i.sets} × ${i.min === i.max ? i.max : `${i.min}–${i.max}`}${EX[i.exId].unit === 'sec' ? 's' : ''}`;
const estimate = (plan: RoutineItem[]) => Math.max(5, Math.round(plan.reduce((a, i) => a + i.sets * ((EX[i.exId].unit === 'sec' ? i.max : i.max * 4) + i.rest), 0) / 60) + 4);

export function Home() {
  const { date, profile, settings, progress, days, xp, level, streak } = useApp();
  const [error, setError] = useState('');
  const [sheet, setSheet] = useState<'pause' | 'meal' | 'sleep' | null>(null);
  const [exercise, setExercise] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const live = useLiveQuery(async () => {
    const [routines, active, sessions, water, meals, sleep, pauses] = await Promise.all([
      db.routines.toArray(), db.sessions.where('status').equals('active').first(), db.sessions.where('status').equals('completed').toArray(),
      db.water.where('date').equals(date).toArray(), db.meals.where('date').equals(date).toArray(), db.sleep.get(date), db.pauses.toArray(),
    ]);
    return { routines, active, sessions, water: water.reduce((a, w) => a + w.ml, 0), meals, sleep, paused: pauses.some((p) => !p.end) };
  }, [date]);
  if (!live) return null;

  const record = days.find((d) => d.date === date);
  const rest = !record?.routineId;
  const comeback = progress.comeback && !live.paused;
  const todays = live.sessions.filter((s) => s.date === date).sort((a, b) => b.startedAt - a.startedAt);
  // The card is about the running session, else today's finished one, else the plan.
  const session: Session | undefined = live.active ?? todays.find((s) => s.routineId === record?.routineId) ?? todays[0];
  const routine = live.routines.find((r) => r.id === (comeback ? 'comeback' : record?.routineId));
  const plan: (RoutineItem & { done?: number[]; skipped?: boolean })[] = session ? session.items : routine ? R.planSession(routine, profile, date) : [];
  const finished = session?.status === 'completed';
  const setsDone = session ? R.doneSets(session) : 0;
  const setsPlanned = session ? R.plannedSets(session) : plan.reduce((a, i) => a + i.sets, 0);
  const exercisesDone = plan.filter((i) => (i.done?.length ?? 0) >= i.sets).length;
  const earned = xp.filter((e) => e.date === date).reduce((a, e) => a + e.amount, 0);
  const recovered = xp.some((e) => e.key === `recovery:${date}`);
  const slots = new Set(live.meals.map((m) => m.slot)).size;
  const title = ACHIEVEMENTS.find((a) => a.id === progress.title)?.title;
  const restState = !session && !comeback && (rest || live.paused);

  const begin = async (id: string, back = false) => {
    try { await startSession(id, new Date(), back); go('workout'); } catch (e) { setError((e as Error).message); }
  };

  return (
    <Page>
      <header className="player">
        <div className="emblem"><Mark size={32} /></div>
        <div className="who">
          <small>{DAY_NAMES[weekday(date)]}, {pretty(date, { month: 'long', day: 'numeric' })}</small>
          <h1>{profile.name}</h1>
          {title && <span className="title-tag">{title}</span>}
        </div>
        <div className="xp">
          <div className="row between"><span>Level {level.level}</span><span className="num">{level.into} / {level.need} XP</span></div>
          <Bar value={level.into} max={level.need} label="Experience" />
        </div>
        <div className="stat"><b>{progress.rank ? R.RANKS[progress.rank] : '–'}</b><small>{progress.rank ? 'Rank' : 'Unranked'}</small></div>
        <div className="stat"><b><Flame size={18} color="#ffb65c" />{streak}</b><small>Streak</small></div>
      </header>

      <div className="week">
        {Array.from({ length: 7 }, (_, i) => addDays(weekStart(date), i)).map((d) => {
          const rec = days.find((x) => x.date === d);
          const id = rec ? rec.routineId : d >= profile.startDate ? R.routineFor(d, profile) : null;
          const status = rec?.status ?? (d < profile.startDate ? 'none' : id ? 'upcoming' : 'rest');
          return (
            <button key={d} className={`day ${status} ${d === date ? 'now' : ''}`} onClick={() => setPreview(d)} aria-label={`${pretty(d)}: ${status}`}>
              <small>{DAY_NAMES[weekday(d)].slice(0, 3)}</small>
              <b>{Number(d.slice(8))}</b>
              <i />
            </button>
          );
        })}
      </div>

      <div className="today">
        <section className={`panel workout-card ${finished ? '' : 'accent'}`}>
          {restState ? (
            <>
              <p className="kicker">{live.paused ? 'Quests paused' : 'Scheduled rest'}</p>
              <h2>{live.paused ? 'Recover first' : 'Recovery day'}</h2>
              <p className="muted">{live.paused ? 'Your streak is protected while paused.' : 'Take an easy walk or a few gentle stretches. Your streak is safe.'}</p>
              <div className="actions">
                {live.paused ? <button className="btn primary big" onClick={() => endPause()}>I am ready again</button> : (
                  <>
                    <button className="btn primary big" disabled={recovered} onClick={() => completeRecovery()}>{recovered ? <><Check size={18} />Recovery recorded</> : `Mark recovery done · +${R.XP.recovery} XP`}</button>
                    <button className="btn" onClick={() => begin('mobility')}>Optional mobility</button>
                  </>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="row between wrap">
                <h2>{session?.name ?? routine?.name ?? 'Training'}</h2>
                <span className="tag">{finished ? 'Completed' : comeback ? 'Comeback' : routine?.kind ?? 'training'}</span>
              </div>
              <div className="meta num">
                <span>{plan.length} exercises</span>
                <span>{finished ? `${Math.max(1, Math.round(session!.elapsed / 60))} min trained` : `about ${estimate(plan)} min`}</span>
                <span>{finished ? `+${earned} XP today` : `+${comeback ? R.XP.comeback : R.XP.workout + R.XP.onTime} XP`}</span>
              </div>
              <div className="row">
                <div className="grow"><Bar value={setsDone} max={setsPlanned} label="Workout progress" /></div>
                <span className="muted num">{exercisesDone}/{plan.length}</span>
              </div>
              <ol className="ex-rows">
                {plan.map((i, n) => {
                  const done = i.done?.length ?? 0;
                  const full = done >= i.sets;
                  return (
                    <li key={`${i.exId}-${n}`}>
                      <button className={`ex-row ${full ? 'done' : ''}`} onClick={() => setExercise(i.exId)}>
                        <span className="n">{String(n + 1).padStart(2, '0')}</span>
                        <Thumb id={i.exId} />
                        <span className="name">{EX[i.exId].name}{done > 0 && <small>{i.done!.join(', ')} {EX[i.exId].unit}</small>}{i.skipped && <small>Skipped</small>}</span>
                        <span className="target">{target(i)}</span>
                        <span className={`tick ${full ? 'full' : done ? 'part' : ''}`} aria-label={full ? 'Done' : done ? 'Partly done' : 'Not done'}>{full && <Check size={13} strokeWidth={3} />}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
              <div className="actions">
                {finished ? <button className="btn big" onClick={() => go('stats')}><Check size={18} />Done for today · See progress</button>
                  : <button className="btn primary big" onClick={() => (live.active ? go('workout') : routine && begin(routine.id, comeback))}><Play size={20} />{live.active ? 'Resume workout' : 'Start workout'}</button>}
              </div>
              {comeback && !session && <p className="muted">One short, easy session restores your streak.</p>}
            </>
          )}
          {error && <p className="error">{error}</p>}
        </section>

        <div className="essentials">
          <section className={`panel widget ${live.water >= settings.waterGoal ? 'done' : ''}`}>
            <div className="top">
              <Ring value={live.water} max={settings.waterGoal} />
              <div>
                <h3 className="row"><Droplets size={15} />Hydration</h3>
                <div className="value">{live.water}<small> / {settings.waterGoal} ml</small></div>
                <span className="xp-note">{live.water >= settings.waterGoal ? 'Goal reached' : `+${R.XP.water} XP at goal`}</span>
              </div>
            </div>
            <div className="row">
              <button className="chip-btn grow" onClick={() => addWater(250)}>+250 ml</button>
              <button className="chip-btn" disabled={!live.water} onClick={() => undoWater()}>Undo</button>
            </div>
          </section>
          <section className={`panel widget ${slots >= 3 ? 'done' : ''}`}>
            <div className="top">
              <Ring value={Math.min(3, slots)} max={3} />
              <div>
                <h3 className="row"><Utensils size={15} />Meals</h3>
                <div className="value">{Math.min(3, slots)}<small> / 3 logged</small></div>
                <span className="xp-note">{slots >= 3 ? 'All logged' : `+${R.XP.meals} XP for three`}</span>
              </div>
            </div>
            <div className="row">
              <button className="chip-btn grow" onClick={() => setSheet('meal')}>Quick log</button>
              <button className="chip-btn" onClick={() => go('fuel')}>Details</button>
            </div>
          </section>
          <section className={`panel widget ${live.sleep ? 'done' : ''}`}>
            <div className="top">
              <Ring value={live.sleep?.minutes ?? 0} max={480} />
              <div>
                <h3 className="row"><Moon size={15} />Sleep</h3>
                <div className="value">{live.sleep ? duration(live.sleep.minutes) : '–'}</div>
                <span className="xp-note">{live.sleep ? `Quality ${live.sleep.quality}/5${live.sleep.minutes < 420 || live.sleep.energy <= 2 ? ' · keep today easy' : ''}` : `+${R.XP.sleep} XP to record`}</span>
              </div>
            </div>
            <div className="row">
              <button className="chip-btn grow" onClick={() => setSheet('sleep')}>{live.sleep ? 'Quick edit' : 'Record sleep'}</button>
              <button className="chip-btn" onClick={() => go('fuel/sleep')}>Details</button>
            </div>
          </section>
        </div>
      </div>

      {!live.paused && <button className="text-btn" style={{ alignSelf: 'center' }} onClick={() => setSheet('pause')}>Ill or injured? Pause quests</button>}

      {exercise && <ExerciseSheet id={exercise} onClose={() => setExercise(null)} />}
      {preview && <DayPreview date={preview} sessions={live.sessions.filter((s) => s.date === preview)} routines={live.routines} onClose={() => setPreview(null)} />}
      {sheet === 'meal' && <MealSheet onClose={() => setSheet(null)} />}
      {sheet === 'sleep' && <SleepSheet current={live.sleep} onClose={() => setSheet(null)} />}
      {sheet === 'pause' && (
        <Modal title="Pause quests" onClose={() => setSheet(null)}>
          <p>Days while paused do not count as missed. For pain that persists, please see a health professional.</p>
          <div className="row">{(['Illness', 'Injury', 'Other'] as const).map((r) => <button key={r} className="btn" onClick={() => { startPause(r); setSheet(null); }}>{r}</button>)}</div>
        </Modal>
      )}
    </Page>
  );
}

function DayPreview({ date: d, sessions, routines, onClose }: { date: string; sessions: Session[]; routines: Routine[]; onClose: () => void }) {
  const { date, profile, days } = useApp();
  const rec = days.find((x) => x.date === d);
  const id = rec ? rec.routineId : d >= profile.startDate ? R.routineFor(d, profile) : null;
  const routine = routines.find((r) => r.id === id);
  const status = rec?.status ?? (d < profile.startDate ? 'Before you started' : id ? 'Planned' : 'Rest day');
  return (
    <Modal title={`${DAY_NAMES[weekday(d)]}, ${pretty(d)}`} onClose={onClose}>
      <p className="muted" style={{ textTransform: 'capitalize' }}>{status}</p>
      {sessions.length ? sessions.map((s) => (
        <div key={s.id}>
          <h3>{s.name}</h3>
          <ul className="log">{s.items.map((i, k) => <li key={k}><span>{EX[i.exId]?.name}</span><em>{i.done.length ? `${i.done.join(', ')} ${EX[i.exId]?.unit}` : 'not done'}</em></li>)}</ul>
        </div>
      )) : routine && d >= date ? (
        <div>
          <h3>{routine.name}</h3>
          <ul className="log">{R.planSession(routine, profile, d).map((i, k) => <li key={k}><span>{EX[i.exId].name}</span><em>{target(i)}</em></li>)}</ul>
        </div>
      ) : <p className="muted">{id && d < date ? 'No workout was recorded.' : 'Nothing scheduled.'}</p>}
    </Modal>
  );
}

function MealSheet({ onClose }: { onClose: () => void }) {
  const hour = Number(manilaTime().slice(0, 2));
  const [slot, setSlot] = useState<Meal['slot']>(hour < 11 ? 'Breakfast' : hour < 16 ? 'Lunch' : 'Dinner');
  const [name, setName] = useState('');
  return (
    <Modal title="Quick log a meal" onClose={onClose}>
      <div className="chips">{(['Breakfast', 'Lunch', 'Dinner', 'Snack'] as const).map((s) => <button key={s} className={slot === s ? 'on' : ''} onClick={() => setSlot(s)}>{s}</button>)}</div>
      <Field label="What did you eat? (optional)"><input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Rice, egg and vegetables" /></Field>
      <button className="btn primary big" onClick={async () => { await addMeal({ slot, name: name.trim() || slot }); onClose(); }}>Log meal</button>
    </Modal>
  );
}

function SleepSheet({ current, onClose }: { current?: Sleep; onClose: () => void }) {
  const [s, setS] = useState({ bed: current?.bed ?? '22:30', wake: current?.wake ?? '06:30', quality: current?.quality ?? 3, energy: current?.energy ?? 3 });
  return (
    <Modal title="Last night's sleep" onClose={onClose}>
      <div className="grid2">
        <Field label="Bedtime"><input type="time" value={s.bed} onChange={(e) => setS({ ...s, bed: e.target.value })} /></Field>
        <Field label="Wake time"><input type="time" value={s.wake} onChange={(e) => setS({ ...s, wake: e.target.value })} /></Field>
      </div>
      {(['quality', 'energy'] as const).map((k) => (
        <div key={k} className="field">
          <span>{k === 'quality' ? 'Sleep quality' : 'Energy now'}</span>
          <div className="seg">{[1, 2, 3, 4, 5].map((n) => <button key={n} className={s[k] === n ? 'on' : ''} onClick={() => setS({ ...s, [k]: n })}>{n}</button>)}</div>
        </div>
      ))}
      <button className="btn primary big" disabled={!s.bed || !s.wake} onClick={async () => { await saveSleep(s); onClose(); }}>Save sleep</button>
    </Modal>
  );
}
