import type { Attr, Category, Equipment, Exercise, Muscle } from '../lib/types';

type Extra = { eq?: Equipment[]; unit?: 'sec'; side?: boolean; easier?: string; harder?: string };
const list = (s: string) => s.split(' ').filter(Boolean) as Muscle[];

function ex(
  id: string, name: string, category: Category, difficulty: Exercise['difficulty'],
  primary: string, secondary: string, attrs: Partial<Record<Attr, number>>,
  steps: string[], breathing: string, mistakes: string[], extra: Extra = {},
): Exercise {
  return {
    id, name, category, difficulty, primary: list(primary), secondary: list(secondary), attrs, steps, breathing, mistakes,
    equipment: extra.eq ?? [], unit: extra.unit ?? 'reps', perSide: extra.side, easier: extra.easier, harder: extra.harder,
  };
}

const PUSH_BREATH = 'Inhale as you lower, exhale as you press away.';
const PULL_BREATH = 'Exhale as you pull, inhale as you lower with control.';
const HOLD_BREATH = 'Breathe slowly and steadily. Do not hold your breath.';
const CORE_BREATH = 'Exhale as your ribs draw down and the effort starts; inhale on the return.';
const LEG_BREATH = 'Inhale on the way down, exhale as you drive up.';
const EASY_BREATH = 'Slow nasal breathing, relaxed throughout.';

export const EXERCISES: Exercise[] = [
  // Push
  ex('wall-pushup', 'Wall Push-up', 'Chest', 1, 'chest', 'triceps shoulders', { STR: 1 },
    ['Stand an arm length from a wall, hands at chest height.', 'Keep a straight line from head to heels.', 'Bend the elbows to bring the chest toward the wall.', 'Press back to straight arms.'],
    PUSH_BREATH, ['Hips sagging or sticking out', 'Elbows flaring straight out'], { harder: 'incline-pushup' }),
  ex('incline-pushup', 'Incline Push-up', 'Chest', 1, 'chest', 'triceps shoulders abs', { STR: 2 },
    ['Hands on a sturdy bench or table edge, slightly wider than shoulders.', 'Walk the feet back until your body is one straight line.', 'Lower the chest toward the edge, elbows about 45 degrees.', 'Press up without letting the hips drop.'],
    PUSH_BREATH, ['Using furniture that can slide or tip', 'Head dropping forward', 'Lower back sagging'], { easier: 'wall-pushup', harder: 'knee-pushup' }),
  ex('knee-pushup', 'Knee Push-up', 'Chest', 2, 'chest', 'triceps shoulders abs', { STR: 2, END: 1 },
    ['Knees on a soft surface, hands under and just outside the shoulders.', 'Make a straight line from head to knees.', 'Lower until the chest is close to the floor.', 'Press up as one unit.'],
    PUSH_BREATH, ['Hips left high behind you', 'Partial range of motion'], { easier: 'incline-pushup', harder: 'pushup' }),
  ex('pushup', 'Standard Push-up', 'Chest', 3, 'chest', 'triceps shoulders abs', { STR: 3, END: 1 },
    ['Start in a high plank, hands just outside shoulder width.', 'Brace the abs and glutes.', 'Lower until the chest nearly touches the floor.', 'Press to straight elbows.'],
    PUSH_BREATH, ['Sagging hips', 'Elbows flared to 90 degrees', 'Chin reaching for the floor'], { easier: 'knee-pushup', harder: 'diamond-pushup' }),
  ex('diamond-pushup', 'Diamond Push-up', 'Arms', 3, 'triceps chest', 'shoulders abs', { STR: 3 },
    ['Place hands close together under the chest, thumbs and index fingers near touching.', 'Keep the body rigid.', 'Lower toward your hands with elbows close to the ribs.', 'Press up fully.'],
    PUSH_BREATH, ['Wrist pain ignored', 'Elbows flaring'], { easier: 'pushup', harder: 'archer-pushup' }),
  ex('archer-pushup', 'Archer Push-up', 'Chest', 4, 'chest triceps', 'shoulders obliques', { STR: 4, BAL: 1 },
    ['Set the hands very wide.', 'Lower toward one hand while the other arm stays nearly straight.', 'Press back to center.', 'Alternate sides.'],
    PUSH_BREATH, ['Twisting the hips', 'Dropping onto the shoulder'], { side: true, easier: 'diamond-pushup', harder: 'one-arm-pushup' }),
  ex('one-arm-pushup', 'One-arm Push-up', 'Chest', 5, 'chest triceps', 'shoulders obliques abs', { STR: 5, BAL: 2 },
    ['Set the feet wide, one hand under the shoulder, the other behind your back.', 'Brace hard to stop rotation.', 'Lower with control.', 'Press up without twisting.'],
    PUSH_BREATH, ['Rotating the torso', 'Attempting it before archer push-ups are solid'], { side: true, easier: 'archer-pushup' }),
  ex('pike-pushup', 'Pike Push-up', 'Shoulders', 3, 'shoulders', 'triceps upperBack traps', { STR: 3, BAL: 1 },
    ['From a push-up position, walk the feet in and lift the hips high.', 'Bend the elbows, lowering the head forward of the hands.', 'Press back to straight arms.'],
    PUSH_BREATH, ['Head straight down between the hands', 'Hips drifting low'], { easier: 'incline-pushup' }),
  ex('support-hold', 'Parallette Support Hold', 'Arms', 2, 'triceps shoulders', 'abs forearms', { STR: 2, BAL: 2 },
    ['Grip the parallettes beside your hips.', 'Lock the elbows and push the shoulders down.', 'Keep the feet lightly on the floor in front to start, then lift.'],
    HOLD_BREATH, ['Shrugged shoulders', 'Soft elbows'], { eq: ['parallettes'], unit: 'sec', harder: 'l-sit' }),

  // Pull
  ex('supported-hang', 'Supported Hang', 'Back', 1, 'forearms lats', 'shoulders', { STR: 1, END: 1 },
    ['Grip the bar, feet resting on the floor or a box.', 'Let the arms straighten while the feet take some weight.', 'Keep shoulders slightly active.'],
    HOLD_BREATH, ['Jumping onto or off the bar', 'Going limp in the shoulders'], { eq: ['pullupBar'], unit: 'sec', harder: 'scap-pull' }),
  ex('scap-pull', 'Scapular Pull-up', 'Back', 2, 'upperBack lats', 'forearms traps rearDelts', { STR: 2 },
    ['Hang with straight arms (use a foot for help if needed).', 'Draw the shoulder blades down to lift the body a few centimetres.', 'Relax back to a hang with control.'],
    PULL_BREATH, ['Bending the elbows', 'Swinging'], { eq: ['pullupBar'], easier: 'supported-hang', harder: 'assisted-pullup' }),
  ex('assisted-pullup', 'Foot-assisted Pull-up', 'Back', 2, 'lats biceps', 'upperBack forearms rearDelts', { STR: 3 },
    ['Stand under or on a box below a low bar, one or two feet lightly supported.', 'Pull the shoulder blades down first.', 'Pull until the chin clears the bar, using the legs only as much as needed.', 'Lower slowly to straight arms.'],
    PULL_BREATH, ['Jumping with the legs', 'Craning the neck to reach the bar', 'Dropping down'], { eq: ['pullupBar'], easier: 'scap-pull', harder: 'negative-pullup' }),
  ex('negative-pullup', 'Negative Pull-up', 'Back', 3, 'lats biceps', 'upperBack forearms abs rearDelts', { STR: 4 },
    ['Use a box to start with your chin above the bar.', 'Take the feet off and lower as slowly as you can control.', 'Step back onto the box. Do not jump.'],
    'Exhale slowly all the way down.', ['Free-falling at the bottom', 'Too many reps while fatigued'], { eq: ['pullupBar'], easier: 'assisted-pullup', harder: 'pullup' }),
  ex('pullup', 'Pull-up', 'Back', 4, 'lats biceps', 'upperBack forearms abs rearDelts traps', { STR: 5 },
    ['Start from a dead hang, hands just outside shoulders.', 'Set the shoulder blades, then drive elbows down.', 'Clear the bar with your chin.', 'Return to straight arms.'],
    PULL_BREATH, ['Kipping', 'Half reps'], { eq: ['pullupBar'], easier: 'negative-pullup', harder: 'c2b-pullup' }),
  ex('c2b-pullup', 'Chest-to-bar Pull-up', 'Back', 5, 'lats upperBack', 'biceps forearms abs rearDelts traps', { STR: 6, AGI: 1 },
    ['From a dead hang, pull powerfully.', 'Lean back slightly and bring the chest to the bar.', 'Lower under control.'],
    PULL_BREATH, ['Swinging for momentum'], { eq: ['pullupBar'], easier: 'pullup', harder: 'muscle-up' }),
  ex('muscle-up', 'Muscle-up', 'Full body', 5, 'lats triceps chest', 'biceps shoulders abs traps rearDelts', { STR: 7, AGI: 3 },
    ['Pull explosively toward the lower chest.', 'Turn the wrists over and drive the chest past the bar.', 'Press to straight arms above the bar.', 'Lower with control.'],
    PULL_BREATH, ['Chicken-winging one arm over', 'Attempting without strict pulls and dips'], { eq: ['pullupBar'], easier: 'c2b-pullup' }),
  ex('superman', 'Superman Raise', 'Back', 1, 'lowerBack', 'glutes upperBack traps rearDelts', { END: 1, MOB: 1 },
    ['Lie face down, arms reaching forward.', 'Lift chest and thighs a small amount.', 'Pause, then lower.'],
    'Exhale as you lift.', ['Lifting too high and pinching the lower back'], {}),

  // Core
  ex('dead-bug', 'Dead Bug', 'Core', 1, 'abs', 'hipFlexors obliques', { END: 1, BAL: 1 },
    ['Lie on your back, arms up, knees bent over hips.', 'Press the lower back gently into the floor.', 'Extend the opposite arm and leg.', 'Return and switch sides.'],
    CORE_BREATH, ['Lower back arching off the floor', 'Rushing'], { side: true, harder: 'bent-knee-raise' }),
  ex('bent-knee-raise', 'Lying Bent-knee Raise', 'Core', 1, 'abs hipFlexors', 'obliques', { END: 1, STR: 1 },
    ['Lie on your back, knees bent, feet just off the floor.', 'Bring the knees over the hips.', 'Lower the feet without arching the back.'],
    CORE_BREATH, ['Using momentum', 'Back arching'], { easier: 'dead-bug', harder: 'reverse-crunch' }),
  ex('reverse-crunch', 'Reverse Crunch', 'Core', 2, 'abs', 'hipFlexors obliques', { STR: 2 },
    ['Start with knees over hips.', 'Curl the pelvis to lift the hips off the floor.', 'Lower one vertebra at a time.'],
    CORE_BREATH, ['Swinging the legs', 'Pushing hard with the arms'], { easier: 'bent-knee-raise', harder: 'leg-raise' }),
  ex('leg-raise', 'Lying Leg Raise', 'Core', 3, 'abs hipFlexors', 'obliques quads', { STR: 3 },
    ['Lie flat, legs straight.', 'Raise the legs toward vertical.', 'Lower only as far as your back stays down.'],
    CORE_BREATH, ['Lower back lifting', 'Dropping the legs'], { easier: 'reverse-crunch', harder: 'hanging-knee-raise' }),
  ex('hanging-knee-raise', 'Hanging Knee Raise', 'Core', 3, 'abs hipFlexors', 'forearms lats', { STR: 3, END: 1 },
    ['Hang from the bar with active shoulders.', 'Curl knees toward the chest.', 'Lower without swinging.'],
    CORE_BREATH, ['Swinging', 'Only flexing the hips without curling the pelvis'], { eq: ['pullupBar'], easier: 'leg-raise', harder: 'hanging-leg-raise' }),
  ex('hanging-leg-raise', 'Hanging Leg Raise', 'Core', 4, 'abs hipFlexors', 'forearms lats quads', { STR: 4 },
    ['Hang with straight legs.', 'Lift the legs to hip height or higher.', 'Lower slowly.'],
    CORE_BREATH, ['Using a swing', 'Bent elbows'], { eq: ['pullupBar'], easier: 'hanging-knee-raise', harder: 'l-sit' }),
  ex('l-sit', 'L-Sit', 'Core', 4, 'abs hipFlexors', 'triceps quads shoulders', { STR: 4, BAL: 3 },
    ['Support yourself on parallettes, shoulders pushed down.', 'Lift straight legs to horizontal.', 'Hold with pointed toes.'],
    HOLD_BREATH, ['Shrugging', 'Rounding and sinking'], { eq: ['parallettes'], unit: 'sec', easier: 'support-hold', harder: 'dragon-flag' }),
  ex('dragon-flag', 'Dragon Flag', 'Core', 5, 'abs lats', 'glutes obliques lowerBack', { STR: 6, BAL: 2 },
    ['Lie on a sturdy bench, gripping behind your head.', 'Lift the body to vertical on the upper back.', 'Lower as one straight line, stopping before form breaks.'],
    CORE_BREATH, ['Weight on the neck', 'Breaking at the hips'], { easier: 'l-sit' }),
  ex('plank', 'Forearm Plank', 'Core', 1, 'abs', 'obliques shoulders glutes', { END: 2 },
    ['Forearms on the floor, elbows under shoulders.', 'Straight line from head to heels.', 'Squeeze glutes and brace. Stop when form slips.'],
    HOLD_BREATH, ['Hips sagging or piked', 'Holding your breath'], { unit: 'sec' }),
  ex('bird-dog', 'Bird Dog', 'Core', 1, 'lowerBack glutes', 'abs shoulders', { BAL: 2 },
    ['Start on hands and knees.', 'Reach one arm and the opposite leg long.', 'Hold a moment with level hips, then switch.'],
    CORE_BREATH, ['Hips rotating open', 'Lifting too high'], { side: true }),

  // Legs
  ex('squat', 'Bodyweight Squat', 'Legs', 1, 'quads glutes', 'hamstrings calves abs', { STR: 2, END: 1 },
    ['Feet about shoulder width, toes slightly out.', 'Sit the hips back and down, chest proud.', 'Go as deep as comfortable with heels down.', 'Stand up fully.'],
    LEG_BREATH, ['Heels lifting', 'Knees caving inward', 'Collapsing forward'], { harder: 'split-squat' }),
  ex('reverse-lunge', 'Supported Reverse Lunge', 'Legs', 2, 'quads glutes', 'hamstrings calves', { STR: 2, BAL: 2 },
    ['Hold a wall or chair lightly for balance.', 'Step one foot back and lower the back knee toward the floor.', 'Drive through the front foot to stand.', 'Alternate legs.'],
    LEG_BREATH, ['Front heel lifting', 'Short step that crowds the knee'], { side: true, easier: 'squat', harder: 'split-squat' }),
  ex('split-squat', 'Split Squat', 'Legs', 3, 'quads glutes', 'hamstrings calves abs', { STR: 3, BAL: 2 },
    ['Stagger your feet, rear heel raised.', 'Lower straight down.', 'Press up, keeping weight on the front leg.'],
    LEG_BREATH, ['Feet on a tightrope line', 'Leaning too far forward'], { side: true, easier: 'reverse-lunge', harder: 'pistol-squat' }),
  ex('pistol-squat', 'Assisted Pistol Squat', 'Legs', 4, 'quads glutes', 'hamstrings abs hipFlexors', { STR: 5, BAL: 4 },
    ['Hold a sturdy support.', 'Extend one leg forward and squat on the other.', 'Use your hands only as much as needed.'],
    LEG_BREATH, ['Knee collapsing inward', 'Dropping into the bottom'], { side: true, easier: 'split-squat' }),
  ex('glute-bridge', 'Glute Bridge', 'Legs', 1, 'glutes', 'hamstrings lowerBack abs', { STR: 1, END: 1 },
    ['Lie on your back, knees bent, feet flat.', 'Press through the heels and lift the hips.', 'Squeeze at the top without over-arching.', 'Lower with control.'],
    'Exhale as you lift.', ['Arching the lower back to go higher', 'Feet too far away'], {}),
  ex('calf-raise', 'Calf Raise', 'Legs', 1, 'calves', '', { END: 1, BAL: 1 },
    ['Stand tall, a hand on a wall for balance.', 'Rise onto the balls of your feet.', 'Pause, then lower slowly.'],
    'Exhale as you rise.', ['Bouncing', 'Ankles rolling outward'], {}),
  ex('single-leg-stand', 'Single-leg Balance', 'Legs', 1, 'glutes calves', 'quads abs', { BAL: 3 },
    ['Stand on one leg with a soft knee.', 'Lift the other knee to hip height.', 'Fix your eyes on one point.'],
    HOLD_BREATH, ['Locking the standing knee', 'Hip dropping to one side'], { unit: 'sec', side: true }),

  // Mobility and conditioning
  ex('wrist-circles', 'Wrist Circles', 'Mobility', 1, 'forearms', '', { MOB: 1 },
    ['Hold your arms in front with elbows bent.', 'Circle both wrists slowly.', 'Change direction halfway.'],
    EASY_BREATH, ['Forcing painful ranges'], {}),
  ex('shoulder-rotations', 'Shoulder Rotations', 'Mobility', 1, 'shoulders', 'upperBack chest rearDelts traps', { MOB: 1 },
    ['Stand tall with arms out to the sides.', 'Draw slow circles, growing from small to comfortable.', 'Reverse direction.'],
    EASY_BREATH, ['Shrugging', 'Arching the back'], {}),
  ex('cat-cow', 'Cat-Cow Stretch', 'Mobility', 1, 'lowerBack abs', 'upperBack', { MOB: 2 },
    ['Start on hands and knees.', 'Inhale, let the belly lower and look slightly up.', 'Exhale, round the back and tuck the chin.'],
    'Inhale into the arch, exhale into the round.', ['Moving only the neck', 'Rushing'], {}),
  ex('hip-mobility', 'Hip Circles', 'Mobility', 1, 'hipFlexors glutes', 'obliques lowerBack', { MOB: 2 },
    ['Hands on hips, feet a little wider than shoulders.', 'Draw a slow circle with the hips.', 'Reverse direction.'],
    EASY_BREATH, ['Bending at the knees instead of moving the hips'], {}),
  ex('ankle-mobility', 'Ankle Rocks', 'Mobility', 1, 'calves', 'quads', { MOB: 1, BAL: 1 },
    ['Stagger your stance, hands on a wall if you like.', 'Drive the front knee over the toes with the heel down.', 'Rock back.'],
    EASY_BREATH, ['Heel lifting'], { side: true }),
  ex('walking', 'Easy Walking', 'Full body', 1, 'calves glutes', 'quads hamstrings', { END: 3 },
    ['Walk at a pace where you can talk comfortably.', 'Stay tall and swing the arms naturally.'],
    EASY_BREATH, ['Turning it into a sprint'], { unit: 'sec' }),
  ex('march', 'High-knee March', 'Full body', 1, 'hipFlexors quads', 'calves abs shoulders', { END: 2, AGI: 2 },
    ['March in place, lifting knees to a comfortable height.', 'Swing the opposite arm.'],
    'Breathe rhythmically.', ['Leaning back', 'Stomping'], { unit: 'sec' }),
  ex('jumping-jack', 'Jumping Jacks', 'Full body', 2, 'calves shoulders', 'quads glutes', { END: 2, AGI: 3 },
    ['Jump the feet wide while raising the arms overhead.', 'Jump back together.', 'Land softly. Step side to side for a low-impact version.'],
    'Breathe rhythmically.', ['Stiff, loud landings'], { unit: 'sec', easier: 'march' }),
];

export const EX: Record<string, Exercise> = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));
export const canDo = (id: string, equipment: Equipment[]) => !!EX[id] && EX[id].equipment.every((e) => equipment.includes(e));

/** Nearest alternative the player can actually do with their equipment. */
export function alternatives(id: string, equipment: Equipment[]): Exercise[] {
  const e = EX[id];
  const direct = [e.easier, e.harder].filter(Boolean) as string[];
  const same = EXERCISES.filter((x) => x.category === e.category && Math.abs(x.difficulty - e.difficulty) <= 1).map((x) => x.id);
  return [...new Set([...direct, ...same])].filter((x) => x !== id && canDo(x, equipment)).map((x) => EX[x]);
}
