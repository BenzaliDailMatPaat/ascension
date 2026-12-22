import { Info, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { EX } from '../data/exercises';
import { REGIONS, muscleName } from '../data/regions';
import { activityLevel, activityScore, muscleActivity } from '../engine/rules';
import { addDays, pretty, weekStart } from '../lib/dates';
import type { Muscle, Session } from '../lib/types';
import { BodyMap } from './BodyMap';
import { Empty, Modal, Panel } from './kit';

const PERIODS = [['Today', 'Today'], ['This week', 'Week'], ['Last 30 days', '30 days']] as const;
type Period = (typeof PERIODS)[number][0];
type Tint = [number, number, number, number];
const COLORS: Tint[] = [[0, 0, 0, 0], [66, 92, 150, 0.75], [57, 139, 255, 0.85], [89, 236, 255, 0.92]];
const SELECTED: Tint = [176, 132, 255, 0.96];
const LEVELS = ['None', 'Low', 'Moderate', 'High'];
/** Muscles drawn on both sides of the figure, so selecting them never needs to turn it. */
const BOTH_SIDES: Muscle[] = ['traps', 'calves'];

export function MuscleMap({ sessions, date }: { sessions: Session[]; date: string }) {
  const [period, setPeriod] = useState<Period>('This week');
  const [side, setSide] = useState<'front' | 'back'>('front');
  const [picked, setPicked] = useState<Muscle | null>(null);
  const [all, setAll] = useState(false);
  const [info, setInfo] = useState(false);
  const from = period === 'Today' ? date : period === 'This week' ? weekStart(date) : addDays(date, -29);
  const span = period === 'Today' ? 1 : period === 'This week' ? 7 : 30;
  const activity = muscleActivity(sessions, from);
  const level = (m: Muscle) => activityLevel(activityScore(activity[m]), span);

  const tint: Record<number, Tint> = {};
  for (const r of REGIONS) {
    const l = level(r.muscle);
    if (r.muscle === picked) tint[r.id] = SELECTED;
    else if (picked) tint[r.id] = l ? [COLORS[l][0], COLORS[l][1], COLORS[l][2], 0.3] : [22, 28, 44, 0.35];
    else if (l) tint[r.id] = COLORS[l];
  }

  const select = (m: Muscle | null) => {
    setAll(false); setInfo(false); setPicked(m);
    const view = REGIONS.find((r) => r.muscle === m)?.view;
    if (m && view && !BOTH_SIDES.includes(m)) setSide(view);
  };
  useEffect(() => {
    if (!picked && !info) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { setPicked(null); setInfo(false); } };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [picked, info]);

  const inRange = sessions.filter((s) => s.date >= from);
  const sets = inRange.reduce((a, s) => a + s.items.reduce((x, i) => x + i.done.length, 0), 0);
  const ranked = REGIONS.map((r) => ({ ...r, score: activityScore(activity[r.muscle]) })).sort((a, b) => b.score - a.score);
  const top = ranked[0].score;
  const trained = ranked.filter((r) => r.score);
  const sel = picked ? activity[picked] : undefined;
  const list = (rows: typeof ranked) => (
    <ul className="dist">
      {rows.map((r) => (
        <li key={r.id}><button className={picked === r.muscle ? 'on' : ''} aria-pressed={picked === r.muscle} onClick={() => select(r.muscle)}>
          <span>{r.name}</span>
          <span className="meter" aria-hidden><i style={{ width: `${top ? (r.score / top) * 100 : 0}%` }} /></span>
          <b className="num">{r.score}</b>
        </button></li>
      ))}
    </ul>
  );

  return (
    <div className="activity-grid">
      <section className={`panel map-panel ${picked ? 'picking' : ''}`}>
        <header className="panel-head">
          <div className="row">
            <h2>Muscle activity</h2>
            <button className="info-btn" aria-label="About muscle activity" aria-expanded={info} onClick={() => setInfo(!info)}><Info size={17} /></button>
          </div>
          <div className="seg">{(['front', 'back'] as const).map((s) => <button key={s} className={side === s ? 'on' : ''} onClick={() => setSide(s)}>{s === 'front' ? 'Front' : 'Back'}</button>)}</div>
        </header>
        {info && <p className="tooltip" role="tooltip">Shows which muscles your logged sets targeted. It does not measure growth, fatigue or recovery. A secondary set counts half.</p>}
        <div className="map-body">
          <BodyMap side={side} tint={tint} label={`Muscles targeted, ${side} view`} onPick={(id) => select(REGIONS.find((r) => r.id === id)?.muscle ?? null)} />
        </div>
        <div className="legend map-legend">{LEVELS.map((l, i) => <span key={l}><i className={`k-a${i}`} />{l}</span>)}</div>
        {picked && (
          <div className="muscle-pop" role="dialog" aria-label={muscleName(picked)}>
            <header className="panel-head"><h3>{muscleName(picked)}</h3><button className="icon-btn" aria-label="Close" onClick={() => setPicked(null)}><X size={16} /></button></header>
            <p className="muted">{period} · {LEVELS[level(picked)].toLowerCase()} activity</p>
            <dl className="facts">
              <dt>Completed sets</dt><dd>{(sel?.primary ?? 0) + (sel?.secondary ?? 0)}</dd>
              <dt>As primary</dt><dd>{sel?.primary ?? 0}</dd>
              <dt>As secondary</dt><dd>{sel?.secondary ?? 0}</dd>
              <dt>Last trained</dt><dd>{sel?.last ? pretty(sel.last) : 'Not yet'}</dd>
            </dl>
            {sel && Object.keys(sel.exercises).length > 0 ? (
              <ul className="log">{Object.entries(sel.exercises).sort((a, b) => b[1] - a[1]).map(([id, n]) => (
                <li key={id}><a href={`#library/${id}`}>{EX[id].name}<small>{EX[id].primary.includes(picked) ? 'Primary' : 'Secondary'}</small></a><em>{n} {n === 1 ? 'set' : 'sets'}</em></li>
              ))}</ul>
            ) : <p className="muted">No exercises for this muscle in this period.</p>}
          </div>
        )}
      </section>

      <div className="stack">
        <Panel className="summary">
          <div className="seg" role="group" aria-label="Period">{PERIODS.map(([p, short]) => <button key={p} aria-label={p} className={period === p ? 'on' : ''} onClick={() => setPeriod(p)}>{short}</button>)}</div>
          <dl className="stat-grid">
            <div><dt>Workouts</dt><dd>{inRange.filter((s) => s.items.some((i) => i.done.length)).length}</dd></div>
            <div><dt>Sets</dt><dd>{sets}</dd></div>
            <div><dt>Muscles</dt><dd>{trained.length}/{REGIONS.length}</dd></div>
            <div><dt>Most trained</dt><dd>{top ? ranked[0].name : '–'}</dd></div>
            <div><dt>Least trained</dt><dd>{top ? ranked[ranked.length - 1].name : '–'}</dd></div>
          </dl>
        </Panel>
        <Panel className="grow" title="Training distribution" aside={<span className="muted">weighted sets</span>}>
          {top ? list(trained.slice(0, 5)) : <Empty>No completed sets in this period.</Empty>}
          <button className="btn view-all" onClick={() => setAll(true)}>View all muscles</button>
        </Panel>
      </div>

      {all && (
        <Modal title="All muscles" onClose={() => setAll(false)}>
          <p className="muted">{period} · weighted sets, a secondary set counts half.</p>
          {list(ranked)}
        </Modal>
      )}
    </div>
  );
}
