import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Swords } from 'lucide-react';
import { useState } from 'react';
import { ACHIEVEMENTS } from '../data/achievements';
import { attemptRank, startSession, weeklyQuests } from '../engine/actions';
import * as R from '../engine/rules';
import { db } from '../lib/db';
import { pretty } from '../lib/dates';
import { useApp } from '../ui/context';
import { Bar, Field, Mark, Page, Panel, Tabs, go } from '../ui/kit';
import { AttributeFigure } from '../ui/AttributeFigure';
import { SkillTree } from './Skills';

const TABS = ['Overview', 'Skill tree', 'Achievements'] as const;

const MONTHLY = [['pushup', 'Full push-ups'], ['squat', 'Bodyweight squats'], ['plank', 'Plank (seconds)'], ['pullup', 'Pull-ups']];

export function Player({ arg }: { arg?: string }) {
  const { date, profile, progress, level, xp, days } = useApp();
  const [tab, setTab] = useState<(typeof TABS)[number]>(arg === 'skills' ? 'Skill tree' : 'Overview');
  const [error, setError] = useState('');
  const [trial, setTrial] = useState<Record<string, string>>({});
  const [monthly, setMonthly] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const data = useLiveQuery(async () => ({
    weekly: await weeklyQuests(date), unlocks: await db.unlocks.toArray(), trials: await db.trials.toArray(),
    sessions: await db.sessions.where('status').equals('completed').toArray(), logs: (await db.meals.count()) + (await db.sleep.count()),
  }), [date, xp.length]);
  if (!data) return null;
  const next = R.RANK_TRIALS[progress.rank];
  const values = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '').map(([k, v]) => [k, Number(v)]));

  return (
    <Page title="Player" action={<Tabs tabs={TABS} value={tab} onChange={setTab} />}>
      {tab === 'Skill tree' && <SkillTree />}
      {tab === 'Overview' && (
      <>
      <div className="split wide-left">
      <Panel>
        <div className="player">
          <div className="emblem"><Mark size={32} /></div>
          <div className="who grow">
            <h1>{profile.name}</h1>
            <span className="title-tag">{ACHIEVEMENTS.find((a) => a.id === progress.title)?.title}</span>
            <small>Level {level.level} · {progress.rank ? `${R.RANKS[progress.rank]} rank` : 'Unranked'}</small>
          </div>
        </div>
        <Bar value={level.into} max={level.need} label="Experience" />
        <AttributeFigure sessions={data.sessions} days={days} logs={Math.floor(data.logs / 5)} />
      </Panel>
      <div className="stack">
      <Panel title="This week">
        {data.weekly.map((q) => (
          <div key={q.id} className="quest-row">
            <div className="row between"><span>{q.name}</span><span className="muted">{Math.min(q.value, q.goal)}/{q.goal}</span></div>
            <Bar value={q.value} max={q.goal} label={q.name} />
          </div>
        ))}
      </Panel>

      <Panel title="Rank trial" aside={<span className="muted">current: {R.RANKS[progress.rank]}</span>}>
        {next ? (
          <>
            <p className="muted">Next: {R.RANKS[progress.rank + 1]} rank{level.level < next.level && ` · needs level ${next.level}`}</p>
            <details>
              <summary>{level.level < next.level ? 'See requirements' : 'Take the trial'}</summary>
              <p className="muted">Clean form only. Spread the items out and never push through pain.</p>
              <div className="grid2">
                {next.reqs.map((q) => (
                  <Field key={q.key} label={`${q.label}: ${q.min}+ ${q.unit}${q.needsBar && !profile.equipment.includes('pullupBar') ? ' (needs bar)' : ''}`}>
                    <input type="number" inputMode="numeric" min={0} value={trial[q.key] ?? ''} onChange={(e) => setTrial({ ...trial, [q.key]: e.target.value })} />
                  </Field>
                ))}
              </div>
              <button className="btn" disabled={level.level < next.level} onClick={async () => { const v = await attemptRank(values(trial)); setMessage(v.reason); if (v.ok) setTrial({}); }}>
                {level.level < next.level ? `Locked until level ${next.level}` : 'Submit trial'}
              </button>
              {message && <p role="status">{message}</p>}
            </details>
          </>
        ) : <p>You hold the highest rank.</p>}
      </Panel>

      <Panel>
        <details>
          <summary>Monthly assessment {R.monthlyDue(date, data.trials) ? '(due)' : '(done)'}</summary>
          {R.monthlyDue(date, data.trials) ? (
            <>
              <p className="muted">Fill in only what you tried.</p>
              <div className="grid2">{MONTHLY.map(([k, l]) => <Field key={k} label={l}><input type="number" inputMode="numeric" min={0} value={monthly[k] ?? ''} onChange={(e) => setMonthly({ ...monthly, [k]: e.target.value })} /></Field>)}</div>
              <button className="btn" disabled={!Object.keys(values(monthly)).length} onClick={() => db.trials.add({ date, kind: 'monthly', results: values(monthly) })}>Record assessment</button>
            </>
          ) : <p className="muted">The next one opens on the first of next month.</p>}
          {data.trials.filter((t) => t.kind !== 'rank').slice(-4).map((t) => (
            <p key={t.id} className="muted">{pretty(t.date)} · {Object.entries(t.results).map(([k, v]) => `${k} ${v}`).join(', ') || 'assessment skipped'}</p>
          ))}
        </details>
        <details>
          <summary>Boss challenge (optional)</summary>
          <p className="muted">The Gatekeeper: a moderate full-body circuit. No penalty for skipping.</p>
          <button className="btn" disabled={level.level < 5} onClick={async () => { try { await startSession('boss'); go('workout'); } catch (e) { setError((e as Error).message); } }}><Swords size={16} />{level.level < 5 ? 'Unlocks at level 5' : 'Start boss challenge'}</button>
          {error && <p className="error">{error}</p>}
        </details>
      </Panel>

      </div>
      </div>
      </>
      )}

      {tab === 'Achievements' && (
      <Panel title="Achievements and titles" aside={<span className="muted">{data.unlocks.length}/{ACHIEVEMENTS.length}</span>}>
        {!data.unlocks.length && <p className="muted">None yet. Your first workout unlocks one.</p>}
        <ul className="quests">
          {ACHIEVEMENTS.map((a) => {
            const got = data.unlocks.find((u) => u.id === a.id);
            return (
              <li key={a.id} className={got ? 'done' : ''}>
                <span className="tick">{got && <Check size={13} />}</span>
                <div><b>{a.name}</b><small>{a.desc}{a.title && ` Title: ${a.title}.`}</small></div>
                {got && a.title && <button className="chip-btn" onClick={() => db.progress.update('p', { title: progress.title === a.id ? null : a.id })}>{progress.title === a.id ? 'Equipped' : 'Equip'}</button>}
              </li>
            );
          })}
        </ul>
      </Panel>
      )}
    </Page>
  );
}
