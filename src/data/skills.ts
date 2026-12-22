export interface SkillNode { id: string; path: string; tier: number; pre: string[]; target: number }
const n = (path: string, id: string, tier: number, target: number, ...pre: string[]): SkillNode => ({ id, path, tier, target, pre });

/** id is the exercise id. target = best single set (reps or seconds) needed in 2 sessions. */
export const SKILLS: SkillNode[] = [
  n('Push', 'wall-pushup', 0, 12), n('Push', 'incline-pushup', 1, 10, 'wall-pushup'), n('Push', 'knee-pushup', 2, 12, 'incline-pushup'),
  n('Push', 'pushup', 3, 10, 'knee-pushup'), n('Push', 'pike-pushup', 4, 8, 'pushup'), n('Push', 'diamond-pushup', 4, 8, 'pushup'),
  n('Push', 'archer-pushup', 5, 6, 'diamond-pushup'), n('Push', 'one-arm-pushup', 6, 3, 'archer-pushup'),

  n('Pull', 'supported-hang', 0, 20), n('Pull', 'scap-pull', 1, 8, 'supported-hang'), n('Pull', 'assisted-pullup', 2, 8, 'scap-pull'),
  n('Pull', 'negative-pullup', 3, 5, 'assisted-pullup'), n('Pull', 'pullup', 4, 5, 'negative-pullup'),
  n('Pull', 'c2b-pullup', 5, 5, 'pullup'), n('Pull', 'muscle-up', 6, 2, 'c2b-pullup'),

  n('Core', 'dead-bug', 0, 8), n('Core', 'plank', 0, 45), n('Core', 'bent-knee-raise', 1, 12, 'dead-bug'),
  n('Core', 'reverse-crunch', 2, 12, 'bent-knee-raise'), n('Core', 'leg-raise', 3, 10, 'reverse-crunch', 'plank'),
  n('Core', 'hanging-knee-raise', 4, 10, 'leg-raise'), n('Core', 'hanging-leg-raise', 5, 8, 'hanging-knee-raise'),
  n('Core', 'l-sit', 6, 15, 'hanging-leg-raise'), n('Core', 'dragon-flag', 7, 4, 'l-sit'),

  n('Legs', 'squat', 0, 20), n('Legs', 'glute-bridge', 0, 20), n('Legs', 'reverse-lunge', 1, 10, 'squat'),
  n('Legs', 'split-squat', 2, 10, 'reverse-lunge'), n('Legs', 'pistol-squat', 3, 5, 'split-squat'),

  n('Balance', 'single-leg-stand', 0, 30), n('Balance', 'bird-dog', 0, 8), n('Balance', 'calf-raise', 1, 20, 'single-leg-stand'),
  n('Balance', 'support-hold', 1, 20, 'bird-dog'), n('Balance', 'l-sit', 2, 15, 'support-hold'),

  n('Mobility', 'cat-cow', 0, 8), n('Mobility', 'wrist-circles', 0, 10), n('Mobility', 'shoulder-rotations', 1, 10, 'wrist-circles'),
  n('Mobility', 'hip-mobility', 1, 8, 'cat-cow'), n('Mobility', 'ankle-mobility', 2, 8, 'hip-mobility'),
];
export const PATHS = ['Push', 'Pull', 'Core', 'Legs', 'Balance', 'Mobility'];
