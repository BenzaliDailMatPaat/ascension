import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Lock } from 'lucide-react';
import { useState } from 'react';
import { EX, canDo } from '../data/exercises';
import { PATHS, SKILLS, type SkillNode } from '../data/skills';
import * as R from '../engine/rules';
import { db } from '../lib/db';
import { useApp } from '../ui/context';
import { Modal, Panel, go } from '../ui/kit';

const ROW = 112; // px between tiers
const NODE = 74;

export function SkillTree() {
  const { profile } = useApp();
  const [path, setPath] = useState('Push');
  const [open, setOpen] = useState<SkillNode | null>(null);
  const sessions = useLiveQuery(() => db.sessions.where('status').equals('completed').toArray(), []);
  if (!sessions) return null;
  const states = R.skillStates(sessions);
  const records = R.records(sessions);
  const nodes = SKILLS.filter((s) => s.path === path);
  const tiers = [...new Set(nodes.map((n) => n.tier))].sort((a, b) => a - b);
  // Nodes share their tier's width evenly; x is a percentage, y is pixels.
  const place = Object.fromEntries(nodes.map((n) => {
    const row = nodes.filter((m) => m.tier === n.tier);
    return [n.id, { x: ((row.indexOf(n) + 0.5) / row.length) * 100, y: tiers.indexOf(n.tier) * ROW }];
  }));
  const height = (tiers.length - 1) * ROW + NODE;
  const goal = (n: SkillNode) => `${n.target} ${EX[n.id].unit === 'sec' ? 'seconds' : 'reps'} in a set, on 2 separate days`;

  return (
    <Panel>
      <div className="row between wrap">
        <div className="chips">{PATHS.map((p) => <button key={p} className={p === path ? 'on' : ''} onClick={() => setPath(p)}>{p}</button>)}</div>
        <span className="muted">{nodes.filter((n) => states[n.id] === 'mastered').length} of {nodes.length} mastered</span>
      </div>
      <div className="tree" style={{ height }} key={path}>
        <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" aria-hidden="true">
          {nodes.flatMap((n) => n.pre.filter((p) => place[p]).map((p) => {
            const a = place[p], b = place[n.id];
            const mid = (a.y + NODE + b.y) / 2;
            return <path key={`${p}-${n.id}`} className={states[p] === 'mastered' ? 'lit' : ''} d={`M${a.x} ${a.y + NODE} C${a.x} ${mid} ${b.x} ${mid} ${b.x} ${b.y}`} />;
          }))}
        </svg>
        {nodes.map((n) => {
          const state = states[n.id];
          return (
            <button key={n.id} className={`node ${state}`} style={{ left: `${place[n.id].x}%`, top: place[n.id].y }} onClick={() => setOpen(n)}>
              <b>{EX[n.id].name}</b>
              <small>
                {state === 'locked' && <Lock size={12} />}{state === 'mastered' && <Check size={13} />}{state}
                {state === 'learning' && <span className="pips">{[0, 1].map((i) => <i key={i} className={i < (records[n.id]?.hits ?? 0) ? 'on' : ''} />)}</span>}
              </small>
            </button>
          );
        })}
      </div>
      {open && (
        <Modal title={EX[open.id].name} onClose={() => setOpen(null)}>
          <p className="muted" style={{ textTransform: 'capitalize' }}>{states[open.id]}</p>
          <dl className="facts">
            <dt>Mastery</dt><dd>{goal(open)}</dd>
            <dt>Your best</dt><dd>{records[open.id]?.best ?? 'None yet'}{records[open.id] ? ` · ${Math.min(2, records[open.id].hits)}/2 qualifying days` : ''}</dd>
            <dt>Requires</dt><dd>{open.pre.length ? open.pre.map((p) => `${EX[p].name} mastered${states[p] === 'mastered' ? ' (done)' : ''}`).join(', ') : 'Nothing'}</dd>
            {!canDo(open.id, profile.equipment) && <><dt>Equipment</dt><dd>You have not confirmed the equipment for this.</dd></>}
          </dl>
          <button className="btn primary" onClick={() => go(`library/${open.id}`)}>Open exercise guide</button>
        </Modal>
      )}
    </Panel>
  );
}
