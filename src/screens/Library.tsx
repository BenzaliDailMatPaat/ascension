import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Search } from 'lucide-react';
import { useState } from 'react';
import { EX, EXERCISES, canDo } from '../data/exercises';
import * as R from '../engine/rules';
import { db } from '../lib/db';
import { pretty } from '../lib/dates';
import { Demo } from '../three/Demo';
import { useApp } from '../ui/context';
import { Empty, Page, Panel, go } from '../ui/kit';

const CATEGORIES = ['All', 'Chest', 'Back', 'Shoulders', 'Arms', 'Core', 'Legs', 'Mobility', 'Full body'];
const label = (m: string) => m.replace(/([A-Z])/g, ' $1').toLowerCase();

export function Library({ arg, embedded }: { arg?: string; embedded?: boolean }) {
  const { profile } = useApp();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All');
  const data = useLiveQuery(async () => ({
    records: R.records(await db.sessions.where('status').equals('completed').toArray()),
    pain: new Set((await db.pain.toArray()).map((p) => p.exId)),
  }), []);
  if (!data) return null;

  if (arg && EX[arg]) {
    const e = EX[arg];
    const rec = data.records[arg];
    const link = (id?: string) => (id ? <button className="btn" onClick={() => go(`library/${id}`)}>{EX[id].name}</button> : <span className="muted">None</span>);
    return (
      <Page title={e.name} kicker={`${e.category} · difficulty ${e.difficulty}/5`} action={<button className="btn" onClick={() => go('library')}><ArrowLeft size={16} />Back</button>}>
        {data.pain.has(e.id) && (
          <Panel className="accent">
            <p>Paused after pain feedback. Only resume once you can move without pain.</p>
            <button className="btn" onClick={() => db.pain.delete(e.id)}>Clear pause</button>
          </Panel>
        )}
        <div className="detail">
          <Demo id={e.id} />
          <div className="stack">
            <Panel title="How to">
              <ol className="bullets">{e.steps.map((s) => <li key={s}>{s}</li>)}</ol>
              <p><b>Breathing.</b> {e.breathing}</p>
            </Panel>
            <Panel title="Common mistakes"><ul className="bullets">{e.mistakes.map((s) => <li key={s}>{s}</li>)}</ul></Panel>
            <Panel title="Details">
              <dl className="facts">
                <dt>Equipment</dt><dd>{e.equipment.length ? e.equipment.map((x) => (x === 'pullupBar' ? 'Pull-up bar' : 'Parallettes')).join(', ') : 'None'}{!canDo(e.id, profile.equipment) && ' (not in your equipment)'}</dd>
                <dt>Primary</dt><dd>{e.primary.map(label).join(', ')}</dd>
                <dt>Secondary</dt><dd>{e.secondary.map(label).join(', ') || 'None'}</dd>
                <dt>Easier</dt><dd>{link(e.easier)}</dd>
                <dt>Harder</dt><dd>{link(e.harder)}</dd>
                <dt>Record</dt><dd>{rec ? `${rec.best} ${e.unit} on ${pretty(rec.date)} (${rec.sessions} sessions)` : 'No record yet'}</dd>
              </dl>
            </Panel>
          </div>
        </div>
      </Page>
    );
  }

  const found = EXERCISES.filter((e) => (cat === 'All' || e.category === cat) && `${e.name} ${e.primary.join(' ')}`.toLowerCase().includes(q.toLowerCase()));
  const list = (
    <Panel>
      <div className="search"><Search size={18} /><input aria-label="Search exercises" placeholder="Search by name or muscle" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <select aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value)}>{CATEGORIES.map((c) => <option key={c} value={c}>{c === 'All' ? 'All categories' : c}</option>)}</select>
      {found.length ? (
        CATEGORIES.slice(1).filter((c) => found.some((e) => e.category === c)).map((c) => (
          <section key={c}>
            <h2 className="group">{c}</h2>
            <ul className="ex-list">
              {found.filter((e) => e.category === c).map((e) => (
                <li key={e.id}>
                  <a href={`#library/${e.id}`}>
                    <b>{e.name}</b>
                    <small>{data.pain.has(e.id) ? 'Paused' : !canDo(e.id, profile.equipment) ? 'Needs equipment' : `Level ${e.difficulty}`}</small>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))
      ) : <Empty>No exercise matches that search.</Empty>}
    </Panel>
  );
  return embedded ? list : <Page title="Library">{list}</Page>;
}
