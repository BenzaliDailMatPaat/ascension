export type Muscle =
  | 'chest' | 'shoulders' | 'triceps' | 'biceps' | 'forearms' | 'abs' | 'obliques' | 'lats'
  | 'upperBack' | 'lowerBack' | 'glutes' | 'quads' | 'hamstrings' | 'calves' | 'hipFlexors' | 'traps' | 'rearDelts';
export type Category = 'Chest' | 'Back' | 'Shoulders' | 'Arms' | 'Core' | 'Legs' | 'Mobility' | 'Full body';
export type Equipment = 'parallettes' | 'pullupBar';
export type Attr = 'STR' | 'END' | 'AGI' | 'BAL' | 'MOB' | 'DIS';

export interface Exercise {
  id: string;
  name: string;
  category: Category;
  difficulty: 1 | 2 | 3 | 4 | 5;
  equipment: Equipment[];
  primary: Muscle[];
  secondary: Muscle[];
  unit: 'reps' | 'sec';
  perSide?: boolean;
  steps: string[];
  breathing: string;
  mistakes: string[];
  easier?: string;
  harder?: string;
  attrs: Partial<Record<Attr, number>>;
}

export interface RoutineItem { exId: string; sets: number; min: number; max: number; rest: number }
export interface Routine {
  id: string;
  name: string;
  kind: 'strength' | 'mobility' | 'cardio';
  items: RoutineItem[];
  isTemplate?: boolean;
}
/** A weekday slot: a routine id, 'rest', or an alternating A/B slot. */
export type Slot = string; // 'rest' | 'alt-primary' | 'alt-secondary' | routineId

export interface Profile {
  id: 'me';
  name: string;
  age: number;
  heightCm?: number;
  weightKg?: number;
  goals: string[];
  equipment: Equipment[];
  experience: 'Beginner' | 'Intermediate' | 'Advanced';
  /** index 0 = Sunday */
  schedule: Slot[];
  startDate: string;
}

export type ReminderKey = 'training' | 'hydration' | 'meals' | 'sleep' | 'morning' | 'evening' | 'weekly';
export interface Settings {
  id: 's';
  sound: boolean;
  reducedMotion: boolean;
  quality: 'auto' | 'high' | 'low' | 'off';
  waterGoal: number;
  browserNotifications: boolean;
  /** Turn off the glass blur. */
  solidCards?: boolean;
  reminders: Record<ReminderKey, { on: boolean; time: string }>;
}

export interface Progress {
  id: 'p';
  rank: number;
  title: string | null;
  lastReconciled: string;
  comeback: boolean;
  /** Missed days up to this date already triggered/closed a comeback. */
  comebackClearedThrough?: string;
}

export interface DayRecord {
  date: string;
  routineId: string | null;
  status: 'pending' | 'completed' | 'missed' | 'rest' | 'paused';
  /** Missed day forgiven by a comeback quest: keeps the streak alive. */
  recovered?: boolean;
}

export type Feedback = 'easy' | 'right' | 'hard' | 'unable' | 'pain';
export interface SessionItem extends RoutineItem {
  done: number[];
  skipped?: boolean;
  feedback?: Feedback;
  originalExId?: string;
}
export interface Session {
  id: string;
  date: string;
  routineId: string;
  name: string;
  status: 'active' | 'completed' | 'abandoned';
  startedAt: number;
  updatedAt: number;
  endedAt?: number;
  elapsed: number;
  index: number;
  restUntil?: number;
  items: SessionItem[];
  comeback?: boolean;
}

export interface XpEvent { key: string; date: string; amount: number; label: string }
export interface Unlock { id: string; date: string }
export interface Meal {
  id?: number; date: string; slot: 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack' | 'Custom';
  name: string; portions?: number; kcal?: number; protein?: number;
}
export interface SavedMeal { id?: number; name: string; kcal?: number; protein?: number }
export interface Water { id?: number; date: string; ml: number; at: number }
export interface Sleep { date: string; bed: string; wake: string; minutes: number; quality: number; energy: number }
export interface Body { date: string; weightKg?: number; chestCm?: number; waistCm?: number; armCm?: number; thighCm?: number }
export interface Photo { id?: number; date: string; view: 'front' | 'side' | 'back'; blob: Blob }
export interface Trial { id?: number; date: string; kind: 'awakening' | 'rank' | 'monthly'; rank?: number; results: Record<string, number>; passed?: boolean }
export interface Pause { id?: number; start: string; end?: string; reason: 'Illness' | 'Injury' | 'Other' }
export interface PainFlag { exId: string; date: string }
