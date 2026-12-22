import type { Routine, RoutineItem, SavedMeal } from '../lib/types';

const it = (exId: string, sets: number, min: number, max: number, rest = 60): RoutineItem => ({ exId, sets, min, max, rest });

export const DEFAULT_ROUTINES: Routine[] = [
  { id: 'full-a', name: 'Full Body A', kind: 'strength', items: [
    it('incline-pushup', 2, 6, 10, 75), it('assisted-pullup', 2, 3, 5, 90), it('squat', 2, 8, 12),
    it('glute-bridge', 2, 10, 12), it('bent-knee-raise', 2, 6, 10), it('plank', 2, 10, 20),
  ] },
  { id: 'full-b', name: 'Full Body B', kind: 'strength', items: [
    it('knee-pushup', 2, 6, 10, 75), it('assisted-pullup', 2, 3, 5, 90), it('reverse-lunge', 2, 5, 5),
    it('calf-raise', 2, 12, 15, 45), it('reverse-crunch', 2, 6, 10), it('dead-bug', 2, 5, 5),
  ] },
  { id: 'mobility', name: 'Mobility and Balance', kind: 'mobility', items: [
    it('wrist-circles', 1, 10, 10, 15), it('shoulder-rotations', 1, 10, 10, 15), it('cat-cow', 1, 8, 8, 20),
    it('hip-mobility', 1, 8, 8, 20), it('ankle-mobility', 1, 8, 8, 20), it('single-leg-stand', 1, 15, 30, 20), it('walking', 1, 300, 600, 0),
  ] },
  { id: 'cardio', name: 'Light Cardio and Mobility', kind: 'cardio', items: [
    it('march', 2, 45, 60, 30), it('walking', 1, 600, 900, 30), it('cat-cow', 1, 8, 8, 20),
    it('hip-mobility', 1, 8, 8, 20), it('ankle-mobility', 1, 8, 8, 20),
  ] },
  { id: 'comeback', name: 'Comeback Quest', kind: 'mobility', items: [
    it('incline-pushup', 1, 5, 8, 45), it('squat', 1, 8, 10, 45), it('dead-bug', 1, 4, 5, 45), it('walking', 1, 180, 300, 0),
  ] },
  { id: 'boss', name: 'Boss: The Gatekeeper', kind: 'strength', items: [
    it('march', 1, 45, 60, 30), it('squat', 2, 10, 15, 60), it('incline-pushup', 2, 6, 12, 60), it('plank', 2, 15, 30, 60),
  ] },
];

/** index 0 = Sunday */
export const DEFAULT_SCHEDULE = ['alt-primary', 'rest', 'alt-primary', 'mobility', 'alt-secondary', 'cardio', 'rest'];

export const WARMUP = ['March in place for 60 seconds', '10 slow arm circles each way', '8 easy half squats', '8 wrist circles each way'];

export const DEFAULT_MEALS: SavedMeal[] = [
  { name: 'Rice and eggs' }, { name: 'Rice and chicken adobo' }, { name: 'Rice and tuna' },
  { name: 'Pandesal and peanut butter' }, { name: 'Banana and milk' },
];
