import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Check, Minus, Pause, Play, Plus, Repeat, SkipForward } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { EX, alternatives } from '../data/exercises';
import { WARMUP } from '../data/program';
import { abandonSession, finishSession, saveSession, setFeedback } from '../engine/actions';
import * as R from '../engine/rules';
import { beep } from '../lib/alerts';
import { db } from '../lib/db';
import { clock } from '../lib/dates';
import type { Feedback, Session } from '../lib/types';
import { Demo } from '../three/Demo';
import { useApp } from '../ui/context';
import { Bar, Modal, go } from '../ui/kit';

const FEEDBACK: [Feedback, string][] = [['easy', 'Too easy'], ['right', 'Just right'], ['hard', 'Difficult'], ['unable', 'Unable to complete'], ['pain', 'Experienced pain']];

export function Workout() {
  const { profile, settings } = useApp();
  const loaded = useLiveQuery(async () => (await db.sessions.where('status').equals('active').first()) ?? null, []);
  const history = useLiveQuery(() => db.sessions.where('status').equals('completed').sortBy('startedAt'), []);
  const [s, setS] = useState<Session | null>(null);
  const [paused, setPaused] = useState(false);
  const [value, setValue] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [modal, setModal] = useState<'swap' | 'quit' | null>(null);
  const [warm, setWarm] = useState(true);
  const [summary, setSummary] = useState<{ counted: boolean; ratio: number; sets: number; time: number } | null>(null);
  const ref = useRef<Session | null>(null);
  ref.current = s;

  // Load the saved session once; local state is then the source of truth.
  useEffect(() => { if (loaded && !s && !summary) { setS(structuredClone(loaded)); setWarm(loaded.elapsed < 5); } }, [loaded]);

  const update = (change: (draft: Session) => void) => {
    if (!ref.current) return;
    const draft = structuredClone(ref.current);
    change(draft);
    ref.current = draft;
    setS(draft);
    saveSession(draft);
  };

  useEffect(() => {
    const h = setInterval(() => {
      setNow(Date.now());
      const cur = ref.current;
      if (!cur || paused || document.hidden) return;
      const next = { ...cur, elapsed: cur.elapsed + 1 };
      ref.current = next;
      setS(next);
      if (next.elapsed % 5 === 0) saveSession(next);
    }, 1000);
    return () => clearInterval(h);
  }, [paused]);

  // Keep the tablet screen awake while training.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const get = () => (navigator as any).wakeLock?.request('screen').then((l: any) => { lock = l; }).catch(() => {});
    get();
    document.addEventListener('visibilitychange', get);
    return () => { document.removeEventListener('visibilitychange', get); lock?.release().catch(() => {}); };
  }, []);

  const item = s?.items[s.index];
  const resting = s?.restUntil ? Math.max(0, Math.ceil((s.restUntil - now) / 1000)) : 0;

  useEffect(() => { if (item) setValue(item.min); }, [s?.index, item?.exId]);
  useEffect(() => {
    if (s?.restUntil && resting === 0) { beep('done', settings.sound); update((d) => { d.restUntil = undefined; }); }
  }, [resting, s?.restUntil]);

  if (summary) {
    return (
      <main className="workout center">
        <p className="kicker">{summary.counted ? 'Quest cleared' : summary.sets ? 'Session saved' : 'Nothing recorded'}</p>
        <h1>{summary.counted ? 'Well fought.' : 'Every set still counts.'}</h1>
        <p>{summary.sets} sets · {clock(summary.time)} · {Math.round(summary.ratio * 100)}% of the plan</p>
        {!summary.counted && <p className="muted">Complete at least half of the planned sets for quest XP.</p>}
        <p className="muted">Cool down with slow breathing and a few easy stretches.</p>
        <button className="btn primary big" onClick={() => go('home')}>Return to system</button>
      </main>
    );
  }
  if (loaded === null && !s) return <main className="workout center"><h2>No active session</h2><button className="btn primary" onClick={() => go('home')}>Go to today</button></main>;
  if (!s || !item) return null;

  const e = EX[item.exId];
  const isLast = s.index === s.items.length - 1;
  const setsDone = item.done.length >= item.sets;
  const finishedExercise = setsDone || item.skipped;
  const unit = e.unit === 'sec' ? 'seconds' : 'reps';
  const previous = [...(history ?? [])].reverse().flatMap((h) => h.items.filter((i) => i.exId === item.exId && i.done.length).map((i) => ({ date: h.date, done: i.done })))[0];
  const nextItem = s.items[s.index + 1];

  const complete = () => {
    beep('tick', settings.sound);
    update((d) => {
      const it = d.items[d.index];
      it.done.push(value);
      if (it.rest && (it.done.length < it.sets || d.index < d.items.length - 1)) d.restUntil = Date.now() + it.rest * 1000;
    });
  };
  const finish = async () => {
    const cur = ref.current!;
    ref.current = null;
    setS(null);
    const res = { sets: R.doneSets(cur), time: cur.elapsed };
    setSummary({ ...res, counted: R.countsAsWorkout(cur), ratio: R.completionRatio(cur) });
    await finishSession(cur);
  };
  const advance = () => (isLast ? finish() : update((d) => { d.index++; d.restUntil = undefined; }));
  const feedback = async (f: Feedback) => {
    const draft = structuredClone(ref.current!);
    await setFeedback(draft, draft.index, f);
    update((d) => { d.items = draft.items; });
  };

  return (
    <main className="workout">
      <header className="workout-head">
        <button className="icon-btn" aria-label="Leave workout" onClick={() => setModal('quit')}><ArrowLeft /></button>
        <div className="grow">
          <p className="kicker">{s.name} · {s.index + 1} of {s.items.length}</p>
          <Bar value={R.doneSets(s)} max={R.plannedSets(s)} label="Workout progress" />
        </div>
        <span className="timer" aria-label="Session duration">{clock(s.elapsed)}</span>
        <button className="icon-btn" aria-label={paused ? 'Resume' : 'Pause'} onClick={() => { setPaused(!paused); if (paused) update((d) => { if (d.restUntil) d.restUntil = undefined; }); }}>{paused ? <Play /> : <Pause />}</button>
      </header>

      <div className="workout-body">
        <Demo id={item.exId} compact />
        <section className="workout-panel">
          <h1>{e.name}</h1>
          <p className="muted">Set {Math.min(item.done.length + 1, item.sets)} of {item.sets} · target {item.min === item.max ? item.max : `${item.min}–${item.max}`} {unit}{e.perSide ? ' per side' : ''}</p>
          <div className="set-dots">{Array.from({ length: item.sets }, (_, i) => <span key={i} className={item.done[i] !== undefined ? 'on' : ''}>{item.done[i] ?? i + 1}</span>)}</div>

          {paused ? (
            <div className="rest-box"><small>Paused</small><button className="btn primary big" onClick={() => setPaused(false)}>Resume</button></div>
          ) : resting > 0 ? (
            <div className="rest-box" role="timer">
              <small>Rest</small><b>{clock(resting)}</b>
              <div className="row">
                <button className="btn" onClick={() => update((d) => { d.restUntil! += 15000; })}>+15s</button>
                <button className="btn primary" onClick={() => update((d) => { d.restUntil = undefined; })}>Skip rest</button>
              </div>
            </div>
          ) : finishedExercise ? (
            <>
              {!item.skipped && (
                <div className="feedback">
                  <p>How did that feel?</p>
                  {FEEDBACK.map(([f, label]) => <button key={f} className={`btn ${item.feedback === f ? 'on' : ''} ${f === 'pain' ? 'danger' : ''}`} onClick={() => feedback(f)}>{label}</button>)}
                </div>
              )}
              {item.feedback === 'pain' && <p className="error">This movement is now paused. Stop if pain continues, and seek professional advice if it persists. You can clear it later in Library.</p>}
              <button className="btn primary big" onClick={advance}>{isLast ? 'Finish workout' : `Next: ${EX[nextItem.exId].name}`}</button>
            </>
          ) : (
            <>
              <div className="stepper">
                <button aria-label="Decrease" onClick={() => setValue(Math.max(0, value - (e.unit === 'sec' ? 5 : 1)))}><Minus /></button>
                <div><b>{value}</b><small>{unit} completed</small></div>
                <button aria-label="Increase" onClick={() => setValue(value + (e.unit === 'sec' ? 5 : 1))}><Plus /></button>
              </div>
              {e.unit === 'sec' && <HoldTimer key={`${s.index}-${item.done.length}`} target={item.max} onStop={setValue} />}
              <button className="btn primary big" disabled={value <= 0} onClick={complete}><Check />Complete set</button>
            </>
          )}

          <p className="muted">
            {previous ? `Last time: ${previous.done.join(', ')} ${unit}` : 'First time on this one'}{nextItem ? ` · Next: ${EX[nextItem.exId].name}` : ''}
          </p>
          <details>
            <summary>Options and instructions</summary>
            <div className="row wrap">
              {!setsDone && <button className="btn" onClick={() => setModal('swap')}><Repeat size={16} />Substitute</button>}
              {!finishedExercise && <button className="btn" onClick={() => update((d) => { d.items[d.index].skipped = true; })}><SkipForward size={16} />Skip exercise</button>}
              {s.index > 0 && <button className="btn" onClick={() => update((d) => { d.index--; d.restUntil = undefined; })}>Previous</button>}
            </div>
            <ol className="bullets">{e.steps.map((x) => <li key={x}>{x}</li>)}</ol>
            <p><b>Breathing.</b> {e.breathing}</p>
            <p><b>Avoid:</b> {e.mistakes.join('; ')}.</p>
          </details>
          {/* Stopping for pain stays one tap away. */}
          {!setsDone && <button className="text-btn danger-text" onClick={() => feedback('pain')}>Something hurts: stop this exercise</button>}
        </section>
      </div>

      {warm && (
        <Modal title="Warm up first" onClose={() => setWarm(false)}>
          <ul className="bullets">{WARMUP.map((w) => <li key={w}>{w}</li>)}</ul>
          <button className="btn primary big" onClick={() => setWarm(false)}>Warm-up done</button>
        </Modal>
      )}
      {modal === 'swap' && (
        <Modal title={`Substitute ${e.name}`} onClose={() => setModal(null)}>
          <div className="pick-list">
            {alternatives(item.exId, profile.equipment).map((a) => (
              <button key={a.id} onClick={() => {
                update((d) => {
                  const it = d.items[d.index];
                  const target = a.unit === e.unit ? {} : a.unit === 'sec' ? { min: 10, max: 20 } : { min: 5, max: 8 };
                  // Keep sets already done under the original movement.
                  if (it.done.length) {
                    const remaining = it.sets - it.done.length;
                    it.sets = it.done.length;
                    d.items.splice(d.index + 1, 0, { ...it, ...target, exId: a.id, sets: remaining, done: [], feedback: undefined, skipped: false });
                    d.index++;
                  } else Object.assign(it, target, { exId: a.id, originalExId: it.originalExId ?? it.exId, skipped: false, feedback: undefined });
                });
                setModal(null);
              }}><b>{a.name}</b><span>Difficulty {a.difficulty}/5</span></button>
            ))}
          </div>
        </Modal>
      )}
      {modal === 'quit' && (
        <Modal title="Leave workout?" onClose={() => setModal(null)}>
          <p>Your session is saved automatically and can be resumed today.</p>
          <div className="row wrap">
            <button className="btn primary" onClick={() => { saveSession(ref.current!); go('home'); }}>Save and leave</button>
            <button className="btn" onClick={finish}>Finish now</button>
            <button className="btn danger" onClick={async () => { const cur = ref.current!; ref.current = null; go('home'); await abandonSession(cur); }}>Discard session</button>
          </div>
        </Modal>
      )}
    </main>
  );
}

function HoldTimer({ target, onStop }: { target: number; onStop: (sec: number) => void }) {
  const [start, setStart] = useState<number | null>(null);
  const [sec, setSec] = useState(0);
  useEffect(() => {
    if (!start) return;
    const h = setInterval(() => { const v = Math.floor((Date.now() - start) / 1000); setSec(v); onStop(v); }, 200);
    return () => clearInterval(h);
  }, [start]);
  return <button className="btn" onClick={() => { if (start) setStart(null); else { setSec(0); onStop(0); setStart(Date.now()); } }}>{start ? `Stop hold · ${sec}s of ${target}s` : 'Start hold timer'}</button>;
}
