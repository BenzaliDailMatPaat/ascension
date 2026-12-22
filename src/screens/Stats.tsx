import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { EX } from '../data/exercises';
import * as R from '../engine/rules';
import { db } from '../lib/db';
import { addDays, clock, duration, monthKey, pretty, range, weekStart, weekday } from '../lib/dates';
import type { Body, DayRecord, PainFlag, Pause, Session, Sleep, Water } from '../lib/types';
import { useApp } from '../ui/context';
import { Bar, Empty, Page, Panel, Tabs, go } from '../ui/kit';
import { MuscleMap } from '../ui/MuscleMap';

const Chart = lazy(() => import('../ui/Chart'));
const TABS = ['Overview', 'Performance', 'History'] as const;
const RANGES = [['7 days', 7], ['30 days', 30], ['90 days', 90], ['All time', 0]] as const;
const rate = (days: DayRecord[]) => {
  const done = days.filter((d) => d.status === 'completed' && d.routineId).length;
  return { done, due: done + days.filter((d) => d.status === 'missed').length };
};
const volume = (s: Session, unit: 'reps' | 'sec') => s.items.filter((i) => EX[i.exId]?.unit === unit).reduce((a, i) => a + i.done.reduce((x, y) => x + y, 0), 0);

interface Data { sessions: Session[]; water: Water[]; sleep: Sleep[]; body: Body[]; logs: number; pauses: Pause[]; pain: PainFlag[]; photos: number }

export function Stats() {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Overview');
  const data = useLiveQuery<Data>(async () => ({
    sessions: await db.sessions.where('status').equals('completed').sortBy('startedAt'),
    water: await db.water.toArray(), sleep: await db.sleep.orderBy('date').toArray(), body: await db.body.orderBy('date').toArray(),
    logs: (await db.meals.count()) + (await db.sleep.count()), pauses: await db.pauses.toArray(), pain: await db.pain.toArray(),
    photos: await db.photos.count(),
  }), []);
  if (!data) return null;
  return (
    <Page title="Progress" action={<Tabs tabs={TABS} value={tab} onChange={setTab} />}>
      {tab === 'Overview' ? <Overview data={data} /> : tab === 'Performance' ? <Performance data={data} /> : <History data={data} />}
    </Page>
  );
}

function Overview({ data }: { data: Data }) {
  const { date, days, streak } = useApp();
  const start = weekStart(date);
  const week = rate(days.filter((d) => d.date >= start));
  const month = rate(days.filter((d) => monthKey(d.date) === monthKey(date)));
  // 16 weeks, one column per week, Monday at the top.
  const heat = range(addDays(start, -105), addDays(start, 6));

  return (
    <>
      <div className="tiles compact">
        {[['Total workouts', data.sessions.filter(R.countsAsWorkout).length], ['Current streak', streak], ['This week', week.due ? `${week.done}/${week.due}` : '–'], ['This month', month.due ? `${Math.round((month.done / month.due) * 100)}%` : '–']].map(([l, v]) => (
          <div key={l}><small>{l}</small><b>{v}</b></div>
        ))}
      </div>
      <MuscleMap sessions={data.sessions} date={date} />
      <Panel className="consistency" title="Consistency" aside={<div className="legend"><span><i className="k-done" />Trained</span><span><i className="k-miss" />Missed</span><span><i className="k-rest" />Rest</span><span>16 weeks</span></div>}>
        <div className="heat">{heat.map((d) => <span key={d} title={pretty(d)} className={`${days.find((x) => x.date === d)?.status ?? ''} ${d === date ? 'now' : ''}`} />)}</div>
      </Panel>
    </>
  );
}

interface Metric { id: string; label: string; unit: string; how: 'sum' | 'max' | 'mean'; points: [string, number][] }

function Performance({ data }: { data: Data }) {
  const { date, xp } = useApp();
  const [id, setId] = useState('sets');
  const [span, setSpan] = useState<number>(30);
  const records = R.records(data.sessions);
  const states = Object.values(R.skillStates(data.sessions));
  const fromSessions = (f: (s: Session) => number) => data.sessions.map((s) => [s.date, f(s)] as [string, number]).filter(([, v]) => v > 0);
  const metrics: Metric[] = [
    { id: 'sets', label: 'Sets completed', unit: 'sets', how: 'sum', points: fromSessions(R.doneSets) },
    { id: 'reps', label: 'Total repetitions', unit: 'reps', how: 'sum', points: fromSessions((s) => volume(s, 'reps')) },
    { id: 'hold', label: 'Total hold time', unit: 'sec', how: 'sum', points: fromSessions((s) => volume(s, 'sec')) },
    { id: 'xp', label: 'XP earned', unit: 'XP', how: 'sum', points: xp.map((e) => [e.date, e.amount]) },
    ...Object.keys(records).map((ex): Metric => ({
      id: `ex:${ex}`, label: `${EX[ex]?.name}: best set`, unit: EX[ex]?.unit ?? '', how: 'max',
      points: fromSessions((s) => Math.max(0, ...s.items.filter((i) => i.exId === ex).flatMap((i) => i.done))),
    })),
    { id: 'water', label: 'Water', unit: 'ml', how: 'sum', points: data.water.map((w) => [w.date, w.ml]) },
    { id: 'sleep', label: 'Sleep', unit: 'hours', how: 'mean', points: data.sleep.map((s) => [s.date, Math.round(s.minutes / 6) / 10]) },
    { id: 'weight', label: 'Body weight', unit: 'kg', how: 'mean', points: data.body.filter((b) => b.weightKg).map((b) => [b.date, b.weightKg!]) },
  ];
  const metric = metrics.find((m) => m.id === id) ?? metrics[0];

  const combine = (list: number[]) => (!list.length ? null
    : metric.how === 'sum' ? list.reduce((a, b) => a + b, 0)
    : metric.how === 'max' ? Math.max(...list)
    : Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10);
  const from = span ? addDays(date, 1 - span) : '';
  const inside = metric.points.filter(([d]) => d >= from);
  const current = combine(inside.map((p) => p[1]));
  const previous = span ? combine(metric.points.filter(([d]) => d >= addDays(from, -span) && d < from).map((p) => p[1])) : null;
  // Long ranges are grouped by week so the line stays readable. Sleep and water are summed or averaged per day first.
  const weekly = span === 0 || span > 30;
  const buckets = new Map<string, number[]>();
  for (const [d, v] of [...inside].sort((a, b) => a[0].localeCompare(b[0]))) {
    const key = weekly ? weekStart(d) : d;
    buckets.set(key, [...(buckets.get(key) ?? []), v]);
  }
  const series = [...buckets].map(([d, v]) => ({ name: pretty(d), value: combine(v)! }));
  const delta = current !== null && previous !== null ? Math.round((current - previous) * 10) / 10 : null;

  return (
    <>
      <Panel>
        <div className="row wrap between">
          <select aria-label="Metric" style={{ maxWidth: 320 }} value={metric.id} onChange={(e) => setId(e.target.value)}>
            {metrics.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
          <div className="seg tabs">{RANGES.map(([l, n]) => <button key={l} className={span === n ? 'on' : ''} onClick={() => setSpan(n)}>{l}</button>)}</div>
        </div>
        <div>
          <span className="big-value">{current ?? '–'}</span> <span className="muted">{metric.unit}{metric.how === 'max' ? ' best' : metric.how === 'mean' ? ' average' : ' total'}</span>
          {delta !== null && <p className={`delta ${delta > 0 && metric.id !== 'weight' ? 'up' : ''}`}>{delta > 0 ? '+' : ''}{delta} {metric.unit} compared with the {span} days before</p>}
        </div>
        {series.length >= 2 ? (
          <Suspense fallback={<div className="chart" />}><Chart data={series} unit={metric.unit} /></Suspense>
        ) : (
          <Empty>{series.length ? 'One data point so far.' : 'Nothing recorded in this period.'} A trend line appears once there are {weekly ? 'two weeks' : 'two days'} of records.</Empty>
        )}
      </Panel>
      <div className="split">
        <Panel title="Personal records">
          {Object.keys(records).length ? (
            <ul className="log">{Object.entries(records).map(([ex, r]) => <li key={ex}><a href={`#library/${ex}`}>{EX[ex]?.name}<small>{pretty(r.date)} · {r.sessions} session{r.sessions > 1 ? 's' : ''}</small></a><b className="num">{r.best} {EX[ex]?.unit}</b></li>)}</ul>
          ) : <Empty>Finish a workout to set your first records.</Empty>}
        </Panel>
        <div className="stack">
          <Panel title="Skill mastery" aside={<button className="chip-btn" onClick={() => go('player/skills')}>Tree</button>}>
            <div className="row between"><span className="big-value">{states.filter((s) => s === 'mastered').length}</span><span className="muted">mastered · {states.filter((s) => s === 'learning').length} in training</span></div>
          </Panel>
          <Panel title="Physique photos">
            <p className="muted">{data.photos ? `${data.photos} stored privately on this device.` : 'Optional. Photos never leave this device.'}</p>
            <button className="btn" onClick={() => go('fuel/body')}>{data.photos ? 'Compare photos' : 'Add a photo'}</button>
          </Panel>
        </div>
      </div>
    </>
  );
}

function History({ data }: { data: Data }) {
  const { date, days, xp } = useApp();
  const [month, setMonth] = useState(monthKey(date));
  const [picked, setPicked] = useState(date);
  const first = `${month}-01`;
  const length = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();
  const shift = (n: number) => setMonth(monthKey(n < 0 ? addDays(first, -1) : addDays(first, length)));
  const months = [...new Set(days.map((d) => monthKey(d.date)))].reverse();
  const dayXp = xp.filter((e) => e.date === picked);
  const daySessions = data.sessions.filter((s) => s.date === picked);
  const recoveries = xp.filter((e) => e.key.startsWith('recovery:'));
  const seconds = data.sessions.reduce((a, s) => a + s.elapsed, 0);
  const noRecovery = !data.pauses.length && !data.pain.length && !recoveries.length && !data.sleep.length;

  return (
    <div className="split">
      <Panel title={pretty(first, { month: 'long', year: 'numeric' })} aside={
        <div className="row">
          <button className="icon-btn" aria-label="Previous month" onClick={() => shift(-1)}><ChevronLeft size={18} /></button>
          <button className="icon-btn" aria-label="Next month" disabled={month >= monthKey(date)} onClick={() => shift(1)}><ChevronRight size={18} /></button>
        </div>}>
        <div className="calendar">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <small key={i}>{d}</small>)}
          {Array.from({ length: (weekday(first) + 6) % 7 }, (_, i) => <span key={`x${i}`} />)}
          {range(first, addDays(first, length - 1)).map((d) => (
            <button key={d} className={`${days.find((x) => x.date === d)?.status ?? ''} ${d === date ? 'now' : ''} ${d === picked ? 'picked' : ''}`} onClick={() => setPicked(d)}>{Number(d.slice(8))}</button>
          ))}
        </div>
        <h3>{pretty(picked, { weekday: 'long', month: 'short', day: 'numeric' })}</h3>
        {daySessions.length || dayXp.length ? (
          <ul className="log">
            {daySessions.map((s) => <li key={s.id}><span>{s.name}<small>{R.doneSets(s)} sets · {clock(s.elapsed)}</small></span></li>)}
            {dayXp.map((e) => <li key={e.key}><span>{e.label}</span><em>+{e.amount} XP</em></li>)}
          </ul>
        ) : <p className="muted">Nothing recorded on this day.</p>}
      </Panel>

      <Panel title="Logs" aside={<span className="muted">best streak {R.bestStreak(days)} · {duration(Math.floor(seconds / 60))} trained</span>}>
        <details open>
          <summary>Workouts</summary>
          {data.sessions.length ? <ul className="log">{[...data.sessions].reverse().slice(0, 25).map((x) => (
            <li key={x.id} className="history"><details><summary><span>{x.name} <small>{pretty(x.date)} · {R.doneSets(x)} sets · {clock(x.elapsed)}</small></span></summary>
              {x.items.filter((i) => i.done.length).map((i, k) => <p key={k} className="muted">{EX[i.exId]?.name}: {i.done.join(', ')} {EX[i.exId]?.unit}</p>)}
            </details></li>
          ))}</ul> : <Empty>Your workouts will be listed here.</Empty>}
        </details>
        <details>
          <summary>Monthly summaries</summary>
          <ul className="log">{months.map((m) => {
            const r = rate(days.filter((d) => monthKey(d.date) === m));
            return <li key={m}><span>{pretty(`${m}-01`, { month: 'long', year: 'numeric' })}<small>{r.done} workouts · {r.due - r.done} missed</small></span><em>{xp.filter((e) => monthKey(e.date) === m).reduce((a, e) => a + e.amount, 0)} XP</em></li>;
          })}</ul>
        </details>
        <details>
          <summary>XP history</summary>
          {xp.length ? <ul className="log">{[...xp].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40).map((e) => <li key={e.key}><span>{e.label}<small>{pretty(e.date)}</small></span><em>+{e.amount}</em></li>)}</ul> : <Empty>No XP yet.</Empty>}
        </details>
        <details>
          <summary>Recovery history</summary>
          <ul className="log">
            {data.pauses.map((p) => <li key={p.id}><span>Paused: {p.reason}<small>{pretty(p.start)} to {p.end ? pretty(p.end) : 'now'}</small></span></li>)}
            {data.pain.map((p) => <li key={p.exId}><span>{EX[p.exId]?.name}<small>Paused after pain, {pretty(p.date)}</small></span></li>)}
            {[...recoveries].reverse().slice(0, 14).map((e) => <li key={e.key}><span>Recovery day<small>{pretty(e.date)}</small></span><em>+{e.amount} XP</em></li>)}
            {[...data.sleep].reverse().slice(0, 14).map((s) => <li key={s.date}><span>Sleep<small>{pretty(s.date)} · quality {s.quality}/5</small></span><em>{duration(s.minutes)}</em></li>)}
          </ul>
          {noRecovery && <Empty>Rest days, sleep and pauses appear here.</Empty>}
        </details>
      </Panel>
    </div>
  );
}
