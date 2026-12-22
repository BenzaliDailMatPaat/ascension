export interface Stats {
  workouts: number; bestStreak: number; fullPushups: number; pullups: number; rank: number;
  mastered: number; prBeaten: number; comebacks: number;
}
export interface Achievement { id: string; name: string; desc: string; title?: string; test: (s: Stats) => boolean }

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-workout', name: 'First Gate', desc: 'Complete your first workout.', title: 'The Awakened', test: (s) => s.workouts >= 1 },
  { id: 'ten-workouts', name: 'Tenfold', desc: 'Complete 10 workouts.', test: (s) => s.workouts >= 10 },
  { id: 'fifty-workouts', name: 'Forged', desc: 'Complete 50 workouts.', title: 'Sovereign', test: (s) => s.workouts >= 50 },
  { id: 'first-pushup', name: 'Off the Ground', desc: 'Record your first full push-up.', test: (s) => s.fullPushups >= 1 },
  { id: 'first-pullup', name: 'Gravity Broken', desc: 'Record your first pull-up.', title: 'Limit Breaker', test: (s) => s.pullups >= 1 },
  { id: 'week', name: 'Unbroken Week', desc: 'Reach a 7 workout streak.', title: 'Unyielding', test: (s) => s.bestStreak >= 7 },
  { id: 'month', name: 'Thirty Strong', desc: 'Reach a 30 workout streak.', title: 'Iron Will', test: (s) => s.bestStreak >= 30 },
  { id: 'record', name: 'Past Self Defeated', desc: 'Beat a personal record.', test: (s) => s.prBeaten >= 1 },
  { id: 'mastery', name: 'Mastery', desc: 'Master any exercise in the skill tree.', title: 'Adept', test: (s) => s.mastered >= 1 },
  { id: 'rank-e', name: 'Ranked Hunter', desc: 'Pass your first rank trial.', title: 'Hunter', test: (s) => s.rank >= 1 },
  { id: 'rank-c', name: 'Rising Force', desc: 'Reach C rank.', title: 'Vanguard', test: (s) => s.rank >= 3 },
  { id: 'comeback', name: 'Return', desc: 'Finish a comeback quest.', title: 'The Relentless', test: (s) => s.comebacks >= 1 },
];
