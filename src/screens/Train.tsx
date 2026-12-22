import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowDown, ArrowUp, Copy, MoreHorizontal, Pencil, Play, Plus, Save, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { EX, EXERCISES, canDo } from '../data/exercises';
import { replanToday, startSession } from '../engine/actions';
import * as R from '../engine/rules';
import { db } from '../lib/db';
import { DAY_NAMES, addDays, weekday } from '../lib/dates';
import type { Routine, RoutineItem, Session } from '../lib/types';
import { useApp } from '../ui/context';
import { Field, Modal, Page, Panel, Tabs, go } from '../ui/kit';
import { Library } from './Library';

const TABS = ['Routines', 'Exercises'] as const;

const BUILTIN = ['full-a', 'full-b', 'mobility', 'cardio', 'comeback', 'boss'];

export function Train({ arg }: { arg?: string }) {
  const { profile, date, days } = useApp();
  const [tab, setTab] = useState<(typeof TABS)[number]>(arg?.startsWith('library') ? 'Exercises' : 'Routines');
  const [menu, setMenu] = useState<Routine | null>(null);
  const [edit, setEdit] = useState<Routine | null>(null);
  const [remove, setRemove] = useState<Routine | null>(null);
  const [error, setError] = useState('');
  const [dismissed, setDismissed] = useState<string[]>(() => JSON.parse(localStorage.getItem('dismissed') ?? '[]'));
  const data = useLiveQuery(async () => ({
    routines: await db.routines.toArray(),
    sessions: await db.sessions.where('status').equals('completed').sortBy('startedAt'),
    pain: await db.pain.toArray(),
  }), []);
  if (!data) return null;
  const { routines, sessions } = data;
  const history = sessions.flatMap((s: Session) => s.items);

  const suggestions = routines.filter((r) => !r.isTemplate && r.id !== 'comeback').flatMap((r) =>
    r.items.map((item, index) => ({ r, index, s: R.suggest(item, history, profile.equipment) }))
      .filter((x) => x.s && !dismissed.includes(`${x.r.id}:${x.s.key}`)));

  const dismiss = (k: string) => { const next = [...dismissed, k].slice(-200); setDismissed(next); localStorage.setItem('dismissed', JSON.stringify(next)); };
  const setSlot = async (day: number, slot: string) => {
    const schedule = [...profile.schedule]; schedule[day] = slot;
    await db.profile.put({ ...profile, schedule });
    await replanToday();
  };
  const start = async (id: string) => { try { await startSession(id); go('workout'); } catch (e) { setError((e as Error).message); } };
  const copy = (r: Routine, isTemplate: boolean) => db.routines.add({ ...structuredClone(r), id: crypto.randomUUID(), name: `${r.name} (${isTemplate ? 'template' : 'copy'})`, isTemplate });
  const used = (id: string) => profile.schedule.includes(id);
  const todayId = days.find((d) => d.date === date)?.routineId;
  // Weekdays each routine lands on over the next two weeks (covers A/B alternation).
  const scheduledDays = (id: string) => [1, 2, 3, 4, 5, 6, 0].filter((w) => Array.from({ length: 14 }, (_, i) => addDays(date, i)).some((d) => weekday(d) === w && R.routineFor(d, profile) === id)).map((w) => DAY_NAMES[w].slice(0, 3));
  const list = routines.filter((r) => r.id !== 'comeback' && r.id !== 'boss')
    .sort((a, b) => Number(b.id === todayId) - Number(a.id === todayId) || Number(!!a.isTemplate) - Number(!!b.isTemplate));
  const detail = arg?.startsWith('library/') ? arg.slice(8) : undefined;
  if (detail) return <Library arg={detail} />;

  return (
    <Page title="Training" action={<Tabs tabs={TABS} value={tab} onChange={(t) => { setTab(t); window.history.replaceState(null, '', t === 'Exercises' ? '#library' : '#train'); }} />}>
      {tab === 'Exercises' ? <Library embedded /> : (
      <>
      {error && <p className="error">{error}</p>}
      {suggestions.length > 0 && (
        <Panel title="System suggestions" className="accent">
          {suggestions.map(({ r, index, s }) => (
            <div key={`${r.id}${index}`} className="suggestion">
              <p><b>{r.name} · {EX[r.items[index].exId].name}</b><br />{s!.text}</p>
              <button className="btn primary" onClick={async () => {
                const items = r.items.map((i, k) => (k === index ? { ...i, ...s!.change } : i));
                await db.routines.put({ ...r, items }); dismiss(`${r.id}:${s!.key}`);
              }}>Apply</button>
              <button className="btn" onClick={() => dismiss(`${r.id}:${s!.key}`)}>Keep as is</button>
            </div>
          ))}
        </Panel>
      )}

      <Panel title="Routines" aside={<button className="chip-btn" onClick={() => setEdit({ id: crypto.randomUUID(), name: 'New routine', kind: 'strength', items: [] })}><Plus size={16} style={{ display: 'inline' }} /> New</button>}>
        <div>
          {list.map((r) => {
            const planned = R.planSession(r, profile, date);
            const minutes = Math.max(5, Math.round(planned.reduce((a, i) => a + i.sets * ((EX[i.exId].unit === 'sec' ? i.max : i.max * 4) + i.rest), 0) / 60) + 4);
            const when = scheduledDays(r.id);
            return (
              <div key={r.id} className={`routine ${r.id === todayId ? 'today-routine' : ''}`}>
                <div className="grow">
                  <h3>{r.name}{r.id === todayId && ' · today'}</h3>
                  <div className="meta">
                    <span>{r.items.length} exercises</span><span>{minutes} min</span><span style={{ textTransform: 'capitalize' }}>{r.isTemplate ? 'template' : r.kind}</span>
                    {when.length > 0 && <span>{when.join(', ')}</span>}
                    {r.items.some((i) => !canDo(i.exId, profile.equipment)) && <span>some need other equipment</span>}
                  </div>
                </div>
                {!r.isTemplate && <button className={`btn ${r.id === todayId ? 'primary' : ''}`} disabled={!planned.length} onClick={() => start(r.id)} aria-label={`Start ${r.name}`}><Play size={16} />Start</button>}
                <button className="icon-btn" aria-label={`Options for ${r.name}`} onClick={() => setMenu(r)}><MoreHorizontal size={18} /></button>
              </div>
            );
          })}
        </div>
      </Panel>

      <Panel>
        <details>
          <summary>Weekly schedule</summary>
          <div className="schedule">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <Field key={d} label={DAY_NAMES[d]}>
                <select value={profile.schedule[d]} onChange={(e) => setSlot(d, e.target.value)}>
                  <option value="rest">Rest</option>
                  <option value="alt-primary">Full Body A/B (A first)</option>
                  <option value="alt-secondary">Full Body B/A (B first)</option>
                  {routines.filter((r) => !r.isTemplate).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </Field>
            ))}
          </div>
        </details>
      </Panel>
      </>
      )}

      {menu && (
        <Modal title={menu.name} onClose={() => setMenu(null)}>
          <ul className="mini">{menu.items.map((i, k) => <li key={k}><span>{EX[i.exId]?.name}</span><span className="num">{i.sets}×{i.max}{EX[i.exId]?.unit === 'sec' ? 's' : ''}</span></li>)}</ul>
          <div className="pick-list">
            <button onClick={() => { setEdit(structuredClone(menu)); setMenu(null); }}><b>Edit</b><Pencil size={16} /></button>
            <button onClick={() => { copy(menu, false); setMenu(null); }}><b>Duplicate</b><Copy size={16} /></button>
            {!menu.isTemplate && <button onClick={() => { copy(menu, true); setMenu(null); }}><b>Save as template</b><Save size={16} /></button>}
            {!BUILTIN.includes(menu.id) && <button className="danger-text" style={{ alignSelf: 'stretch' }} onClick={() => { setRemove(menu); setMenu(null); }}><b>Delete</b><Trash2 size={16} /></button>}
          </div>
        </Modal>
      )}
      {edit && <Builder initial={edit} onClose={() => setEdit(null)} />}
      {remove && (
        <Modal title="Delete routine?" onClose={() => setRemove(null)}>
          <p>"{remove.name}" will be deleted. Workout history is kept.{used(remove.id) && ' Days using it become rest days.'}</p>
          <div className="row">
            <button className="btn danger" onClick={async () => {
              await db.routines.delete(remove.id);
              if (used(remove.id)) await db.profile.put({ ...profile, schedule: profile.schedule.map((s) => (s === remove.id ? 'rest' : s)) });
              await replanToday();
              setRemove(null);
            }}>Delete</button>
            <button className="btn" onClick={() => setRemove(null)}>Cancel</button>
          </div>
        </Modal>
      )}
    </Page>
  );
}

function Builder({ initial, onClose }: { initial: Routine; onClose: () => void }) {
  const { profile } = useApp();
  const [r, setR] = useState(initial);
  const items = (next: RoutineItem[]) => setR({ ...r, items: next });
  const change = (k: number, c: Partial<RoutineItem>) => items(r.items.map((i, j) => (j === k ? { ...i, ...c } : i)));
  const move = (k: number, by: number) => { const n = [...r.items]; [n[k], n[k + by]] = [n[k + by], n[k]]; items(n); };
  const options = EXERCISES.filter((e) => canDo(e.id, profile.equipment));
  const clamp = (v: string, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(Number(v) || lo)));

  return (
    <Modal title="Routine builder" onClose={onClose}>
      <Field label="Name"><input value={r.name} onChange={(e) => setR({ ...r, name: e.target.value })} maxLength={40} /></Field>
      {r.items.map((i, k) => (
        <div key={k} className="build-row">
          <select aria-label="Exercise" value={i.exId} onChange={(e) => change(k, { exId: e.target.value })}>
            {!options.some((o) => o.id === i.exId) && <option value={i.exId}>{EX[i.exId]?.name} (unavailable)</option>}
            {options.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
          {([['sets', 'Sets', 1, 8], ['min', 'Min', 1, 900], ['max', 'Max', 1, 900], ['rest', 'Rest s', 0, 300]] as const).map(([key, label, lo, hi]) => (
            <Field key={key} label={label}><input type="number" inputMode="numeric" value={i[key]} onChange={(e) => change(k, { [key]: clamp(e.target.value, lo, hi) })} /></Field>
          ))}
          <div className="row">
            <button className="icon-btn" aria-label="Move up" disabled={k === 0} onClick={() => move(k, -1)}><ArrowUp size={16} /></button>
            <button className="icon-btn" aria-label="Move down" disabled={k === r.items.length - 1} onClick={() => move(k, 1)}><ArrowDown size={16} /></button>
            <button className="icon-btn" aria-label="Remove exercise" onClick={() => items(r.items.filter((_, j) => j !== k))}><Trash2 size={16} /></button>
          </div>
        </div>
      ))}
      <div className="row between">
        <button className="btn" onClick={() => items([...r.items, { exId: 'squat', sets: 1, min: 8, max: 12, rest: 60 }])}><Plus size={16} />Add exercise</button>
        <button className="btn primary" disabled={!r.items.length || !r.name.trim()} onClick={async () => {
          await db.routines.put({ ...r, items: r.items.map((i) => ({ ...i, min: Math.min(i.min, i.max) })) });
          onClose();
        }}>Save routine</button>
      </div>
    </Modal>
  );
}
