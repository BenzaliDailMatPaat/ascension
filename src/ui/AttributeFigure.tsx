import { useState } from 'react';
import { EX } from '../data/exercises';
import { ATTR_NAMES, attrValue, attributePoints } from '../engine/rules';
import type { Attr, DayRecord, Session } from '../lib/types';
import { BodyMap } from './BodyMap';
import { Bar, Modal } from './kit';

const LEFT: Attr[] = ['STR', 'END', 'BAL'];
const RIGHT: Attr[] = ['DIS', 'AGI', 'MOB'];
const ABOUT: Record<Attr, string> = {
  STR: 'Grows from completed sets of pushing, pulling and leg strength exercises.',
  END: 'Grows from completed sets of holds, high-repetition and conditioning exercises.',
  BAL: 'Grows from completed sets of single-side, support and balance exercises.',
  AGI: 'Grows from completed sets of dynamic exercises.',
  MOB: 'Grows from completed sets of mobility exercises.',
  DIS: 'Grows from days you completed, plus one point for every five meal or sleep logs.',
};
/** Where the current value starts, and how far the next one is, in attribute points. */
const progressOf = (points: number) => {
  const v = attrValue(points);
  const from = Math.ceil(((v - 1) / 1.5) ** 2), to = Math.ceil((v / 1.5) ** 2);
  return { value: v, from, to, need: to - points };
};

export function AttributeFigure({ sessions, days, logs }: { sessions: Session[]; days: DayRecord[]; logs: number }) {
  const [open, setOpen] = useState<Attr | null>(null);
  const points = attributePoints(sessions, days, logs);
  const column = (list: Attr[], side: string) => (
    <ul className={`attr-col ${side}`}>
      {list.map((a) => {
        const p = progressOf(points[a]);
        return (
          <li key={a}>
            <button onClick={() => setOpen(a)}>
              <small>{ATTR_NAMES[a]}</small><b>{p.value}</b>
              <span className="meter" aria-hidden><i style={{ width: `${((points[a] - p.from) / (p.to - p.from)) * 100}%` }} /></span>
            </button>
          </li>
        );
      })}
    </ul>
  );
  const sources = open && open !== 'DIS'
    ? Object.entries(sessions.flatMap((s) => s.items).reduce<Record<string, number>>((acc, i) => {
      const gain = i.done.length * (EX[i.exId]?.attrs[open] ?? 0);
      if (gain) acc[i.exId] = (acc[i.exId] ?? 0) + gain;
      return acc;
    }, {})).sort((a, b) => b[1] - a[1]).slice(0, 5)
    : [];
  return (
    <>
      <div className="figure">
        {column(LEFT, 'left')}
        <div className="figure-body"><BodyMap label="Anatomical figure of the player" /></div>
        {column(RIGHT, 'right')}
      </div>
      {open && (
        <Modal title={ATTR_NAMES[open]} onClose={() => setOpen(null)}>
          <span className="big-value">{progressOf(points[open]).value}</span>
          <p>{ABOUT[open]}</p>
          <Bar value={points[open] - progressOf(points[open]).from} max={progressOf(points[open]).to - progressOf(points[open]).from} label="Progress to the next point" />
          <p className="muted">{progressOf(points[open]).need} more attribute points to reach {progressOf(points[open]).value + 1}. A game statistic, not a body measurement.</p>
          {sources.length > 0 && <ul className="log">{sources.map(([id, gain]) => <li key={id}><span>{EX[id].name}</span><em>+{gain}</em></li>)}</ul>}
          {open !== 'DIS' && !sources.length && <p className="muted">No completed sets contribute yet.</p>}
          {open === 'DIS' && <ul className="log"><li><span>Completed days</span><em>+{days.filter((d) => d.status === 'completed').length * 4}</em></li><li><span>Meal and sleep logs</span><em>+{logs}</em></li></ul>}
        </Modal>
      )}
    </>
  );
}
