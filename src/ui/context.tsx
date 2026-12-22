import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useContext, type ReactNode } from 'react';
import * as R from '../engine/rules';
import { db } from '../lib/db';
import type { DayRecord, Profile, Progress, Settings, XpEvent } from '../lib/types';

export interface AppData {
  date: string;
  profile: Profile;
  settings: Settings;
  progress: Progress;
  days: DayRecord[];
  xp: XpEvent[];
  total: number;
  level: ReturnType<typeof R.levelFor>;
  streak: number;
}
const Ctx = createContext<AppData | null>(null);
export const useApp = () => useContext(Ctx)!;

/** Live view of the database: any write re-renders whatever depends on it. */
export function useAppData(date: string) {
  return useLiveQuery(async () => {
    const [profile, settings, progress, days, xp] = await Promise.all([
      db.profile.get('me'), db.settings.get('s'), db.progress.get('p'), db.days.orderBy('date').toArray(), db.xp.toArray(),
    ]);
    if (!profile || !settings || !progress) return { onboarded: false as const };
    const total = xp.reduce((a, e) => a + e.amount, 0);
    const data: AppData = { date, profile, settings, progress, days, xp, total, level: R.levelFor(total), streak: R.streak(days) };
    return { onboarded: true as const, data };
  }, [date]);
}
export const AppProvider = ({ value, children }: { value: AppData; children: ReactNode }) => <Ctx.Provider value={value}>{children}</Ctx.Provider>;
