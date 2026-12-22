import { BarChart3, Dumbbell, House, Settings as Cog, Shield } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { evaluate, onNotice, reconcile, type Notice } from './engine/actions';
import { beep, browserNotify } from './lib/alerts';
import { db } from './lib/db';
import { manilaTime, today, weekday } from './lib/dates';
import type { ReminderKey } from './lib/types';
import { Fuel } from './screens/Fuel';
import { Home } from './screens/Home';
import { Onboarding } from './screens/Onboarding';
import { Player } from './screens/Player';
import { SettingsScreen } from './screens/Settings';
import { Stats } from './screens/Stats';
import { Train } from './screens/Train';
import { Workout } from './screens/Workout';
import { AppProvider, useAppData, type AppData } from './ui/context';
import { Wordmark } from './ui/kit';

const NAV = [
  ['home', 'Today', House], ['train', 'Training', Dumbbell], ['stats', 'Progress', BarChart3], ['player', 'Player', Shield], ['settings', 'Settings', Cog],
] as const;
/** Older links keep working: page -> [screen, tab]. */
const ALIAS: Record<string, [string, string?]> = { quests: ['player'], skills: ['player', 'skills'], library: ['train', 'library'] };

const REMINDERS: Record<ReminderKey, string> = {
  training: "Today's training quest is waiting.", hydration: 'Time for some water.', meals: 'Log your meal.', sleep: 'Wind down for sleep.',
  morning: 'Morning check-in: record your sleep.', evening: 'Evening review: close out your day.', weekly: 'Review your weekly quests and assessment.',
};

const useRoute = () => {
  const [hash, setHash] = useState(location.hash.slice(1));
  useEffect(() => {
    const f = () => { setHash(location.hash.slice(1)); scrollTo(0, 0); };
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  const [page = 'home', arg] = hash.split('/');
  return { page: page || 'home', arg };
};

function useReminders(data: AppData | undefined, push: (n: Notice) => void) {
  const ref = useRef(data);
  ref.current = data;
  useEffect(() => {
    const check = () => {
      const d = ref.current;
      if (!d) return;
      const time = manilaTime();
      for (const key of Object.keys(REMINDERS) as ReminderKey[]) {
        const r = d.settings.reminders[key];
        const mark = `rem:${key}:${d.date}`;
        if (!r.on || time < r.time || localStorage.getItem(mark)) continue;
        if (key === 'weekly' && weekday(d.date) !== 1) continue;
        if (key === 'training' && d.days.find((x) => x.date === d.date)?.status !== 'pending') continue;
        localStorage.setItem(mark, '1');
        push({ kind: 'info', title: 'Reminder', body: REMINDERS[key] });
        if (d.settings.browserNotifications) browserNotify('ASCENSION', REMINDERS[key]);
      }
    };
    const h = setInterval(check, 30_000);
    const first = setTimeout(check, 2000);
    return () => { clearInterval(h); clearTimeout(first); };
  }, [push]);
}

export default function App() {
  const [date, setDate] = useState(today());
  const [booted, setBooted] = useState(false);
  const [error, setError] = useState('');
  const [toasts, setToasts] = useState<(Notice & { id: number })[]>([]);
  const [ceremony, setCeremony] = useState<Notice | null>(null);
  const state = useAppData(date);
  const data = state?.onboarded ? state.data : undefined;
  const sound = data?.settings.sound ?? false;
  const soundRef = useRef(sound);
  soundRef.current = sound;
  const { page, arg } = useRoute();

  const push = useCallback((n: Notice) => {
    if (n.kind === 'level' || n.kind === 'rank') { setCeremony(n); beep('level', soundRef.current); return; }
    const id = Math.random();
    setToasts((t) => [...t.slice(-2), { ...n, id }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);

  useEffect(() => { onNotice(push); }, [push]);
  useReminders(data, push);

  // Midnight reset: also runs on start and whenever the app is brought back to the front.
  useEffect(() => {
    const sync = () => {
      const now = today();
      reconcile().then(() => { setDate(now); setBooted(true); }).catch((e) => setError(String(e?.message ?? e)));
    };
    sync();
    let seen = today();
    const h = setInterval(() => { if (today() !== seen) { seen = today(); sync(); } }, 15_000);
    const vis = () => { if (!document.hidden) sync(); };
    document.addEventListener('visibilitychange', vis);
    navigator.storage?.persist?.().catch(() => {});
    return () => { clearInterval(h); document.removeEventListener('visibilitychange', vis); };
  }, []);
  useEffect(() => { if (data) evaluate().catch(() => {}); }, [data?.progress.rank]);
  useEffect(() => { document.documentElement.classList.toggle('calm', !!data?.settings.reducedMotion); }, [data?.settings.reducedMotion]);
  // Solid cards instead of blur on weak devices or when the player picks low quality.
  useEffect(() => {
    const low = data?.settings.solidCards || data?.settings.quality === 'low' || data?.settings.quality === 'off' || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) < 4;
    document.documentElement.classList.toggle('lite', low);
  }, [data?.settings.quality, data?.settings.solidCards]);
  // A table can be missing after storage is cleared from another tab.
  useEffect(() => { db.open().catch((e) => setError(String(e?.message ?? e))); }, []);

  if (error) return <div className="boot"><p>The local database could not be opened.</p><p className="muted">{error}</p><button className="btn" onClick={() => location.reload()}>Try again</button></div>;
  if (!state || !booted) return <div className="boot"><Wordmark size={40} /></div>;

  const workout = page === 'workout';
  const [screen, tab] = ALIAS[page] ?? [page];
  const sub = page === 'library' && arg ? `library/${arg}` : tab ?? arg;
  const Screen = { home: Home, train: Train, fuel: Fuel, stats: Stats, player: Player, settings: SettingsScreen, workout: Workout }[screen] ?? Home;
  const active = screen === 'fuel' || !NAV.some(([id]) => id === screen) ? 'home' : screen;

  return (
    <MotionConfig reducedMotion={data?.settings.reducedMotion ? 'always' : 'user'}>
      {!data ? <Onboarding /> : (
        <AppProvider value={data}>
          <div className={workout ? 'shell shell-focus' : 'shell'}>
            {!workout && (
              <nav className="nav" aria-label="Main">
                <a className="nav-brand" href="#home"><Wordmark size={30} /></a>
                {NAV.map(([id, label, Icon]) => (
                  <a key={id} href={`#${id}`} className={active === id ? 'on' : ''} aria-current={active === id ? 'page' : undefined}>
                    {active === id && <motion.span layoutId="nav-pill" className="nav-pill" transition={{ duration: 0.22 }} />}
                    <Icon size={22} strokeWidth={1.7} /><span>{label}</span>
                  </a>
                ))}
              </nav>
            )}
            <Screen key={`${screen}/${sub ?? ''}`} arg={sub} />
          </div>
        </AppProvider>
      )}
      <div className="toasts" aria-live="polite">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div key={t.id} className="toast" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }}>
              <small>System</small><b>{t.title}</b><span>{t.body}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <AnimatePresence>
        {ceremony && (
          <motion.div className="ceremony" role="alertdialog" aria-label={ceremony.title} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="ceremony-ring" initial={{ scale: 0.3, rotate: -90, opacity: 0 }} animate={{ scale: 1, rotate: 45, opacity: 1 }} transition={{ duration: 1, ease: 'easeOut' }} />
            <motion.div initial={{ opacity: 0, y: 30, letterSpacing: '0.5em' }} animate={{ opacity: 1, y: 0, letterSpacing: '0.08em' }} transition={{ delay: 0.3, duration: 0.7 }}>
              <p className="kicker">{ceremony.kind === 'rank' ? 'Rank advancement' : 'Level up'}</p>
              <h1>{ceremony.title}</h1>
              <p className="muted">{ceremony.body}</p>
              <button className="btn primary" onClick={() => setCeremony(null)}>Continue</button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
