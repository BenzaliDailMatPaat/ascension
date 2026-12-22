import Dexie, { type Table } from 'dexie';
import type {
  Body, DayRecord, Meal, PainFlag, Pause, Photo, Profile, Progress, Routine, SavedMeal, Session, Settings, Sleep, Trial, Unlock, Water, XpEvent,
} from './types';

export const SCHEMA_VERSION = 1;

class AscensionDB extends Dexie {
  profile!: Table<Profile, string>;
  settings!: Table<Settings, string>;
  progress!: Table<Progress, string>;
  routines!: Table<Routine, string>;
  days!: Table<DayRecord, string>;
  sessions!: Table<Session, string>;
  xp!: Table<XpEvent, string>;
  unlocks!: Table<Unlock, string>;
  meals!: Table<Meal, number>;
  savedMeals!: Table<SavedMeal, number>;
  water!: Table<Water, number>;
  sleep!: Table<Sleep, string>;
  body!: Table<Body, string>;
  photos!: Table<Photo, number>;
  trials!: Table<Trial, number>;
  pauses!: Table<Pause, number>;
  pain!: Table<PainFlag, string>;

  constructor() {
    super('ascension');
    // Never edit a released version: add .version(2).stores(...).upgrade(...) instead.
    this.version(SCHEMA_VERSION).stores({
      profile: 'id', settings: 'id', progress: 'id', routines: 'id', days: 'date',
      sessions: 'id, date, status', xp: 'key, date', unlocks: 'id',
      meals: '++id, date', savedMeals: '++id', water: '++id, date', sleep: 'date', body: 'date',
      photos: '++id, date, view', trials: '++id, date, kind', pauses: '++id', pain: 'exId',
    });
  }
}

export const db = new AscensionDB();

export const DEFAULT_SETTINGS: Settings = {
  id: 's', sound: true, reducedMotion: false, quality: 'auto', waterGoal: 2000, browserNotifications: false,
  reminders: {
    training: { on: true, time: '17:00' }, hydration: { on: false, time: '14:00' }, meals: { on: false, time: '12:00' },
    sleep: { on: true, time: '22:00' }, morning: { on: false, time: '07:00' }, evening: { on: false, time: '20:30' },
    weekly: { on: true, time: '09:00' },
  },
};
