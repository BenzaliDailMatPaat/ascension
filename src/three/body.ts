/**
 * The athletic model (MakeHuman CC0, prepared by scripts/build-body.mjs) skinned onto the app's skeleton.
 * The 53 source bones are merged into one matrix per body segment, mapped from the model's joints onto the pose.
 */
import * as THREE from 'three';
import { REGIONS } from '../data/regions';
import type { Muscle } from '../lib/types';
import { L, type Pose, type V } from './pose';

export interface BodyData {
  meta: { verts: number; tris: number; bones: { n: string; parent: number; h: V; t: V }[] };
  bin: ArrayBuffer;
}
export type Grip = 'auto' | 'surface' | 'wall' | 'bar' | 'parallettes';

let cache: Promise<BodyData> | null = null;
export function loadBody() {
  return (cache ??= Promise.all([
    fetch('body/body.json').then((r) => r.json()),
    fetch('body/body.bin').then((r) => r.arrayBuffer()),
  ]).then(([meta, bin]) => ({ meta, bin })).catch((e) => { cache = null; throw e; }));
}

/** Overall size of the model relative to the skeleton's units. */
const K = 1.07;
const SEGMENTS = ['abdomen', 'ribcage', 'neck', 'head',
  'upperL', 'foreL', 'handL', 'fingersL', 'tipsL', 'thighL', 'shinL', 'footL',
  'upperR', 'foreR', 'handR', 'fingersR', 'tipsR', 'thighR', 'shinR', 'footR'] as const;
type Segment = (typeof SEGMENTS)[number];

function segmentOf(name: string): Segment {
  const S = name.endsWith('_r') ? 'R' : 'L';
  if (/^(index|middle|ring|pinky)_01/.test(name)) return `fingers${S}`;
  if (/^(index|middle|ring|pinky)_0/.test(name)) return `tips${S}`;
  if (/^(hand|thumb)/.test(name)) return `hand${S}`;
  if (/^upperarm/.test(name)) return `upper${S}`;
  if (/^lowerarm/.test(name)) return `fore${S}`;
  if (/^thigh/.test(name)) return `thigh${S}`;
  if (/^calf/.test(name)) return `shin${S}`;
  if (/^(foot|ball)/.test(name)) return `foot${S}`;
  if (name === 'head') return 'head';
  if (name.startsWith('neck')) return 'neck';
  return /spine_0[23]|clavicle/.test(name) ? 'ribcage' : 'abdomen';
}

const v = (a: V) => new THREE.Vector3(...a);
/** Frame at `from`, +y toward `to`, +z as close to `front` as possible. */
function frame(from: THREE.Vector3, to: THREE.Vector3, front: THREE.Vector3) {
  const y = to.clone().sub(from).normalize();
  const z = front.clone().addScaledVector(y, -front.dot(y));
  if (z.lengthSq() < 1e-6) z.set(y.y, y.z, y.x).addScaledVector(y, -z.dot(y));
  z.normalize();
  return new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z).setPosition(from);
}

/** Where each segment sits for a pose: start, end and which way it faces. */
function segments(p: Pose, palm: (s: 'l' | 'r') => THREE.Vector3, tip: (s: 'l' | 'r') => THREE.Vector3) {
  const fwd = v(p.fwd), chestFwd = v(p.chestFwd), up = new THREE.Vector3(0, 1, 0);
  const out = {} as Record<Segment, [THREE.Vector3, THREE.Vector3, THREE.Vector3]>;
  out.abdomen = [v(p.pelvis), v(p.chest), fwd];
  out.ribcage = [v(p.chest), v(p.neck), chestFwd];
  out.neck = [v(p.neck), v(p.head), chestFwd];
  out.head = [v(p.head), v(p.head).multiplyScalar(2).sub(v(p.neck)), chestFwd];
  for (const [s, S] of [['l', 'L'], ['r', 'R']] as const) {
    const sh = v(p[`${s}Shoulder`]), el = v(p[`${s}Elbow`]), wr = v(p[`${s}Wrist`]);
    const hp = v(p[`${s}Hip`]), kn = v(p[`${s}Knee`]), an = v(p[`${s}Ankle`]);
    // The biceps side follows the forearm; the front of the leg follows the kneecap.
    const upperDir = el.clone().sub(sh).normalize();
    const armFront = wr.clone().sub(el);
    armFront.addScaledVector(upperDir, -armFront.dot(upperDir)).addScaledVector(chestFwd, 0.08);
    const legFront = kn.clone().sub(hp.clone().add(an).multiplyScalar(0.5)).multiplyScalar(6).addScaledVector(fwd, 0.15);
    out[`upper${S}`] = [sh, el, armFront];
    out[`fore${S}`] = [el, wr, armFront];
    out[`hand${S}`] = out[`fingers${S}`] = out[`tips${S}`] = [wr, tip(s), palm(s)];
    out[`thigh${S}`] = [hp, kn, legFront];
    out[`shin${S}`] = [kn, an, legFront];
    out[`foot${S}`] = [an, v(p[`${s}Toe`]), up];
  }
  return out;
}

/** The model's own joints, described the same way as a pose. */
function bindPose(data: BodyData) {
  const bone = Object.fromEntries(data.meta.bones.map((b) => [b.n, v(b.h)])) as Record<string, THREE.Vector3>;
  const a = (x: THREE.Vector3) => x.toArray() as V;
  const pelvis = bone.thigh_l.clone().add(bone.thigh_r).multiplyScalar(0.5);
  const neck = new THREE.Vector3(0, bone.upperarm_l.y + 0.08 / K, bone.neck_01.z);
  const chest = pelvis.clone().lerp(neck, 0.51);
  const pose = { pelvis: a(pelvis), chest: a(chest), neck: a(neck), head: [0, neck.y + 0.16, bone.head.z - 0.02] as V, fwd: [0, 0, 1] as V, chestFwd: [0, 0, 1] as V, side: [1, 0, 0] as V } as Pose;
  const palms = {} as Record<'l' | 'r', THREE.Vector3>, tips = {} as Record<'l' | 'r', THREE.Vector3>;
  const curl = {} as Record<'l' | 'r', { knuckle: THREE.Vector3; middle: THREE.Vector3; axis: THREE.Vector3 }>;
  for (const s of ['l', 'r'] as const) {
    const wrist = bone[`hand_${s}`], dir = bone[`middle_01_${s}`].clone().sub(wrist).normalize();
    const palm = bone[`index_01_${s}`].clone().sub(wrist).cross(bone[`pinky_01_${s}`].clone().sub(wrist)).normalize();
    if (palm.y > 0) palm.negate(); // palms face down in the source A-pose
    palms[s] = palm;
    tips[s] = wrist.clone().addScaledVector(dir, L.hand / K);
    curl[s] = { knuckle: bone[`middle_01_${s}`], middle: bone[`middle_02_${s}`], axis: dir.clone().cross(palm).normalize() };
    pose[`${s}Shoulder`] = a(bone[`upperarm_${s}`]); pose[`${s}Elbow`] = a(bone[`lowerarm_${s}`]); pose[`${s}Wrist`] = a(wrist);
    pose[`${s}Hip`] = a(bone[`thigh_${s}`]); pose[`${s}Knee`] = a(bone[`calf_${s}`]); pose[`${s}Ankle`] = a(bone[`foot_${s}`]);
    pose[`${s}Toe`] = a(bone[`foot_${s}`].clone().add(bone[`ball_${s}`].clone().sub(bone[`foot_${s}`]).normalize().multiplyScalar(L.foot / K)));
  }
  return { segs: segments(pose, (s) => palms[s], (s) => tips[s]), curl };
}

/** One matrix per segment, carrying model-space vertices onto the pose. */
export function poser(data: BodyData) {
  const bind = bindPose(data);
  const inverse = Object.fromEntries(SEGMENTS.map((n) => [n, frame(...bind.segs[n]).invert()])) as Record<Segment, THREE.Matrix4>;
  const length = Object.fromEntries(SEGMENTS.map((n) => [n, bind.segs[n][0].distanceTo(bind.segs[n][1])])) as Record<Segment, number>;
  const about = (point: THREE.Vector3, axis: THREE.Vector3, angle: number) => new THREE.Matrix4().makeTranslation(point)
    .multiply(new THREE.Matrix4().makeRotationAxis(axis, angle)).multiply(new THREE.Matrix4().makeTranslation(point.clone().negate()));

  return (p: Pose, grip: Grip = 'auto') => {
    const resting = (s: 'l' | 'r') => grip === 'surface' || (grip === 'auto' && p[`${s}Wrist`][1] < 0.1);
    const inward = (s: 'l' | 'r') => v(p.side).multiplyScalar(s === 'l' ? -1 : 1);
    const palm = (s: 'l' | 'r') => (resting(s) ? new THREE.Vector3(0, -1, 0) : grip === 'wall' ? new THREE.Vector3(0, 0, 1) : grip === 'bar' ? v(p.chestFwd) : inward(s));
    const tip = (s: 'l' | 'r') => {
      const w = v(p[`${s}Wrist`]);
      if (grip === 'wall') return w.add(new THREE.Vector3(0, L.hand, 0));
      if (grip === 'surface') return w.add(new THREE.Vector3(0, 0, L.hand));
      return v(p[`${s}Tip`]);
    };
    const segs = segments(p, palm, tip);
    const out = {} as Record<Segment, THREE.Matrix4>;
    for (const n of SEGMENTS) {
      const [from, to] = segs[n];
      const stretch = /^(hand|fingers|tips|foot|head)/.test(n) ? K : from.distanceTo(to) / length[n];
      out[n] = frame(...segs[n]).scale(new THREE.Vector3(K, stretch, K)).multiply(inverse[n]);
    }
    // Curl the fingers round a bar, relax them in the air, keep them flat on a surface.
    for (const [s, S] of [['l', 'L'], ['r', 'R']] as const) {
      const bend = grip === 'bar' || grip === 'parallettes' ? 1.35 : resting(s) || grip === 'wall' ? 0 : 0.3;
      const c = bind.curl[s];
      out[`fingers${S}`].multiply(about(c.knuckle, c.axis, bend));
      out[`tips${S}`].multiply(about(c.knuckle, c.axis, bend)).multiply(about(c.middle, c.axis, bend * 1.15));
    }
    return out;
  };
}

export function buildGeometry(data: BodyData) {
  const { verts: n, tris } = data.meta;
  let at = 0;
  const take = (bytes: number) => data.bin.slice(at, (at += bytes));
  const position = new Float32Array(take(n * 12));
  const index = new Uint16Array(take(tris * 6));
  const bone = new Uint8Array(take(n * 4));
  const weight = new Uint16Array(take(n * 8));
  const region = new Uint8Array(take(n));
  const shorts = new Uint8Array(take(n));
  const merged = data.meta.bones.map((b) => SEGMENTS.indexOf(segmentOf(b.n)));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from(bone, (b) => merged[b]), 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4, true));
  geometry.computeVertexNormals();
  return { geometry, region, shorts };
}

const SKIN = new THREE.Color('#596275');
const SHORTS = new THREE.Color('#0d111b');
const PRIMARY = new THREE.Color('#34d4ff');
const SECONDARY = new THREE.Color('#8f63ff');

export function createBody(data: BodyData) {
  const { geometry, region, shorts } = buildGeometry(data);
  const count = data.meta.verts;
  const color = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const glow = new THREE.BufferAttribute(new Float32Array(count), 1);
  geometry.setAttribute('color', color);
  geometry.setAttribute('glow', glow);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.15 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = `attribute float glow;\nvarying float vGlow;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    shader.fragmentShader = `varying float vGlow;\n${shader.fragmentShader}`.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow;');
  };

  const root = new THREE.Group();
  const bones = SEGMENTS.map((name) => { const b = new THREE.Bone(); b.name = name; b.matrixAutoUpdate = false; root.add(b); return b; });
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.frustumCulled = false;
  root.add(mesh);
  mesh.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());

  const solveSegments = poser(data);
  const apply = (p: Pose, grip?: Grip) => {
    const m = solveSegments(p, grip);
    SEGMENTS.forEach((name, i) => { bones[i].matrix.copy(m[name]); bones[i].matrixWorldNeedsUpdate = true; });
  };

  function highlight(primary: Muscle[], secondary: Muscle[]) {
    const ids = (list: Muscle[]) => new Set(REGIONS.filter((r) => list.includes(r.muscle)).map((r) => r.id));
    const a = ids(primary), b = ids(secondary);
    for (let i = 0; i < count; i++) {
      const tone = a.has(region[i]) ? PRIMARY : b.has(region[i]) ? SECONDARY : null;
      const c = tone ?? (shorts[i] ? SHORTS : SKIN);
      color.setXYZ(i, c.r, c.g, c.b);
      glow.setX(i, tone === PRIMARY ? 0.26 : tone ? 0.18 : 0);
    }
    color.needsUpdate = glow.needsUpdate = true;
  }
  highlight([], []);

  return { root, highlight, apply, dispose: () => { geometry.dispose(); material.dispose(); mesh.skeleton.dispose(); } };
}
