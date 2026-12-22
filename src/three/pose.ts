/**
 * Procedural skeleton animation.
 * Each exercise describes where the pelvis, hands and feet are over time;
 * two-bone inverse kinematics finds elbows and knees, so limbs never detach or stretch.
 * Units are metres. +y up, the standing figure faces +z, +x is the figure's left.
 */
export type V = [number, number, number];
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V, s: number): V => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a: V) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V): V => { const l = len(a) || 1; return mul(a, 1 / l); };
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lv = (a: V, b: V, t: number): V => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export const L = { thigh: 0.43, shin: 0.42, upper: 0.30, fore: 0.27, spineLow: 0.26, spineHigh: 0.25, neck: 0.15, shoulder: 0.185, hip: 0.105, foot: 0.17, hand: 0.08 };

export interface Spec {
  p: V; up: V; fwd: V;
  arch?: number; chestFwd?: V;
  lh: V; rh: V; lf: V; rf: V;
  le?: V; re?: V; lk?: V; rk?: V; lt?: V; rt?: V;
  head?: V;
}
export interface Pose {
  pelvis: V; chest: V; neck: V; head: V; fwd: V; chestFwd: V; side: V;
  lShoulder: V; lElbow: V; lWrist: V; lTip: V; rShoulder: V; rElbow: V; rWrist: V; rTip: V;
  lHip: V; lKnee: V; lAnkle: V; lToe: V; rHip: V; rKnee: V; rAnkle: V; rToe: V;
}

function ik(root: V, target: V, l1: number, l2: number, pole: V): [V, V] {
  const d = sub(target, root);
  const dist = Math.min(Math.max(len(d), Math.abs(l1 - l2) + 0.001), l1 + l2 - 0.001);
  const dir = norm(d);
  const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  let side = sub(pole, mul(dir, dot(pole, dir)));
  if (len(side) < 1e-4) side = cross(dir, [0, 0, 1]);
  const mid = add(add(root, mul(dir, a)), mul(norm(side), h));
  return [mid, add(root, mul(dir, dist))];
}

export function solve(s: Spec): Pose {
  const up = norm(s.up);
  const fwd = norm(sub(s.fwd, mul(up, dot(s.fwd, up))));
  const chest = add(add(s.p, mul(up, L.spineLow)), mul(fwd, -(s.arch ?? 0)));
  const up2 = norm(add(sub(chest, s.p), mul(up, 0.1)));
  const neck = add(add(s.p, mul(up, L.spineLow + L.spineHigh)), [0, 0, 0]);
  const chestFwd = norm(sub(s.chestFwd ?? fwd, mul(up2, dot(s.chestFwd ?? fwd, up2))));
  const side = norm(cross(up, fwd));       // figure's left
  const chestSide = norm(cross(up, chestFwd));
  const head = add(neck, mul(norm(s.head ?? up), L.neck));
  const sh = (k: number): V => add(add(neck, mul(chestSide, k * L.shoulder)), mul(up, -0.08));
  const hp = (k: number): V => add(s.p, mul(side, k * L.hip));
  const lShoulder = sh(1), rShoulder = sh(-1), lHip = hp(1), rHip = hp(-1);
  const [lElbow, lWrist] = ik(lShoulder, s.lh, L.upper, L.fore, s.le ?? add(mul(fwd, -1), mul(side, 0.6)));
  const [rElbow, rWrist] = ik(rShoulder, s.rh, L.upper, L.fore, s.re ?? add(mul(fwd, -1), mul(side, -0.6)));
  const [lKnee, lAnkle] = ik(lHip, s.lf, L.thigh, L.shin, s.lk ?? fwd);
  const [rKnee, rAnkle] = ik(rHip, s.rf, L.thigh, L.shin, s.rk ?? fwd);
  // A hand resting on the floor lies flat instead of pointing through it.
  const flat: V = len([up[0], 0, up[2]]) > 0.2 ? norm([up[0], 0, up[2]]) : [0, 0, 1];
  const tip = (e: V, w: V): V => (w[1] < 0.1 ? add(w, mul(flat, L.hand)) : add(w, mul(norm(sub(w, e)), L.hand)));
  return {
    pelvis: s.p, chest, neck, head, fwd, chestFwd, side,
    lShoulder, lElbow, lWrist, lTip: tip(lElbow, lWrist), rShoulder, rElbow, rWrist, rTip: tip(rElbow, rWrist),
    lHip, lKnee, lAnkle, lToe: add(lAnkle, mul(norm(s.lt ?? [0, -0.35, 1]), L.foot)),
    rHip, rKnee, rAnkle, rToe: add(rAnkle, mul(norm(s.rt ?? [0, -0.35, 1]), L.foot)),
  };
}

export type Prop =
  | { type: 'box'; at: V; size: V }
  | { type: 'bar'; y: number; z: number }
  | { type: 'parallettes'; y: number; z: number; x: number };
export interface Anim { period: number; pose: (t: number) => Spec; props?: Prop[]; view?: 'side' | 'front' | 'quarter' }

/** 0 -> 1 -> 0 with a short pause at each end. */
const rep = (t: number) => {
  const x = t < 0.5 ? t * 2 : 2 - t * 2;
  const c = Math.min(1, Math.max(0, (x - 0.08) / 0.84));
  return c * c * (3 - 2 * c);
};
/** Alternating sides: returns which side and how far into the rep. */
const alt = (t: number): [boolean, number] => [t < 0.5, rep((t % 0.5) * 2)];
const TAU = Math.PI * 2;
const ANKLE = 0.08;

// ---------- Builders ----------
const stand = (o: Partial<Spec> = {}): Spec => {
  const p = o.p ?? [0, 0.93, 0];
  return {
    p, up: [0, 1, 0], fwd: [0, 0, 1],
    lh: [0.25, p[1] - 0.06, p[2] + 0.02], rh: [-0.25, p[1] - 0.06, p[2] + 0.02],
    lf: [0.11, ANKLE, 0], rf: [-0.11, ANKLE, 0], ...o,
  };
};

/** Prone body pivoting at the feet or knees. Head toward +z, hands stay on `handY/handZ`. */
function pushup(t: number, o: { handY: number; handZ: number; handX?: number; knees?: boolean; lift?: number }): Spec {
  const d = rep(t);
  const pivot: V = [0, o.knees ? 0.07 : 0.1, -0.75];
  const reach = L.upper + L.fore - 0.02;
  const bodyLen = (o.knees ? L.thigh : L.thigh + L.shin) + L.spineLow + L.spineHigh;
  // Height of the shoulders above the pivot at the top and bottom of the rep.
  const topY = o.handY + reach - pivot[1];
  const botY = o.handY + (o.lift ?? 0.17) - pivot[1];
  const h = lerp(topY, botY, d);
  const a = Math.asin(Math.max(-0.9, Math.min(0.95, h / bodyLen)));
  const up: V = [0, Math.sin(a), Math.cos(a)];
  const fwd: V = [0, -Math.cos(a), Math.sin(a)];
  const hipDist = o.knees ? L.thigh : L.thigh + L.shin - 0.004;
  const p = add(pivot, mul(up, hipDist));
  const hx = o.handX ?? 0.24;
  const zShoulder = pivot[2] + Math.cos(a) * bodyLen;
  const handZ = lerp(zShoulder, o.handZ, 0.35);
  const knee = pivot;
  const foot: V = o.knees ? [0.1, 0.22, pivot[2] - 0.38] : [0.1, pivot[1], pivot[2]];
  return {
    p, up, fwd, head: norm([0, Math.sin(a) + 0.2, Math.cos(a)]),
    lh: [hx, o.handY, handZ], rh: [-hx, o.handY, handZ],
    lf: foot, rf: [-foot[0], foot[1], foot[2]],
    lk: o.knees ? sub([0.1, knee[1] - 0.5, knee[2]], p) : [0, -1, 0],
    rk: o.knees ? sub([-0.1, knee[1] - 0.5, knee[2]], p) : [0, -1, 0],
    le: [0.8, 0.45, -1], re: [-0.8, 0.45, -1],
    lt: [0, -1, 0.3], rt: [0, -1, 0.3],
  };
}

const BAR_Y = 2.08;
/** Hanging from the bar at z=0. `h` 0 = dead hang, 1 = chin over bar. */
function hang(h: number, o: Partial<Spec> & { legs?: 'straight' | 'back' | 'box' } = {}): Spec {
  const y = lerp(0.99, 1.43, h);
  const z = lerp(0, -0.12, h);
  const feet: Record<string, [V, V]> = {
    straight: [[0.09, y - 0.83, z + 0.04], [-0.09, y - 0.83, z + 0.04]],
    back: [[0.09, y - 0.66, z - 0.42], [-0.09, y - 0.66, z - 0.42]],
    box: [[0.11, 0.56, 0.3], [-0.11, 0.56, 0.3]],
  };
  const [lf, rf] = feet[o.legs ?? 'straight'];
  return {
    p: [0, y, z], up: norm([0, 1, lerp(0, 0.14, h)]), fwd: [0, 0, 1],
    lh: [0.27, BAR_Y, 0], rh: [-0.27, BAR_Y, 0], le: [1, -0.4, 0.35], re: [-1, -0.4, 0.35],
    lf, rf, ...o,
  };
}

/** Lying on the back, head toward -z. */
const supine = (o: Partial<Spec>): Spec => ({
  p: [0, 0.11, 0], up: [0, 0, -1], fwd: [0, 1, 0],
  lh: [0.28, 0.05, -0.05], rh: [-0.28, 0.05, -0.05],
  lf: [0.11, ANKLE, 0.55], rf: [-0.11, ANKLE, 0.55],
  lk: [0, 1, 0], rk: [0, 1, 0], le: [1, 0.2, 0], re: [-1, 0.2, 0], lt: [0, 0.2, 1], rt: [0, 0.2, 1],
  head: [0, 0, -1], ...o,
});
/** Legs from the hip at angle `a` above the floor, with knee bend. */
const legAt = (p: V, x: number, a: number, straight: boolean, shinDrop = 0): V => {
  const dir: V = [0, Math.sin(a), Math.cos(a)];
  if (straight) return add([x, p[1], p[2]], mul(dir, L.thigh + L.shin - 0.01));
  const knee = add([x, p[1], p[2]], mul(dir, L.thigh));
  return add(knee, mul(norm([0, -shinDrop, 1]), L.shin));
};

/** Hands and knees, head toward +z. */
const quad = (o: Partial<Spec> = {}): Spec => ({
  p: [0, 0.5, -0.27], up: [0, 0.06, 1], fwd: [0, -1, 0],
  lh: [0.19, 0.04, 0.24], rh: [-0.19, 0.04, 0.24],
  lf: [0.11, 0.1, -0.7], rf: [-0.11, 0.1, -0.7],
  lk: [0, -1, 0.3], rk: [0, -1, 0.3], le: [0.3, 0, -1], re: [-0.3, 0, -1],
  lt: [0, -0.3, -1], rt: [0, -0.3, -1], head: [0, 0.1, 1], ...o,
});

const parallettes: Prop = { type: 'parallettes', y: 0.32, z: 0, x: 0.26 };
const bar: Prop = { type: 'bar', y: BAR_Y, z: 0 };

function support(legAngle: number, lift = 0): Spec {
  const p: V = [0, 0.38 + lift, 0];
  const hands = { lh: [0.26, 0.34, 0] as V, rh: [-0.26, 0.34, 0] as V };
  return {
    p, up: [0, 1, 0.08], fwd: [0, 0, 1], ...hands, le: [0.2, 0, -1], re: [-0.2, 0, -1],
    lf: add([0.09, p[1], 0], [0, Math.sin(legAngle) * 0.84, Math.cos(legAngle) * 0.84]),
    rf: add([-0.09, p[1], 0], [0, Math.sin(legAngle) * 0.84, Math.cos(legAngle) * 0.84]),
    lk: [0, 1, 0], rk: [0, 1, 0], lt: [0, 0.1, 1], rt: [0, 0.1, 1],
  };
}

function squat(d: number): Spec {
  const y = lerp(0.93, 0.48, d), z = lerp(0, -0.24, d);
  const lean = lerp(0, 0.6, d);
  return stand({
    p: [0, y, z], up: [0, Math.cos(lean), Math.sin(lean)],
    lh: lv([0.25, 0.87, 0.02], [0.17, y + 0.33, z + 0.72], d), rh: lv([-0.25, 0.87, 0.02], [-0.17, y + 0.33, z + 0.72], d),
    lf: [0.15, ANKLE, 0], rf: [-0.15, ANKLE, 0], lk: [0.25, 0, 1], rk: [-0.25, 0, 1],
    le: [0.6, -1, 0], re: [-0.6, -1, 0],
  });
}

/** One foot steps back (or stays staggered) and the hips drop. */
function lunge(leftBack: boolean, d: number, stepping: boolean): Spec {
  const back = leftBack ? 1 : -1;
  const travel = stepping ? Math.min(1, d * 1.8) : 1;
  const backZ = -0.55 * travel;
  const y = lerp(0.91, 0.54, stepping ? d : d);
  const z = lerp(0, -0.24, travel);
  const backFoot: V = [back * 0.11, ANKLE + 0.07 * travel, backZ];
  const frontFoot: V = [-back * 0.11, ANKLE, 0.04];
  const l = leftBack ? backFoot : frontFoot, r = leftBack ? frontFoot : backFoot;
  return stand({
    p: [0, y, z], up: [0, 1, 0.1], lf: l, rf: r,
    lk: leftBack ? [0, -0.6, 1] : [0, 0, 1], rk: leftBack ? [0, 0, 1] : [0, -0.6, 1],
    rh: [-0.45, 0.98, z + 0.15], lh: [0.25, y - 0.04, z],
    lt: leftBack ? [0, -1, 0.5] : [0, -0.35, 1], rt: leftBack ? [0, -0.35, 1] : [0, -1, 0.5],
  });
}

const plankSpec = (t: number): Spec => {
  const s = pushup(0, { handY: 0.05, handZ: 0.5 });
  const breathe = Math.sin(t * TAU) * 0.006;
  const a = 0.17;
  const up: V = [0, Math.sin(a), Math.cos(a)];
  const p = add([0, 0.1, -0.75], mul(up, L.thigh + L.shin - 0.004));
  p[1] += breathe;
  const shoulderZ = p[2] + Math.cos(a) * (L.spineLow + L.spineHigh);
  return {
    ...s, p, up, fwd: [0, -Math.cos(a), Math.sin(a)], head: [0, 0.2, 1],
    lh: [0.17, 0.045, shoulderZ + L.fore], rh: [-0.17, 0.045, shoulderZ + L.fore],
    le: [0.1, -1, 0], re: [-0.1, -1, 0],
  };
};

export const ANIMS: Record<string, Anim> = {
  'wall-pushup': { period: 3, view: 'side', props: [{ type: 'box', at: [0, 1, 0.66], size: [1, 2, 0.08] }], pose: (t) => {
    const a = lerp(0.14, 0.42, rep(t));
    const up: V = [0, Math.cos(a), Math.sin(a)];
    const p = add([0, ANKLE, -0.1], mul(up, L.thigh + L.shin - 0.004));
    return stand({ p, up, fwd: [0, -Math.sin(a), Math.cos(a)], lf: [0.11, ANKLE, -0.1], rf: [-0.11, ANKLE, -0.1],
      lh: [0.26, 1.28, 0.6], rh: [-0.26, 1.28, 0.6], le: [1, -0.6, -0.3], re: [-1, -0.6, -0.3] });
  } },
  'incline-pushup': { period: 3, view: 'side', props: [{ type: 'box', at: [0, 0.24, 0.44], size: [0.9, 0.48, 0.34] }], pose: (t) => pushup(t, { handY: 0.51, handZ: 0.36 }) },
  'knee-pushup': { period: 3, view: 'side', pose: (t) => pushup(t, { handY: 0.04, handZ: 0.24, knees: true }) },
  pushup: { period: 3, view: 'side', pose: (t) => pushup(t, { handY: 0.04, handZ: 0.55 }) },
  'diamond-pushup': { period: 3, view: 'quarter', pose: (t) => pushup(t, { handY: 0.04, handZ: 0.5, handX: 0.06 }) },
  'archer-pushup': { period: 5, view: 'front', pose: (t) => {
    const [left, d] = alt(t);
    const s = pushup(d / 2, { handY: 0.04, handZ: 0.55, handX: 0.5 });
    const shift = (left ? 1 : -1) * 0.2 * d;
    s.p = [shift, s.p[1], s.p[2]];
    s.lf = [shift * 0.4 + 0.2, s.lf[1], s.lf[2]]; s.rf = [shift * 0.4 - 0.2, s.rf[1], s.rf[2]];
    return s;
  } },
  'one-arm-pushup': { period: 4, view: 'quarter', pose: (t) => {
    const s = pushup(t, { handY: 0.04, handZ: 0.5, handX: 0.1 });
    s.lf = [0.32, s.lf[1], s.lf[2]]; s.rf = [-0.32, s.rf[1], s.rf[2]];
    s.lh = [0.14, 0.04, s.lh[2]];
    s.rh = add(s.p, [-0.02, 0.14, 0.08]); s.re = [-1, 0.5, -0.4];
    return s;
  } },
  'pike-pushup': { period: 3.2, view: 'side', pose: (t) => {
    const d = rep(t);
    const p: V = lv([0, 0.82, -0.2], [0, 0.76, -0.08], d);
    const up = norm(lv([0, -0.55, 0.83], [0, -0.82, 0.57], d));
    return { p, up, fwd: [0, -0.8, -0.6], head: up, lh: [0.24, 0.04, 0.42], rh: [-0.24, 0.04, 0.42],
      le: [0.8, 0.3, -1], re: [-0.8, 0.3, -1], lf: [0.12, 0.1, -0.62], rf: [-0.12, 0.1, -0.62], lt: [0, -0.7, 0.7], rt: [0, -0.7, 0.7] };
  } },
  'support-hold': { period: 4, view: 'quarter', props: [parallettes], pose: (t) => {
    const s = support(-0.5, 0.06 + Math.sin(t * TAU) * 0.008);
    return s;
  } },

  'supported-hang': { period: 4, view: 'quarter', props: [bar, { type: 'box', at: [0, 0.24, 0.34], size: [0.6, 0.48, 0.3] }], pose: (t) => hang(0.02 + Math.sin(t * TAU) * 0.01, { legs: 'box' }) },
  'scap-pull': { period: 2.6, view: 'quarter', props: [bar], pose: (t) => hang(rep(t) * 0.14, { legs: 'back' }) },
  'assisted-pullup': { period: 3.4, view: 'quarter', props: [bar, { type: 'box', at: [0, 0.24, 0.34], size: [0.6, 0.48, 0.3] }], pose: (t) => hang(rep(t), { legs: 'box' }) },
  'negative-pullup': { period: 5.5, view: 'quarter', props: [bar], pose: (t) =>
    // fast step up, slow five-part descent
    hang(t < 0.15 ? t / 0.15 : t < 0.9 ? 1 - (t - 0.15) / 0.75 : 0, { legs: 'back' }) },
  pullup: { period: 3.2, view: 'front', props: [bar], pose: (t) => hang(rep(t), { legs: 'back' }) },
  'c2b-pullup': { period: 3.2, view: 'quarter', props: [bar], pose: (t) => {
    const d = rep(t);
    const s = hang(d * 1.28, { legs: 'back' });
    s.up = [0, 1, -0.3 * d]; s.p = [0, s.p[1] - 0.02 * d, -0.02 - 0.1 * d];
    return s;
  } },
  'muscle-up': { period: 5, view: 'quarter', props: [bar], pose: (t) => {
    const d = rep(t);
    const keys: [number, V, V][] = [[0, [0, 0.99, 0], [0, 1, 0]], [0.45, [0, 1.5, -0.2], [0, 1, -0.15]], [0.68, [0, 1.8, -0.15], [0, 0.8, 0.6]], [1, [0, 2.14, -0.1], [0, 1, 0.1]]];
    const i = Math.max(1, keys.findIndex((k) => k[0] >= d));
    const [a, b] = [keys[i - 1], keys[i]];
    const u = (d - a[0]) / (b[0] - a[0]);
    const p = lv(a[1], b[1], u), up = norm(lv(a[2], b[2], u));
    return { p, up, fwd: [0, 0, 1], lh: [0.25, BAR_Y, 0], rh: [-0.25, BAR_Y, 0],
      le: lv([1, -0.4, 0.3], [0.4, 0.3, -1], d), re: lv([-1, -0.4, 0.3], [-0.4, 0.3, -1], d),
      lf: [0.09, p[1] - 0.83, p[2] + 0.06 * d], rf: [-0.09, p[1] - 0.83, p[2] + 0.06 * d] };
  } },
  superman: { period: 3.2, view: 'side', pose: (t) => {
    const d = rep(t);
    return { p: [0, 0.11, 0], up: [0, 0.3 * d, 1], fwd: [0, -1, 0], head: [0, 0.4 * d + 0.05, 1],
      lh: [0.2, 0.05 + 0.28 * d, 0.99], rh: [-0.2, 0.05 + 0.28 * d, 0.99], le: [1, 0, 0], re: [-1, 0, 0],
      lf: [0.11, 0.08 + 0.2 * d, -0.83], rf: [-0.11, 0.08 + 0.2 * d, -0.83], lk: [0, -1, 0], rk: [0, -1, 0], lt: [0, -0.2, -1], rt: [0, -0.2, -1] };
  } },

  'dead-bug': { period: 5, view: 'quarter', pose: (t) => {
    const [left, d] = alt(t);
    const p: V = [0, 0.11, 0];
    const table = (x: number): V => [x, p[1] + L.thigh, L.shin - 0.02];
    const out = (x: number): V => [x, 0.19, 0.8];
    const armUp = (x: number): V => [x, 0.68, -0.48];
    const armBack = (x: number): V => [x, 0.14, -1.02];
    // Opposite arm and leg move together.
    return supine({
      lh: left ? lv(armUp(0.19), armBack(0.19), d) : armUp(0.19), rh: left ? armUp(-0.19) : lv(armUp(-0.19), armBack(-0.19), d),
      rf: left ? lv(table(-0.11), out(-0.11), d) : table(-0.11), lf: left ? table(0.11) : lv(table(0.11), out(0.11), d),
    });
  } },
  'bent-knee-raise': { period: 3, view: 'side', pose: (t) => {
    const a = lerp(0.35, 1.65, rep(t)), p: V = [0, 0.11, 0];
    return supine({ lf: legAt(p, 0.1, a, false, 0.35), rf: legAt(p, -0.1, a, false, 0.35), lk: [0, 1, -0.3], rk: [0, 1, -0.3] });
  } },
  'reverse-crunch': { period: 3, view: 'side', pose: (t) => {
    const d = rep(t);
    const p: V = [0, 0.11 + 0.14 * d, -0.1 * d];
    const a = lerp(1.45, 2.1, d);
    return supine({ p, up: norm([0, -0.5 * d, -1]), fwd: [0, 1, -0.5 * d], lf: legAt(p, 0.1, a, false, 0.5), rf: legAt(p, -0.1, a, false, 0.5), lk: [0, 1, 0], rk: [0, 1, 0] });
  } },
  'leg-raise': { period: 3.6, view: 'side', pose: (t) => {
    const a = lerp(0.08, 1.5, rep(t)), p: V = [0, 0.11, 0];
    return supine({ lf: legAt(p, 0.1, a, true), rf: legAt(p, -0.1, a, true) });
  } },
  'hanging-knee-raise': { period: 3, view: 'quarter', props: [bar], pose: (t) => {
    const d = rep(t), y = 0.99;
    const foot = (x: number): V => lv([x, y - 0.83, 0.04], [x, y - 0.14, 0.2], d);
    return hang(0, { lf: foot(0.09), rf: foot(-0.09), lk: [0, 0.3, 1], rk: [0, 0.3, 1], p: [0, y, 0.03 * d], up: [0, 1, -0.12 * d] });
  } },
  'hanging-leg-raise': { period: 3.6, view: 'quarter', props: [bar], pose: (t) => {
    const a = lerp(-1.53, 0.1, rep(t)), y = 0.99;
    const foot = (x: number): V => [x, y + Math.sin(a) * 0.84, Math.cos(a) * 0.84];
    return hang(0, { lf: foot(0.09), rf: foot(-0.09), p: [0, y, 0], up: [0, 1, -0.1 * rep(t)] });
  } },
  'l-sit': { period: 4, view: 'side', props: [parallettes], pose: (t) => support(0.02 + Math.sin(t * TAU) * 0.015, 0.05) },
  'dragon-flag': { period: 5, view: 'side', props: [{ type: 'box', at: [0, 0.2, -0.45], size: [0.4, 0.4, 1.1] }], pose: (t) => {
    const a = lerp(0.2, 1.25, rep(t));
    const dir: V = [0, Math.sin(a), Math.cos(a)];
    const neck: V = [0, 0.51, -0.6];
    const p = add(neck, mul(dir, L.spineLow + L.spineHigh));
    const foot = (x: number): V => add([x, p[1], p[2]], mul(dir, L.thigh + L.shin - 0.01));
    return { p, up: mul(dir, -1), fwd: [0, Math.cos(a), -Math.sin(a)], head: [0, 0, -1],
      lh: [0.16, 0.44, -0.95], rh: [-0.16, 0.44, -0.95], le: [1, 0.5, 0], re: [-1, 0.5, 0],
      lf: foot(0.08), rf: foot(-0.08), lt: dir, rt: dir };
  } },
  plank: { period: 4, view: 'side', pose: plankSpec },
  'bird-dog': { period: 5, view: 'quarter', pose: (t) => {
    const [left, d] = alt(t);
    const arm = (x: number): V => lv([x, 0.04, 0.24], [x, 0.56, 0.8], d);
    const leg = (x: number): V => lv([x, 0.1, -0.7], [x, 0.52, -1.1], d);
    return quad(left
      ? { lh: arm(0.19), rf: leg(-0.11), rk: lv([0, -1, 0.3], [0, -1, 0], d) }
      : { rh: arm(-0.19), lf: leg(0.11), lk: lv([0, -1, 0.3], [0, -1, 0], d) });
  } },

  squat: { period: 3, view: 'quarter', pose: (t) => squat(rep(t)) },
  'reverse-lunge': { period: 6, view: 'side', props: [{ type: 'box', at: [-0.48, 0.5, 0.05], size: [0.05, 1, 0.05] }], pose: (t) => {
    const [left, d] = alt(t);
    return lunge(left, d, true);
  } },
  'split-squat': { period: 3.2, view: 'side', pose: (t) => {
    const s = lunge(true, 0.15 + rep(t) * 0.85, false);
    s.lh = [0.2, s.p[1] + 0.02, s.p[2]]; s.rh = [-0.2, s.p[1] + 0.02, s.p[2]];
    s.le = [1, 0, -0.4]; s.re = [-1, 0, -0.4];
    return s;
  } },
  'pistol-squat': { period: 4, view: 'quarter', props: [{ type: 'box', at: [0, 0.6, 0.62], size: [0.6, 0.08, 0.08] }], pose: (t) => {
    const d = rep(t);
    const y = lerp(0.92, 0.42, d), z = lerp(0, -0.22, d), lean = 0.55 * d;
    return stand({ p: [0, y, z], up: [0, Math.cos(lean), Math.sin(lean)], rf: [-0.1, ANKLE, 0], rk: [-0.2, 0, 1],
      lf: lv([0.11, ANKLE, 0.02], [0.1, 0.34, z + 0.8], d), lk: [0, 1, 0.3], lh: [0.2, 0.66, 0.6], rh: [-0.2, 0.66, 0.6], le: [0.6, -1, 0], re: [-0.6, -1, 0] });
  } },
  'glute-bridge': { period: 3, view: 'side', pose: (t) => {
    const d = rep(t);
    const neckZ = -(L.spineLow + L.spineHigh);
    const a = 0.53 * d;
    const up: V = [0, -Math.sin(a), -Math.cos(a)];
    const p = sub([0, 0.11, neckZ], mul(up, L.spineLow + L.spineHigh));
    return supine({ p, up, fwd: [0, Math.cos(a), -Math.sin(a)], lf: [0.12, ANKLE, 0.46], rf: [-0.12, ANKLE, 0.46] });
  } },
  'calf-raise': { period: 2.4, view: 'side', props: [{ type: 'box', at: [-0.46, 0.55, 0.15], size: [0.05, 1.1, 0.05] }], pose: (t) => {
    const d = rep(t), rise = 0.1 * d;
    return stand({ p: [0, 0.93 + rise, 0.03 * d], lf: [0.1, ANKLE + rise, 0.03 * d], rf: [-0.1, ANKLE + rise, 0.03 * d],
      lt: [0, -0.35 - 0.8 * d, 1 - 0.3 * d], rt: [0, -0.35 - 0.8 * d, 1 - 0.3 * d], rh: [-0.43, 1.08 + rise, 0.15] });
  } },
  'single-leg-stand': { period: 5, view: 'quarter', pose: (t) => {
    const sway = Math.sin(t * TAU) * 0.012;
    return stand({ p: [-0.05 + sway, 0.93, 0], rf: [-0.08, ANKLE, 0], lf: [0.12, 0.52, 0.28], lk: [0, 0.3, 1],
      lh: [0.48, 1.0, 0.05], rh: [-0.48, 1.0, 0.05], le: [0, -1, -0.3], re: [0, -1, -0.3] });
  } },

  'wrist-circles': { period: 2.4, view: 'quarter', pose: (t) => {
    const c = Math.cos(t * TAU) * 0.05, s = Math.sin(t * TAU) * 0.05;
    return stand({ lh: [0.17 + c, 1.18 + s, 0.34], rh: [-0.17 - c, 1.18 + s, 0.34], le: [0.5, -1, -0.2], re: [-0.5, -1, -0.2] });
  } },
  'shoulder-rotations': { period: 3, view: 'front', pose: (t) => {
    const c = Math.cos(t * TAU) * 0.14, s = Math.sin(t * TAU) * 0.14;
    return stand({ lh: [0.7, 1.41 + s, c], rh: [-0.7, 1.41 + s, c], le: [0, -1, -0.2], re: [0, -1, -0.2] });
  } },
  'cat-cow': { period: 5, view: 'side', pose: (t) => {
    const w = Math.sin(t * TAU);
    return quad({ arch: w * 0.11, head: [0, 0.1 + w * 0.7, 1] });
  } },
  'hip-mobility': { period: 4, view: 'front', pose: (t) => {
    const x = Math.cos(t * TAU) * 0.11, z = Math.sin(t * TAU) * 0.11;
    const p: V = [x, 0.91, z];
    return stand({ p, up: norm([-x * 0.7, 1, -z * 0.7]), lf: [0.2, ANKLE, 0], rf: [-0.2, ANKLE, 0],
      lh: [x + 0.17, 0.99, z], rh: [x - 0.17, 0.99, z], le: [1, 0, -0.3], re: [-1, 0, -0.3] });
  } },
  'ankle-mobility': { period: 3, view: 'side', props: [{ type: 'box', at: [0, 0.9, 0.72], size: [0.8, 1.8, 0.06] }], pose: (t) => {
    const d = rep(t);
    return stand({ p: [0, 0.86 - 0.04 * d, -0.1 + 0.2 * d], up: [0, 1, 0.12], lf: [0.11, ANKLE, 0.14], rf: [-0.11, ANKLE, -0.36],
      lh: [0.22, 1.25, 0.64], rh: [-0.22, 1.25, 0.64], le: [0.7, -1, 0], re: [-0.7, -1, 0] });
  } },
  walking: { period: 1.3, view: 'side', pose: (t) => {
    const foot = (x: number, u: number): V => {
      // first half: on the ground moving back; second half: swinging forward
      const z = u < 0.5 ? 0.3 - u * 1.2 : -0.3 + (u - 0.5) * 1.2;
      return [x, ANKLE + (u < 0.5 ? 0 : Math.sin((u - 0.5) * TAU) * 0.11), z];
    };
    const lf = foot(0.1, t), rf = foot(-0.1, (t + 0.5) % 1);
    return stand({ p: [0, 0.89 + Math.abs(Math.sin(t * TAU)) * 0.02, 0], up: [0, 1, 0.05], lf, rf,
      lh: [0.24, 0.9, -lf[2] * 0.8], rh: [-0.24, 0.9, -rf[2] * 0.8] });
  } },
  march: { period: 1.4, view: 'quarter', pose: (t) => {
    const l = Math.max(0, Math.sin(t * TAU)), r = Math.max(0, -Math.sin(t * TAU));
    return stand({ p: [0, 0.92, 0], lf: [0.11, ANKLE + l * 0.46, l * 0.2], rf: [-0.11, ANKLE + r * 0.46, r * 0.2],
      lh: [0.25, 0.92 + r * 0.35, 0.05 + r * 0.28], rh: [-0.25, 0.92 + l * 0.35, 0.05 + l * 0.28] });
  } },
  'jumping-jack': { period: 1.4, view: 'front', pose: (t) => {
    const d = rep(t), hop = Math.sin(d * Math.PI) * 0.08;
    const x = lerp(0.1, 0.36, d), a = lerp(0.12, 3.0, d);
    return stand({ p: [0, 0.93 - 0.04 * d + hop, 0], lf: [x, ANKLE + hop, 0], rf: [-x, ANKLE + hop, 0],
      lh: [0.19 + Math.sin(a) * 0.56, 1.4 - Math.cos(a) * 0.56, 0.02], rh: [-0.19 - Math.sin(a) * 0.56, 1.4 - Math.cos(a) * 0.56, 0.02],
      le: [1, 0, -0.3], re: [-1, 0, -0.3] });
  } },
};

export const poseAt = (id: string, t: number) => solve((ANIMS[id] ?? ANIMS.squat).pose(((t % 1) + 1) % 1));
