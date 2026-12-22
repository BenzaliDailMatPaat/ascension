import { motion } from 'motion/react';
import { useState } from 'react';
import { createPlayer } from '../engine/actions';
import { importBackup } from '../engine/backup';
import { DAY_NAMES, today } from '../lib/dates';
import type { Equipment, Profile } from '../lib/types';
import { AppProvider } from '../ui/context';
import { DEFAULT_SETTINGS } from '../lib/db';
import { Demo } from '../three/Demo';
import { Field, Wordmark, num } from '../ui/kit';

const GOALS = ['Build muscle', 'Athletic physique', 'Visible abs', 'Strength', 'Consistency'];
const TESTS = [
  { key: 'pushup', ex: 'pushup', easy: 'incline-pushup', label: 'Full push-ups', unit: 'reps', tip: 'Count only clean reps. Zero is a perfectly good answer.' },
  { key: 'squat', ex: 'squat', easy: 'squat', label: 'Bodyweight squats', unit: 'reps', tip: 'Stop at about 15 even if you can do more. Hold a chair if needed.' },
  { key: 'plank', ex: 'plank', easy: 'dead-bug', label: 'Plank', unit: 'seconds', tip: 'Stop the moment your hips sag. No need to fight for time.' },
  { key: 'assisted', ex: 'assisted-pullup', easy: 'supported-hang', label: 'Foot-assisted pull-ups', unit: 'reps', tip: 'Legs may help as much as needed. Only with a sturdy bar.', bar: true },
  { key: 'mobility', ex: 'cat-cow', easy: 'shoulder-rotations', label: 'Comfortable cat-cow reps', unit: 'reps', tip: 'Move gently. This is a feel check, not a score.' },
];

export function Onboarding() {
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [goals, setGoals] = useState(GOALS.slice(0, 3));
  const [equipment, setEquipment] = useState<Equipment[]>(['parallettes']);
  const [days, setDays] = useState([2, 3, 4, 5, 0]);
  const [experience, setExperience] = useState<Profile['experience']>('Beginner');
  const [results, setResults] = useState<Record<string, number>>({});
  const [test, setTest] = useState(0);
  const [value, setValue] = useState('');
  const [easy, setEasy] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const tests = TESTS.filter((t) => !t.bar || equipment.includes('pullupBar'));
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  async function finish(final: Record<string, number>) {
    setBusy(true);
    try {
      await createPlayer({ name: name.trim() || 'Player', age: num(age) ?? 20, heightCm: num(height), weightKg: num(weight), goals, equipment, experience }, days, final);
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }
  function nextTest(record: boolean) {
    const t = tests[test];
    // An easier variation is not the same movement, so it is not recorded as the standard one.
    const n = Number(value);
    const r = record && value !== '' && n >= 0 ? { ...results, [t.key]: easy ? 0 : Math.floor(n) } : results;
    setResults(r); setValue(''); setEasy(false);
    if (test + 1 < tests.length) setTest(test + 1); else finish(r);
  }

  return (
    <main className="awaken">
      <Wordmark size={36} />
      <motion.section key={`${step}-${test}`} className={`panel awaken-card ${step === 4 ? 'wide' : ''}`} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
        {step === 0 && (
          <div className="center">
            <p className="kicker">[ System notification ]</p>
            <h1>You have been selected as a Player.</h1>
            <p>Your current physical capabilities are unknown.</p>
            <p>Complete the Awakening Assessment to unlock your first training program.</p>
            <button className="btn primary big" onClick={() => setStep(1)}>Accept quest</button>
            <label className="text-btn">Restore from a backup
              <input type="file" accept="application/json,.json" hidden onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) try { await importBackup(await f.text()); location.reload(); } catch (x) { setError((x as Error).message); }
              }} />
            </label>
          </div>
        )}
        {step === 1 && (
          <>
            <h2>Identify yourself</h2>
            <div className="grid2">
              <Field label="Player name"><input value={name} placeholder="Player" onChange={(e) => setName(e.target.value)} maxLength={24} /></Field>
              <Field label="Age"><input type="number" inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value)} /></Field>
              <Field label="Height in cm (optional)"><input type="number" inputMode="numeric" value={height} onChange={(e) => setHeight(e.target.value)} /></Field>
              <Field label="Weight in kg (optional)"><input type="number" inputMode="decimal" placeholder="Leave blank if unknown" value={weight} onChange={(e) => setWeight(e.target.value)} /></Field>
            </div>
            <Field label="Experience">
              <div className="chips">{(['Beginner', 'Intermediate', 'Advanced'] as const).map((x) => <button key={x} className={experience === x ? 'on' : ''} onClick={() => setExperience(x)}>{x}</button>)}</div>
            </Field>
            <Field label="Goals"><div className="chips">{GOALS.map((g) => <button key={g} className={goals.includes(g) ? 'on' : ''} onClick={() => setGoals(toggle(goals, g))}>{g}</button>)}</div></Field>
          </>
        )}
        {step === 2 && (
          <>
            <h2>Your arsenal and schedule</h2>
            <Field label="Equipment you have confirmed you can use">
              <div className="chips">
                <button className={equipment.includes('parallettes') ? 'on' : ''} onClick={() => setEquipment(toggle(equipment, 'parallettes' as Equipment))}>Parallettes</button>
                <button className={equipment.includes('pullupBar') ? 'on' : ''} onClick={() => setEquipment(toggle(equipment, 'pullupBar' as Equipment))}>Pull-up bar (sturdy)</button>
              </div>
            </Field>
            <Field label="Training days"><div className="chips">{[1, 2, 3, 4, 5, 6, 0].map((d) => <button key={d} className={days.includes(d) ? 'on' : ''} onClick={() => setDays(toggle(days, d))}>{DAY_NAMES[d].slice(0, 3)}</button>)}</div></Field>
            <p className="muted">Unselected days are rest days. Rest never breaks your streak.</p>
          </>
        )}
        {step === 3 && (
          <>
            <h2>Awakening assessment</h2>
            <p>A short, relaxed check to set your starting difficulty. This is not a max-effort test.</p>
            <ul className="bullets">
              <li>Warm up for a few minutes first.</li>
              <li>Stop every movement before your form breaks down.</li>
              <li>Stop immediately if anything hurts.</li>
              <li>Any item can be skipped.</li>
            </ul>
          </>
        )}
        {step === 4 && (
          <AppProvider value={{ settings: DEFAULT_SETTINGS, date: today() } as never}>
            <div className="assess">
              <Demo id={easy ? tests[test].easy : tests[test].ex} />
              <div>
                <p className="kicker">Trial {test + 1} of {tests.length}</p>
                <h2>{tests[test].label}</h2>
                <p>{tests[test].tip}</p>
                {tests[test].easy !== tests[test].ex && <button className="btn" onClick={() => setEasy(!easy)}>{easy ? 'Show standard version' : 'Show easier alternative'}</button>}
                {easy
                  ? <p className="muted">Practise the easier version. Your program will start at the gentler level.</p>
                  : <Field label={`Comfortable ${tests[test].unit}`}><input type="number" inputMode="numeric" min={0} value={value} onChange={(e) => setValue(e.target.value)} /></Field>}
                <div className="row">
                  <button className="btn primary" disabled={busy || (!easy && value === '')} onClick={() => { if (easy && value === '') { const r = { ...results, [tests[test].key]: 0 }; setResults(r); setEasy(false); if (test + 1 < tests.length) setTest(test + 1); else finish(r); } else nextTest(true); }}>{easy ? 'Use easier level' : 'Record'}</button>
                  <button className="btn" disabled={busy} onClick={() => nextTest(false)}>Skip</button>
                </div>
              </div>
            </div>
          </AppProvider>
        )}
        {error && <p className="error">{error}</p>}
        {step > 0 && step < 4 && (
          <div className="row between">
            <button className="btn" onClick={() => setStep(step - 1)}>Back</button>
            <div className="row">
              {step === 3 && <button className="btn" disabled={busy} onClick={() => finish({})}>Skip assessment</button>}
              <button className="btn primary" disabled={step === 2 && !days.length} onClick={() => setStep(step + 1)}>{step === 3 ? 'Begin assessment' : 'Continue'}</button>
            </div>
          </div>
        )}
      </motion.section>
    </main>
  );
}
