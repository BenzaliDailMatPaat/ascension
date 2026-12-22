import { Bell, Box, Calendar, ChevronRight, ClipboardCheck, Download, Dumbbell, HardDrive, Info, Moon, Palette, Smartphone, Tag, Target, Trash2, Upload, User, Utensils, Volume2, type LucideIcon } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { replanToday } from '../engine/actions';
import { exportBackup, importBackup, resetAll } from '../engine/backup';
import * as R from '../engine/rules';
import { db } from '../lib/db';
import { DAY_NAMES } from '../lib/dates';
import type { Equipment, ReminderKey, Settings } from '../lib/types';
import { useApp } from '../ui/context';
import { Field, Mark, Modal, Page, num } from '../ui/kit';

const VERSION = '3.0';
const GOALS = ['Build muscle', 'Athletic physique', 'Visible abs', 'Strength', 'Consistency'];
const LABELS: Record<ReminderKey, string> = { training: 'Training day', hydration: 'Hydration', meals: 'Meals', sleep: 'Wind down', morning: 'Morning check-in', evening: 'Evening review', weekly: 'Weekly assessment (Mondays)' };
const QUALITY = { auto: 'Auto', high: 'High', low: 'Low', off: '2D only' } as const;

type View = 'personal' | 'goals' | 'equipment' | 'schedule' | 'appearance' | 'sound' | 'graphics' | 'training' | 'food' | 'sleep' | 'weekly' | 'system' | 'storage' | 'about' | 'reset';

const Row = ({ icon: Icon, label, value, onClick, danger }: { icon: LucideIcon; label: string; value?: string; onClick?: () => void; danger?: boolean }) => (
  <button className={`set-row ${danger ? 'danger-row' : ''}`} onClick={onClick}>
    <Icon size={19} strokeWidth={1.7} /><span className="grow">{label}</span>{value && <em>{value}</em>}<ChevronRight size={17} />
  </button>
);
const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <section><h2 className="group">{title}</h2><div className="panel set-group">{children}</div></section>
);

export function SettingsScreen() {
  const { profile, settings, progress, level, date } = useApp();
  const [view, setView] = useState<View | null>(null);
  const [msg, setMsg] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const routines = useLiveQuery(() => db.routines.toArray(), []) ?? [];
  const set = (c: Partial<Settings>) => db.settings.put({ ...settings, ...c });
  const close = () => setView(null);
  const on = (keys: ReminderKey[]) => { const n = keys.filter((k) => settings.reminders[k].on).length; return n ? `${n} on` : 'Off'; };
  const trainingDays = profile.schedule.filter((s) => s !== 'rest').length;

  const download = async () => {
    const url = URL.createObjectURL(new Blob([await exportBackup()], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = `ascension-backup-${date}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMsg('Backup downloaded. It includes your photos, so keep it private.');
  };
  const toggle = (label: string, value: boolean, change: (v: boolean) => void) => (
    <label className="toggle"><span>{label}</span><input type="checkbox" role="switch" checked={value} onChange={(e) => change(e.target.checked)} /></label>
  );
  const reminders = (keys: ReminderKey[]) => keys.map((k) => {
    const r = settings.reminders[k];
    const save = (c: Partial<typeof r>) => set({ reminders: { ...settings.reminders, [k]: { ...r, ...c } } });
    return (
      <div key={k} className="reminder">
        {toggle(LABELS[k], r.on, (v) => save({ on: v }))}
        {r.on && <input type="time" aria-label={`${LABELS[k]} time`} value={r.time} onChange={(e) => e.target.value && save({ time: e.target.value })} />}
      </div>
    );
  });
  const reminderNote = <p className="muted">Reminders fire while ASCENSION is open or recently in the background. A web app without a server cannot wake itself when fully closed, so use your tablet's Clock app for alarms you must not miss.</p>;

  return (
    <Page title="Settings">
      <div className="settings">
        <section className="panel profile-card">
          <div className="emblem"><Mark size={32} /></div>
          <div className="grow"><h2>{profile.name}</h2><p className="muted">Level {level.level} · {progress.rank ? `${R.RANKS[progress.rank]} rank` : 'Unranked'}</p></div>
          <button className="chip-btn" onClick={() => setView('personal')}>Edit profile</button>
        </section>

        <Group title="Personal">
          <Row icon={User} label="Personal information" onClick={() => setView('personal')} />
          <Row icon={Target} label="Fitness goals" value={profile.goals.length ? `${profile.goals.length} set` : 'None'} onClick={() => setView('goals')} />
          <Row icon={Dumbbell} label="Equipment" value={profile.equipment.length ? `${profile.equipment.length} confirmed` : 'None'} onClick={() => setView('equipment')} />
          <Row icon={Calendar} label="Training schedule" value={`${trainingDays} days`} onClick={() => setView('schedule')} />
        </Group>
        <Group title="Preferences">
          <Row icon={Palette} label="Appearance" value={settings.solidCards ? 'Solid' : 'Glass'} onClick={() => setView('appearance')} />
          <Row icon={Volume2} label="Sound and motion" value={settings.sound ? 'Sound on' : 'Sound off'} onClick={() => setView('sound')} />
          <Row icon={Box} label="3D graphics quality" value={QUALITY[settings.quality]} onClick={() => setView('graphics')} />
        </Group>
        <Group title="Notifications">
          <Row icon={Bell} label="Training reminders" value={on(['training', 'evening'])} onClick={() => setView('training')} />
          <Row icon={Utensils} label="Nutrition and hydration" value={on(['meals', 'hydration'])} onClick={() => setView('food')} />
          <Row icon={Moon} label="Sleep reminders" value={on(['sleep', 'morning'])} onClick={() => setView('sleep')} />
          <Row icon={ClipboardCheck} label="Weekly assessments" value={on(['weekly'])} onClick={() => setView('weekly')} />
          <Row icon={Smartphone} label="System notifications" value={settings.browserNotifications ? 'On' : 'Off'} onClick={() => setView('system')} />
        </Group>
        <Group title="Data management">
          <Row icon={Download} label="Export backup" onClick={() => download().catch((e) => setMsg(e.message))} />
          <label className="set-row">
            <Upload size={19} strokeWidth={1.7} /><span className="grow">Import backup</span><ChevronRight size={17} />
            <input type="file" accept="application/json,.json" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setPending(await f.text()); }} />
          </label>
          <Row icon={HardDrive} label="Storage information" onClick={() => setView('storage')} />
        </Group>
        <Group title="About">
          <Row icon={Tag} label="Application version" value={VERSION} onClick={() => setView('about')} />
          <Row icon={Info} label="Application information" onClick={() => setView('about')} />
        </Group>
        <Group title="Danger zone">
          <Row icon={Trash2} label="Reset application data" danger onClick={() => setView('reset')} />
        </Group>
        {msg && <p role="status" className="muted">{msg}</p>}
      </div>

      {view === 'personal' && <Personal onClose={close} />}
      {view === 'goals' && (
        <Modal title="Fitness goals" onClose={close}>
          <div className="chips">{[...new Set([...GOALS, ...profile.goals])].map((g) => (
            <button key={g} className={profile.goals.includes(g) ? 'on' : ''} onClick={() => db.profile.put({ ...profile, goals: profile.goals.includes(g) ? profile.goals.filter((x) => x !== g) : [...profile.goals, g] })}>{g}</button>
          ))}</div>
        </Modal>
      )}
      {view === 'equipment' && (
        <Modal title="Equipment" onClose={close}>
          {([['parallettes', 'Parallettes'], ['pullupBar', 'Sturdy pull-up bar']] as [Equipment, string][]).map(([id, label]) => <div key={id}>{toggle(label, profile.equipment.includes(id), async () => {
            await db.profile.put({ ...profile, equipment: profile.equipment.includes(id) ? profile.equipment.filter((x) => x !== id) : [...profile.equipment, id] });
            await replanToday();
          })}</div>)}
          <p className="muted">Only confirm equipment that safely holds your weight.</p>
        </Modal>
      )}
      {view === 'schedule' && (
        <Modal title="Training schedule" onClose={close}>
          <div className="grid2">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <Field key={d} label={DAY_NAMES[d]}>
                <select value={profile.schedule[d]} onChange={async (e) => { const schedule = [...profile.schedule]; schedule[d] = e.target.value; await db.profile.put({ ...profile, schedule }); await replanToday(); }}>
                  <option value="rest">Rest</option>
                  <option value="alt-primary">Full Body A/B (A first)</option>
                  <option value="alt-secondary">Full Body B/A (B first)</option>
                  {routines.filter((r) => !r.isTemplate).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </Field>
            ))}
          </div>
        </Modal>
      )}
      {view === 'appearance' && (
        <Modal title="Appearance" onClose={close}>
          {toggle('Solid cards (faster)', !!settings.solidCards, (v) => set({ solidCards: v }))}
          <p className="muted">Turns off the glass blur. Useful if scrolling feels slow on your tablet.</p>
        </Modal>
      )}
      {view === 'sound' && (
        <Modal title="Sound and motion" onClose={close}>
          {toggle('Sound effects', settings.sound, (v) => set({ sound: v }))}
          {toggle('Reduced motion', settings.reducedMotion, (v) => set({ reducedMotion: v }))}
        </Modal>
      )}
      {view === 'graphics' && (
        <Modal title="3D graphics quality" onClose={close}>
          <div className="seg">{(Object.keys(QUALITY) as Settings['quality'][]).map((q) => <button key={q} className={settings.quality === q ? 'on' : ''} onClick={() => set({ quality: q })}>{QUALITY[q]}</button>)}</div>
          <p className="muted">Auto picks a lighter renderer on weaker devices. 2D only shows a flat demonstration.</p>
        </Modal>
      )}
      {view === 'training' && <Modal title="Training reminders" onClose={close}>{reminders(['training', 'evening'])}{reminderNote}</Modal>}
      {view === 'food' && <Modal title="Nutrition and hydration" onClose={close}>{reminders(['meals', 'hydration'])}{reminderNote}</Modal>}
      {view === 'sleep' && <Modal title="Sleep reminders" onClose={close}>{reminders(['sleep', 'morning'])}{reminderNote}</Modal>}
      {view === 'weekly' && <Modal title="Weekly assessments" onClose={close}>{reminders(['weekly'])}{reminderNote}</Modal>}
      {view === 'system' && (
        <Modal title="System notifications" onClose={close}>
          {toggle('Also use system notifications', settings.browserNotifications, async (v) => {
            if (v && (!('Notification' in window) || (await Notification.requestPermission()) !== 'granted')) return setMsg('Notifications are not allowed or not supported in this browser.');
            set({ browserNotifications: v });
          })}
          {msg && <p className="muted">{msg}</p>}
          {reminderNote}
        </Modal>
      )}
      {view === 'storage' && <Storage onClose={close} />}
      {view === 'about' && (
        <Modal title="About ASCENSION" onClose={close}>
          <p>Version {VERSION}. A private, offline calisthenics tracker. Your data stays in this browser on this device.</p>
          <p className="muted">Demonstrations are illustrative and have not been reviewed by a professional. Attributes and muscle activity are game statistics from your logs, not body measurements. Credits are in docs/ASSETS.md.</p>
        </Modal>
      )}
      {view === 'reset' && <Reset onClose={close} />}
      {pending !== null && (
        <Modal title="Replace all data?" onClose={() => setPending(null)}>
          <p>Importing replaces everything currently in the app with the backup's contents.</p>
          <div className="row">
            <button className="btn danger" onClick={async () => {
              try { await importBackup(pending); location.hash = 'home'; location.reload(); } catch (e) { setMsg((e as Error).message); setPending(null); }
            }}>Replace with backup</button>
            <button className="btn" onClick={() => setPending(null)}>Cancel</button>
          </div>
        </Modal>
      )}
    </Page>
  );
}

function Personal({ onClose }: { onClose: () => void }) {
  const { profile } = useApp();
  const [form, setForm] = useState({ name: profile.name, age: String(profile.age), height: String(profile.heightCm ?? ''), weight: String(profile.weightKg ?? '') });
  return (
    <Modal title="Personal information" onClose={onClose}>
      <Field label="Name"><input value={form.name} maxLength={30} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
      <div className="grid3">
        <Field label="Age"><input type="number" value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} /></Field>
        <Field label="Height cm"><input type="number" value={form.height} onChange={(e) => setForm({ ...form, height: e.target.value })} /></Field>
        <Field label="Weight kg"><input type="number" value={form.weight} onChange={(e) => setForm({ ...form, weight: e.target.value })} /></Field>
      </div>
      <button className="btn primary" onClick={async () => {
        await db.profile.put({ ...profile, name: form.name.trim() || profile.name, age: num(form.age) ?? profile.age, heightCm: num(form.height), weightKg: num(form.weight) });
        onClose();
      }}>Save</button>
    </Modal>
  );
}

function Storage({ onClose }: { onClose: () => void }) {
  const [info, setInfo] = useState<{ used?: number; kept?: boolean }>({});
  const counts = useLiveQuery(async () => ({ sessions: await db.sessions.count(), photos: await db.photos.count() }), []);
  useEffect(() => {
    Promise.all([navigator.storage?.estimate?.(), navigator.storage?.persisted?.()]).then(([e, kept]) => setInfo({ used: e?.usage, kept })).catch(() => {});
  }, []);
  return (
    <Modal title="Storage information" onClose={onClose}>
      <dl className="facts">
        <dt>Used</dt><dd>{info.used === undefined ? 'Unknown' : `${(info.used / 1048576).toFixed(1)} MB, including the offline app`}</dd>
        <dt>Protected</dt><dd>{info.kept ? 'The browser will not clear it automatically' : 'The browser may clear it if space runs low'}</dd>
        <dt>Workouts</dt><dd>{counts?.sessions ?? 0} stored</dd>
        <dt>Photos</dt><dd>{counts?.photos ?? 0} stored</dd>
      </dl>
      <p className="muted">Clearing this site's data deletes everything, so export a backup regularly.</p>
    </Modal>
  );
}

function Reset({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState('');
  return (
    <Modal title="Reset everything?" onClose={onClose}>
      <p>This permanently deletes your profile, history, XP and photos. Export a backup first if you might want them.</p>
      <Field label="Type RESET to confirm"><input value={text} onChange={(e) => setText(e.target.value)} /></Field>
      <button className="btn danger" disabled={text !== 'RESET'} onClick={async () => { await resetAll(); localStorage.clear(); location.hash = ''; location.reload(); }}>Delete all data</button>
    </Modal>
  );
}
