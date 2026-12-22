import { useLiveQuery } from 'dexie-react-hooks';
import { Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { addMeal, addWater, removeMeal, saveSleep, undoWater } from '../engine/actions';
import { db } from '../lib/db';
import { duration, pretty, sleepMinutes } from '../lib/dates';
import type { Meal, Photo } from '../lib/types';
import { useApp } from '../ui/context';
import { Bar, Empty, Field, Modal, Page, Panel, go, num } from '../ui/kit';

const TABS = [['meals', 'Meals'], ['water', 'Hydration'], ['sleep', 'Sleep'], ['body', 'Body']];

export function Fuel({ arg }: { arg?: string }) {
  const tab = TABS.some(([t]) => t === arg) ? arg! : 'meals';
  return (
    <Page title="Recovery" kicker="Nutrition, water, sleep, body">
      <div className="chips">{TABS.map(([t, l]) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => go(`fuel/${t}`)}>{l}</button>)}</div>
      {tab === 'meals' ? <Meals /> : tab === 'water' ? <Hydration /> : tab === 'sleep' ? <SleepLog /> : <BodyLog />}
    </Page>
  );
}

function Meals() {
  const { date } = useApp();
  const [slot, setSlot] = useState<Meal['slot']>('Breakfast');
  const [name, setName] = useState('');
  const [portions, setPortions] = useState('');
  const [kcal, setKcal] = useState('');
  const [protein, setProtein] = useState('');
  const data = useLiveQuery(async () => ({
    meals: await db.meals.where('date').equals(date).toArray(),
    saved: await db.savedMeals.toArray(),
    recent: await db.meals.where('date').below(date).reverse().limit(30).toArray(),
  }), [date]);
  if (!data) return null;
  const previous = data.recent.find((m) => m.slot === slot);
  const add = async (m: { name: string; portions?: number; kcal?: number; protein?: number }) => {
    await addMeal({ slot, name: m.name, portions: m.portions, kcal: m.kcal, protein: m.protein });
    setName(''); setPortions(''); setKcal(''); setProtein('');
  };
  const draft = { name: name.trim(), portions: num(portions), kcal: num(kcal), protein: num(protein) };

  return (
    <div className="split">
      <Panel title="Quick log">
        <div className="chips">{(['Breakfast', 'Lunch', 'Dinner', 'Snack', 'Custom'] as const).map((s) => <button key={s} className={slot === s ? 'on' : ''} onClick={() => setSlot(s)}>{s}</button>)}</div>
        <div className="pick-list">
          {data.saved.map((m) => (
            <div key={m.id} className="row">
              <button className="grow" onClick={() => add(m)}><b>{m.name}</b><span>tap to log</span></button>
              <button className="icon-btn" aria-label={`Remove saved meal ${m.name}`} onClick={() => db.savedMeals.delete(m.id!)}><Trash2 size={15} /></button>
            </div>
          ))}
        </div>
        {previous && <button className="btn" onClick={() => add(previous)}>Repeat last {slot.toLowerCase()}: {previous.name}</button>}
        <Field label="Something else"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Meal name" maxLength={60} /></Field>
        <div className="grid3">
          <Field label="Portions"><input type="number" inputMode="decimal" value={portions} onChange={(e) => setPortions(e.target.value)} /></Field>
          <Field label="kcal (est.)"><input type="number" inputMode="numeric" value={kcal} onChange={(e) => setKcal(e.target.value)} /></Field>
          <Field label="Protein g"><input type="number" inputMode="numeric" value={protein} onChange={(e) => setProtein(e.target.value)} /></Field>
        </div>
        <div className="row wrap">
          <button className="btn primary" disabled={!draft.name} onClick={() => add(draft)}>Log meal</button>
          <button className="btn" disabled={!draft.name} onClick={() => db.savedMeals.add({ name: draft.name, kcal: draft.kcal, protein: draft.protein })}>Save as favourite</button>
        </div>
      </Panel>
      <Panel title="Today">
        {data.meals.length ? (
          <ul className="log">{data.meals.map((m) => (
            <li key={m.id}><span><small>{m.slot}</small>{m.name}{m.portions ? ` × ${m.portions}` : ''}</span>
              <em>{[m.kcal && `${m.kcal} kcal`, m.protein && `${m.protein} g`].filter(Boolean).join(' · ')}</em>
              <button className="icon-btn" aria-label="Delete meal" onClick={() => removeMeal(m.id!)}><Trash2 size={15} /></button></li>
          ))}</ul>
        ) : <Empty>Nothing logged yet. Eat regular meals with a protein source. No calorie counting needed.</Empty>}
      </Panel>
    </div>
  );
}

function Hydration() {
  const { date, settings } = useApp();
  const [custom, setCustom] = useState('');
  const [error, setError] = useState('');
  const all = useLiveQuery(() => db.water.toArray(), []);
  if (!all) return null;
  const perDay: Record<string, number> = {};
  for (const w of all) perDay[w.date] = (perDay[w.date] ?? 0) + w.ml;
  const total = perDay[date] ?? 0;
  const add = (ml: number) => addWater(ml).then(() => { setCustom(''); setError(''); }).catch((e) => setError(e.message));
  return (
    <div className="split">
      <Panel title="Today">
        <p className="huge">{total}<small> / {settings.waterGoal} ml</small></p>
        <Bar value={total} max={settings.waterGoal} tone="cyan" label="Hydration" />
        <div className="row wrap">
          <button className="btn primary big" onClick={() => add(250)}>+250 ml</button>
          <button className="btn primary big" onClick={() => add(500)}>+500 ml</button>
          <button className="btn" disabled={!total} onClick={() => undoWater()}>Undo last</button>
        </div>
        <div className="row">
          <Field label="Custom ml"><input type="number" inputMode="numeric" value={custom} onChange={(e) => setCustom(e.target.value)} /></Field>
          <button className="btn" disabled={!num(custom)} onClick={() => add(Number(custom))}>Add</button>
          <Field label="Daily goal ml"><input type="number" inputMode="numeric" step={250} defaultValue={settings.waterGoal} onBlur={(e) => { const v = num(e.target.value); if (v && v >= 500 && v <= 5000) db.settings.update('s', { waterGoal: v }); else e.target.value = String(settings.waterGoal); }} /></Field>
        </div>
        {error && <p className="error">{error}</p>}
      </Panel>
      <Panel title="History">
        {Object.keys(perDay).length ? <ul className="log">{Object.entries(perDay).sort().reverse().slice(0, 14).map(([d, v]) => <li key={d}><span>{pretty(d)}</span><em>{v} ml</em></li>)}</ul> : <Empty>Your daily totals will appear here.</Empty>}
      </Panel>
    </div>
  );
}

function SleepLog() {
  const { date } = useApp();
  const [bed, setBed] = useState('23:00');
  const [wake, setWake] = useState('06:30');
  const [quality, setQuality] = useState(3);
  const [energy, setEnergy] = useState(3);
  const data = useLiveQuery(async () => ({ today: (await db.sleep.get(date)) ?? null, history: await db.sleep.orderBy('date').reverse().limit(14).toArray() }), [date]);
  useEffect(() => { const t = data?.today; if (t) { setBed(t.bed); setWake(t.wake); setQuality(t.quality); setEnergy(t.energy); } }, [data?.today]);
  if (!data) return null;
  const scale = (label: string, v: number, set: (n: number) => void) => (
    <Field label={label}><div className="chips">{[1, 2, 3, 4, 5].map((n) => <button key={n} className={v === n ? 'on' : ''} onClick={() => set(n)}>{n}</button>)}</div></Field>
  );
  return (
    <div className="split">
      <Panel title="Last night">
        <div className="grid2">
          <Field label="Bedtime"><input type="time" value={bed} onChange={(e) => setBed(e.target.value)} /></Field>
          <Field label="Wake-up"><input type="time" value={wake} onChange={(e) => setWake(e.target.value)} /></Field>
        </div>
        <p className="huge">{bed && wake ? duration(sleepMinutes(bed, wake)) : '—'}</p>
        {scale('Sleep quality (1 poor, 5 great)', quality, setQuality)}
        {scale('Energy today', energy, setEnergy)}
        <button className="btn primary" disabled={!bed || !wake} onClick={() => saveSleep({ bed, wake, quality, energy })}>{data.today ? 'Update' : 'Save'} sleep</button>
      </Panel>
      <Panel title="History">
        {data.history.length ? <ul className="log">{data.history.map((s) => <li key={s.date}><span>{pretty(s.date)}<small>{s.bed} – {s.wake}</small></span><em>{duration(s.minutes)} · quality {s.quality}</em></li>)}</ul> : <Empty>No sleep recorded yet.</Empty>}
      </Panel>
    </div>
  );
}

/** Downscale before storing so monthly photos do not fill the tablet. */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1280 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = img.width * k; c.height = img.height * k;
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not process the photo.'))), 'image/jpeg', 0.85));
}
const Img = ({ photo }: { photo?: Photo }) => {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!photo) return setUrl('');
    const u = URL.createObjectURL(photo.blob); setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [photo?.id]);
  return url ? <img src={url} alt={`${photo!.view} progress photo ${photo!.date}`} /> : <div className="no-photo">No photo</div>;
};

function BodyLog() {
  const { date } = useApp();
  const [form, setForm] = useState<Record<string, string>>({});
  const [view, setView] = useState<Photo['view']>('front');
  const [pick, setPick] = useState<[number?, number?]>([]);
  const [remove, setRemove] = useState<Photo | null>(null);
  const [error, setError] = useState('');
  const data = useLiveQuery(async () => ({ body: await db.body.orderBy('date').reverse().toArray(), photos: await db.photos.orderBy('date').toArray() }), []);
  if (!data) return null;
  const fields = [['weightKg', 'Weight kg'], ['chestCm', 'Chest cm'], ['waistCm', 'Waist cm'], ['armCm', 'Arm cm'], ['thighCm', 'Thigh cm']];
  const list = data.photos.filter((p) => p.view === view);
  const left = list.find((p) => p.id === pick[0]) ?? list[0];
  const right = list.find((p) => p.id === pick[1]) ?? list[list.length - 1];
  const values = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, num(v)]).filter(([, v]) => v !== undefined));

  return (
    <div className="stack">
      <Panel title="Measurements" aside={<span className="muted">all optional</span>}>
        <div className="grid3">{fields.map(([k, l]) => <Field key={k} label={l}><input type="number" inputMode="decimal" value={form[k] ?? ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></Field>)}</div>
        <button className="btn primary" disabled={!Object.keys(values).length} onClick={async () => { await db.body.put({ ...(await db.body.get(date)), ...values, date }); setForm({}); }}>Save today</button>
        {data.body.length > 0 && <ul className="log">{data.body.slice(0, 12).map((b) => <li key={b.date}><span>{pretty(b.date, { month: 'short', day: 'numeric', year: 'numeric' })}</span><em>{fields.filter(([k]) => (b as never)[k]).map(([k, l]) => `${l.split(' ')[0]} ${(b as never)[k]}`).join(' · ')}</em>
          <button className="icon-btn" aria-label="Delete entry" onClick={() => db.body.delete(b.date)}><Trash2 size={15} /></button></li>)}</ul>}
      </Panel>
      <Panel title="Progress photos" aside={<span className="muted">stored only on this device</span>}>
        <div className="row wrap">
          <div className="chips">{(['front', 'side', 'back'] as const).map((v) => <button key={v} className={view === v ? 'on' : ''} onClick={() => { setView(v); setPick([]); }}>{v}</button>)}</div>
          <label className="btn">Add {view} photo
            <input type="file" accept="image/*" hidden onChange={async (e) => {
              const f = e.target.files?.[0]; e.target.value = '';
              if (!f) return;
              try { await db.photos.add({ date, view, blob: await shrink(f) }); setError(''); } catch { setError('That image could not be saved.'); }
            }} />
          </label>
        </div>
        {error && <p className="error">{error}</p>}
        {list.length ? (
          <div className="compare">
            {[left, right].map((p, i) => (
              <div key={i}>
                <select aria-label={i ? 'After photo' : 'Before photo'} value={p?.id} onChange={(e) => setPick(i ? [pick[0], Number(e.target.value)] : [Number(e.target.value), pick[1]])}>
                  {list.map((x) => <option key={x.id} value={x.id}>{pretty(x.date, { month: 'short', day: 'numeric', year: 'numeric' })}</option>)}
                </select>
                <Img photo={p} />
                <button className="text-btn" onClick={() => setRemove(p!)}>Delete photo</button>
              </div>
            ))}
          </div>
        ) : <Empty>One photo per view each month is plenty. Same spot, same light.</Empty>}
      </Panel>
      {remove && (
        <Modal title="Delete photo?" onClose={() => setRemove(null)}>
          <p>The {remove.view} photo from {pretty(remove.date)} will be permanently removed.</p>
          <button className="btn danger" onClick={async () => { await db.photos.delete(remove.id!); setRemove(null); setPick([]); }}>Delete photo</button>
        </Modal>
      )}
    </div>
  );
}
