import type { Muscle } from '../lib/types';

/** Region ids painted into public/body/*-ids.png and body.bin by scripts/build-body.mjs. */
export const REGIONS: { id: number; muscle: Muscle; name: string; view: 'front' | 'back' }[] = [
  { id: 1, muscle: 'shoulders', name: 'Shoulders', view: 'front' },
  { id: 2, muscle: 'chest', name: 'Chest', view: 'front' },
  { id: 3, muscle: 'biceps', name: 'Biceps', view: 'front' },
  { id: 4, muscle: 'forearms', name: 'Forearms', view: 'front' },
  { id: 5, muscle: 'abs', name: 'Abdominals', view: 'front' },
  { id: 6, muscle: 'obliques', name: 'Obliques', view: 'front' },
  { id: 17, muscle: 'hipFlexors', name: 'Hip flexors', view: 'front' },
  { id: 7, muscle: 'quads', name: 'Quadriceps', view: 'front' },
  { id: 8, muscle: 'calves', name: 'Lower legs and calves', view: 'front' },
  { id: 9, muscle: 'traps', name: 'Trapezius', view: 'back' },
  { id: 10, muscle: 'rearDelts', name: 'Rear deltoids', view: 'back' },
  { id: 11, muscle: 'triceps', name: 'Triceps', view: 'back' },
  { id: 12, muscle: 'upperBack', name: 'Upper back', view: 'back' },
  { id: 13, muscle: 'lats', name: 'Lats', view: 'back' },
  { id: 14, muscle: 'lowerBack', name: 'Lower back', view: 'back' },
  { id: 15, muscle: 'glutes', name: 'Glutes', view: 'back' },
  { id: 16, muscle: 'hamstrings', name: 'Hamstrings', view: 'back' },
];
export const muscleName = (m: Muscle) => REGIONS.find((r) => r.muscle === m)!.name;
