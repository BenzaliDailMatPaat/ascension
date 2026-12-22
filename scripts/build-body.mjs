/**
 * Builds the app's human body from MakeHuman CC0 assets (see docs/ASSETS.md).
 * Run: node scripts/build-body.mjs
 * Writes public/body/: body.json + body.bin (rigged mesh), front/back.png (illustration), front/back-ids.png (muscle regions).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, gunzipSync } from 'node:zlib';

const SRC = new URL('../assets-src/makehuman/', import.meta.url);
const OUT = new URL('../public/body/', import.meta.url);
const read = (f) => readFileSync(new URL(f, SRC));

// ---------- Mesh, shaped into a lean athletic young man ----------
const V = [], faces = [], groups = {};
let group = '';
for (const line of read('base.obj').toString().split('\n')) {
  const p = line.trim().split(/\s+/);
  if (p[0] === 'v') V.push([+p[1], +p[2], +p[3]]);
  else if (p[0] === 'g') group = p[1];
  else if (p[0] === 'f') {
    const ids = p.slice(1).map((s) => parseInt(s, 10) - 1);
    (groups[group] ??= new Set()); ids.forEach((i) => groups[group].add(i));
    if (group === 'body') faces.push(ids);
  }
}
function morph(file, amount) {
  for (const line of gunzipSync(read(file)).toString().split('\n')) {
    const p = line.trim().split(/\s+/);
    if (p.length !== 4 || p[0].startsWith('#')) continue;
    const v = V[+p[0]];
    for (let k = 0; k < 3; k++) v[k] += +p[k + 1] * amount;
  }
}
morph('asian-male-young.target.gz', 1);
morph('universal-male-young-maxmuscle-averageweight.target.gz', 0.72);

// Decimetres to metres, soles on the floor.
const floor = Math.min(...[...groups.body].map((i) => V[i][1]));
for (const v of V) { v[0] *= 0.1; v[1] = (v[1] - floor) * 0.1; v[2] *= 0.1; }

// ---------- Skeleton ----------
const rig = JSON.parse(read('rig.game_engine.json').toString());
const skin = JSON.parse(read('weights.game_engine.json').toString()).weights;
const mean = (ids) => ids.reduce((a, i) => [a[0] + V[i][0] / ids.length, a[1] + V[i][1] / ids.length, a[2] + V[i][2] / ids.length], [0, 0, 0]);
function joint(j) {
  if (j.strategy === 'CUBE') return mean([...groups[j.cube_name]]);
  if (j.strategy === 'MEAN') return mean(j.vertex_indices);
  if (j.strategy === 'VERTEX') return [...V[j.vertex_index]];
  throw new Error(`Unknown joint strategy ${j.strategy}`);
}
const names = Object.keys(rig.bones ?? rig).filter((n) => (rig.bones ?? rig)[n].head);
const def = rig.bones ?? rig;
const bones = names.map((n) => ({ n, parent: names.indexOf(def[n].parent), h: joint(def[n].head), t: joint(def[n].tail) }));
const bone = (n) => bones[names.indexOf(n)];

// ---------- Body vertices only, triangulated ----------
const used = [...groups.body].sort((a, b) => a - b);
const remap = new Map(used.map((v, i) => [v, i]));
const pos = used.map((i) => [...V[i]]);
let tris = [];
for (const f of faces) for (let k = 2; k < f.length; k++) tris.push([remap.get(f[0]), remap.get(f[k - 1]), remap.get(f[k])]);
const influences = used.map(() => []);
names.forEach((n, b) => { for (const [v, w] of skin[n] ?? []) { const i = remap.get(v); if (i !== undefined && w > 0) influences[i].push([b, w]); } });
const weights = influences.map((list) => {
  const top = list.sort((a, b) => b[1] - a[1]).slice(0, 4);
  const sum = top.reduce((a, x) => a + x[1], 0) || 1;
  return top.length ? top.map(([b, w]) => [b, w / sum]) : [[names.indexOf('pelvis'), 1]];
});

// Close eye and mouth openings so the head can be smoothed into a faceless one.
const edges = new Map();
for (const t of tris) for (let k = 0; k < 3; k++) edges.set(`${t[k]},${t[(k + 1) % 3]}`, [t[k], t[(k + 1) % 3]]);
const open = new Map();
for (const [a, b] of edges.values()) if (!edges.has(`${b},${a}`)) open.set(a, b);
while (open.size) {
  const [start] = open.keys();
  const loop = [];
  for (let a = start; open.has(a); ) { const b = open.get(a); open.delete(a); loop.push(a); a = b; }
  if (loop.length < 3) continue;
  const centre = pos.length;
  pos.push(loop.reduce((s, i) => s.map((x, k) => x + pos[i][k] / loop.length), [0, 0, 0]));
  weights.push(weights[loop[0]]);
  loop.forEach((a, i) => tris.push([loop[(i + 1) % loop.length], a, centre]));
}

const neighbours = pos.map(() => new Set());
for (const [a, b, c] of tris) { neighbours[a].add(b).add(c); neighbours[b].add(a).add(c); neighbours[c].add(a).add(b); }
function smooth(test, rounds, k = 0.6) {
  const ids = pos.map((p, i) => i).filter((i) => test(pos[i], i));
  for (let r = 0; r < rounds; r++) {
    const next = ids.map((i) => {
      const n = [...neighbours[i]];
      return pos[i].map((x, a) => x + (n.reduce((s, j) => s + pos[j][a] / n.length, 0) - x) * k);
    });
    ids.forEach((i, j) => { pos[i] = next[j]; });
  }
}
const neck = bone('neck_01').h, headJ = bone('head').h, pelvisJ = bone('pelvis').h, hipY = bone('thigh_l').h[1];
const faceZ = headJ[2] - 0.012;
const front = Math.max(...pos.filter((p) => p[1] > headJ[1] && p[1] < headJ[1] + 0.06).map((p) => p[2])) - 0.006;
pos.forEach((p) => {
  if (p[1] < 1.415 || p[2] < faceZ || Math.abs(p[0]) > 0.068) return;
  const d = 1 - (p[0] / 0.082) ** 2 - ((p[1] - 1.515) / 0.125) ** 2;
  const z = faceZ + (front - faceZ) * Math.sqrt(Math.max(0.04, d));
  // Fade the change in at the sides and under the chin so there is no seam.
  const k = Math.min(1, (0.068 - Math.abs(p[0])) / 0.02) * Math.min(1, (p[1] - 1.415) / 0.03) * Math.min(1, (p[2] - faceZ) / 0.03);
  p[2] += (z - p[2]) * k;
});
smooth((p) => p[1] > 1.43 && p[2] > faceZ + 0.02 && Math.abs(p[0]) < 0.06, 12);
smooth((p) => p[1] > hipY - 0.12 && p[1] < pelvisJ[1] && Math.abs(p[0]) < 0.07 && p[2] > 0.02, 25);

function normalsOf(P) {
  const N = P.map(() => [0, 0, 0]);
  for (const [a, b, c] of tris) {
    const u = P[b].map((x, k) => x - P[a][k]), v = P[c].map((x, k) => x - P[a][k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) N[i][k] += n[k];
  }
  return N.map((n) => { const l = Math.hypot(...n) || 1; return n.map((x) => x / l); });
}

// ---------- Muscle regions (ids are shared with src/data/regions.ts) ----------
const FAMILY = (n) => (/^(upperarm)/.test(n) ? 'upper' : /^lowerarm/.test(n) ? 'fore' : /^(hand|thumb|index|middle|ring|pinky)/.test(n) ? 'hand'
  : /^thigh/.test(n) ? 'thigh' : /^calf/.test(n) ? 'calf' : /^(foot|ball)/.test(n) ? 'foot' : /^(head)/.test(n) ? 'head' : /^neck/.test(n) ? 'neck' : 'torso');
const share = weights.map((w) => {
  const sum = {};
  for (const [b, x] of w) { const f = FAMILY(names[b]); sum[f] = (sum[f] ?? 0) + x; }
  return sum;
});
const strongest = (sum) => Object.entries(sum).sort((a, b) => b[1] - a[1])[0][0];
const family = share.map(strongest);
const sh = bone('upperarm_l').h, elbow = bone('lowerarm_l').h, wrist = bone('hand_l').h, hip = bone('thigh_l').h, knee = bone('calf_l').h, ankle = bone('foot_l').h;
const chestTop = neck[1] - 0.03, chestLow = bone('spine_03').h[1] - 0.005, waist = pelvisJ[1];
const lerp = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));
/** Position along a limb segment (0 at its start) and how far the surface faces forward. */
const along = (p, a, b) => {
  const s = p[0] < 0 ? -1 : 1;
  const d = [(b[0] - a[0]) * s, b[1] - a[1], b[2] - a[2]], r = [p[0] - a[0] * s, p[1] - a[1], p[2] - a[2]];
  return (r[0] * d[0] + r[1] * d[1] + r[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2);
};
// Torso and leg muscles are drawn as curves over the front and back views (pixels of a 600x1200 chart,
// figure's left half shown on the right; the other side is mirrored). Each entry: [region id, outline].
const CHART = 712.5;
const spline = (pts) => pts.flatMap((p1, i) => {
  const n = pts.length, p0 = pts[(i + n - 1) % n], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
  return [0, 0.2, 0.4, 0.6, 0.8].map((t) => [0, 1].map((k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t ** 3)));
});
const shapes = (list) => list.map(([r, pts]) => [r, spline(pts)]);
const FRONT = shapes([
  [9, [[316, 188], [330, 200], [378, 214], [345, 216], [316, 210]]],
  [2, [[303, 224], [335, 217], [378, 224], [404, 248], [412, 296], [394, 330], [360, 348], [325, 345], [303, 330], [302, 270]]],
  [5, [[303, 356], [325, 353], [343, 362], [344, 388], [325, 392], [303, 390]]],
  [5, [[303, 400], [325, 399], [345, 404], [345, 436], [326, 442], [303, 440]]],
  [5, [[303, 450], [326, 450], [345, 456], [342, 486], [325, 492], [303, 490]]],
  [5, [[303, 500], [325, 501], [340, 506], [332, 550], [316, 580], [303, 586]]],
  [6, [[354, 362], [372, 352], [390, 340], [386, 362], [392, 372], [384, 388], [388, 430], [378, 478], [390, 532], [366, 552], [346, 568], [350, 505], [356, 440], [354, 396]]],
  [17, [[344, 575], [368, 560], [388, 550], [372, 590], [352, 635], [336, 648], [324, 622]]],
  [7, [[366, 602], [388, 632], [400, 700], [398, 780], [392, 818], [378, 788], [364, 720], [356, 650]]],
  [7, [[398, 588], [422, 625], [431, 680], [427, 745], [414, 815], [404, 824], [406, 750], [400, 672], [392, 622]]],
  [7, [[352, 722], [368, 748], [384, 800], [390, 836], [374, 854], [354, 838], [344, 800], [343, 752]]],
  [8, [[360, 876], [374, 892], [386, 940], [392, 1000], [384, 1012], [370, 975], [357, 925], [355, 892]]],
  [8, [[408, 872], [428, 892], [442, 940], [444, 990], [436, 1055], [426, 1065], [420, 990], [406, 920]]],
]);
const BACK = shapes([
  [9, [[303, 168], [316, 186], [340, 204], [392, 222], [396, 234], [358, 248], [334, 290], [316, 350], [303, 392], [290, 350], [296, 250]]],
  [12, [[354, 254], [378, 240], [402, 240], [408, 276], [394, 310], [368, 322], [342, 318], [338, 292]]],
  [13, [[338, 326], [368, 334], [396, 322], [410, 296], [406, 345], [394, 398], [374, 448], [346, 486], [330, 462], [318, 420], [308, 404], [322, 362]]],
  [14, [[305, 418], [318, 432], [330, 466], [340, 502], [338, 540], [322, 556], [305, 560]]],
  [6, [[356, 488], [376, 458], [390, 436], [382, 482], [390, 538], [366, 548], [344, 550], [348, 514]]],
  [15, [[304, 566], [330, 556], [368, 556], [402, 566], [424, 600], [426, 644], [402, 672], [368, 684], [336, 682], [308, 664]]],
  [16, [[384, 690], [410, 686], [424, 700], [422, 760], [412, 830], [398, 852], [392, 800], [384, 740]]],
  [16, [[320, 690], [350, 696], [372, 692], [380, 744], [384, 800], [378, 850], [362, 840], [346, 790], [330, 745]]],
  [8, [[360, 868], [378, 866], [390, 888], [396, 935], [392, 984], [378, 990], [364, 958], [354, 906]]],
  [8, [[396, 868], [416, 866], [432, 892], [442, 940], [436, 978], [418, 994], [404, 968], [398, 915]]],
]);
const within = (poly, x, y) => poly.reduce((hit, [ax, ay], i) => {
  const [bx, by] = poly[(i + poly.length - 1) % poly.length];
  return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !hit : hit;
}, false);

/** Returns [region id, detail] where detail keeps neighbouring shapes apart for contour lines. */
function classify(p, n, f) {
  const [x, y] = p, ax = Math.abs(x), side = x > 0 ? 1 : 2;
  if (f === 'hand' || f === 'foot' || f === 'head') return [0, 0];
  // Arms: limb coordinates, so the shapes follow the arm whatever its angle.
  const nearShoulder = ax > sh[0] - 0.012 && y > sh[1] - 0.07 && y < sh[1] + 0.055;
  if (f === 'upper' || f === 'fore' || nearShoulder) {
    const [a, b] = f === 'fore' ? [elbow, wrist] : [sh, elbow];
    const t = along(p, a, b);
    const s = x < 0 ? -1 : 1;
    const axis = [(b[0] - a[0]) * s, b[1] - a[1], b[2] - a[2]];
    const radial = [x - a[0] * s - axis[0] * t, y - a[1] - axis[1] * t, p[2] - a[2] - axis[2] * t];
    const around = Math.atan2((radial[0] * s) * 0.7 + radial[1] * 0.7, radial[2]); // 0 = front, PI = back, +PI/2 = outer
    if (f === 'fore') return t > 0.03 && t < 0.8 - 0.1 * Math.cos(around) ? [4, side] : [0, 0];
    const outer = Math.max(0, Math.sin(around));
    if (t < 0.2 + 0.24 * outer * outer) return n[2] > -0.1 ? [1, side] : [10, side];
    const belly = (from, to, width) => t > from && t < to && width * Math.sin((Math.PI * (t - from)) / (to - from)) ** 0.55;
    const front = belly(0.3, 0.97, 1.35), back = belly(0.22, 0.95, 1.75);
    if (front && Math.abs(around) < front) return [3, side];
    if (back && Math.PI - Math.abs(around) < back) return [11, side];
    return [0, 0];
  }
  const list = n[2] > 0 ? FRONT : BACK;
  const px = 300 + ax * CHART, py = 1180 - y * CHART;
  const i = list.findIndex(([, poly]) => within(poly, px, py));
  return i < 0 ? [0, 0] : [list[i][0], (i % 14) * 2 + side];
}
const isShorts = (p, f) => (f === 'torso' || f === 'thigh') && p[1] > hip[1] - 0.2 && p[1] < waist + 0.028;

// Lift the shorts off the skin a little.
const restNormals = normalsOf(pos);
pos.forEach((p, i) => { if (isShorts(p, family[i])) pos[i] = p.map((x, k) => x + restNormals[i][k] * 0.004); });
const N = normalsOf(pos);
const region = pos.map((p, i) => classify(p, N[i], family[i])[0]);

// ---------- Write the rigged mesh ----------
mkdirSync(OUT, { recursive: true });
const n = pos.length;
const chunks = [
  Buffer.from(new Float32Array(pos.flat()).buffer),
  Buffer.from(new Uint16Array(tris.flat()).buffer),
  Buffer.from(Uint8Array.from({ length: n * 4 }, (_, i) => weights[i >> 2][i & 3]?.[0] ?? 0).buffer),
  Buffer.from(Uint16Array.from({ length: n * 4 }, (_, i) => Math.round((weights[i >> 2][i & 3]?.[1] ?? 0) * 65535)).buffer),
  Buffer.from(Uint8Array.from(region).buffer),
  Buffer.from(Uint8Array.from(pos, (p, i) => (isShorts(p, family[i]) ? 1 : 0)).buffer),
];
writeFileSync(new URL('body.bin', OUT), Buffer.concat(chunks));
const round = (v) => v.map((x) => +x.toFixed(5));
writeFileSync(new URL('body.json', OUT), JSON.stringify({ verts: n, tris: tris.length, bones: bones.map((b) => ({ n: b.n, parent: b.parent, h: round(b.h), t: round(b.t) })) }));

// ---------- Illustration: relaxed stance, software rendered ----------
function lowerArms(P) {
  const out = P.map((p) => [...p]);
  for (const side of ['l', 'r']) {
    const S = bone(`upperarm_${side}`).h, W = bone(`hand_${side}`).h, s = Math.sign(S[0]);
    // Bring the arm to about 13 degrees from vertical, rotating in the frontal plane.
    const turn = Math.atan2((W[0] - S[0]) * s, S[1] - W[1]) - 0.23;
    const arm = new Set(names.map((nm, i) => [nm, i]).filter(([nm]) => nm.endsWith(`_${side}`) && /^(upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)/.test(nm)).map(([, i]) => i));
    out.forEach((p, i) => {
      const w = weights[i].reduce((a, [b, x]) => a + (arm.has(b) ? x : 0), 0);
      if (!w) return;
      const a = -turn * w * s, dx = p[0] - S[0], dy = p[1] - S[1];
      out[i] = [S[0] + dx * Math.cos(a) - dy * Math.sin(a), S[1] + dx * Math.sin(a) + dy * Math.cos(a), p[2]];
    });
  }
  return out;
}
const posed = lowerArms(pos), posedN = normalsOf(posed);

const W = 600, H = 1200, SS = 2;
const height = Math.max(...posed.map((p) => p[1]));
const scale = ((H - 40) * SS) / height;

function render(view) {
  const w = W * SS, h = H * SS, flip = view === 'back' ? -1 : 1;
  const depth = new Float32Array(w * h).fill(-1e9), id = new Uint8Array(w * h), detail = new Uint8Array(w * h), cover = new Uint8Array(w * h), shorts = new Uint8Array(w * h);
  const normal = new Float32Array(w * h * 3), tall = new Float32Array(w * h);
  const screen = posed.map((p) => [w / 2 + p[0] * flip * scale, h - 20 * SS - p[1] * scale, p[2] * flip]);
  for (const t of tris) {
    const [a, b, c] = t.map((i) => screen[i]);
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (!area) continue;
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); y <= Math.min(h - 1, Math.ceil(Math.max(a[1], b[1], c[1]))); y++) {
      for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); x <= Math.min(w - 1, Math.ceil(Math.max(a[0], b[0], c[0]))); x++) {
        const u = ((b[0] - x) * (c[1] - y) - (c[0] - x) * (b[1] - y)) / area;
        const v = ((c[0] - x) * (a[1] - y) - (a[0] - x) * (c[1] - y)) / area;
        const s = 1 - u - v;
        if (u < -1e-4 || v < -1e-4 || s < -1e-4) continue;
        const z = u * a[2] + v * b[2] + s * c[2];
        const k = y * w + x;
        if (z <= depth[k]) continue;
        depth[k] = z; cover[k] = 1;
        const at = (src, m) => u * src[t[0]][m] + v * src[t[1]][m] + s * src[t[2]][m];
        let nr = [at(posedN, 0), at(posedN, 1), at(posedN, 2)];
        // Which limb this pixel belongs to, blended so borders stay smooth.
        const mix = {};
        [u, v, s].forEach((b, j) => { for (const f in share[t[j]]) mix[f] = (mix[f] ?? 0) + share[t[j]][f] * b; });
        const fam = strongest(mix);
        const rest = [at(pos, 0), at(pos, 1), at(pos, 2)];
        // A faceless head: shade the face as a smooth ellipsoid.
        const ex = rest[0] / 0.082 ** 2, ey = (rest[1] - 1.515) / 0.125 ** 2, ez = (rest[2] - faceZ) / (front - faceZ) ** 2;
        const k2 = Math.min(1, Math.max(0, (rest[1] - 1.412) / 0.028)) * Math.min(1, Math.max(0, (rest[2] - faceZ) / 0.035)) * Math.min(1, Math.max(0, (0.072 - Math.abs(rest[0])) / 0.022));
        if (k2 > 0) { const el = Math.hypot(ex, ey, ez) || 1, nl0 = Math.hypot(...nr) || 1; nr = [ex, ey, ez].map((e, i) => (nr[i] / nl0) * (1 - k2) + (e / el) * k2); }
        const [r, d] = classify(rest, [at(N, 0), at(N, 1), at(N, 2)], fam);
        id[k] = r; detail[k] = d; shorts[k] = isShorts(rest, fam) ? 1 : 0; tall[k] = rest[1];
        normal[k * 3] = nr[0] * flip; normal[k * 3 + 1] = nr[1]; normal[k * 3 + 2] = nr[2] * flip;
      }
    }
  }
  // Distance (in pixels) to the nearest muscle or garment boundary, for contour shading.
  const key = (k) => (cover[k] ? id[k] * 64 + detail[k] + (shorts[k] ? 4096 : 0) : -1);
  const dist = new Float32Array(w * h).fill(99);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const k = y * w + x;
    if (cover[k] && (key(k) !== key(k + 1) || key(k) !== key(k + w) || key(k) !== key(k - 1) || key(k) !== key(k - w))) dist[k] = 0;
  }
  const pass = (ks, offs) => { for (const k of ks) for (const [o, c] of offs) if (dist[k + o] + c < dist[k]) dist[k] = dist[k + o] + c; };
  const inner = []; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) inner.push(y * w + x);
  pass(inner, [[-1, 1], [-w, 1], [-w - 1, 1.4], [-w + 1, 1.4]]);
  pass([...inner].reverse(), [[1, 1], [w, 1], [w + 1, 1.4], [w - 1, 1.4]]);

  const big = new Float32Array(w * h * 4);
  const L = [-0.42, 0.55, 0.72];
  for (let k = 0; k < w * h; k++) {
    if (!cover[k]) continue;
    const nl = Math.hypot(normal[k * 3], normal[k * 3 + 1], normal[k * 3 + 2]) || 1;
    const nx = normal[k * 3] / nl, ny = normal[k * 3 + 1] / nl, nz = normal[k * 3 + 2] / nl;
    const lit = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
    const rim = Math.pow(1 - Math.min(1, Math.abs(nz)), 2.2);
    const inside = Math.pow(Math.max(0, nz), 3) * 0.12;
    const groove = id[k] || shorts[k] ? Math.max(0, 1 - dist[k] / (7 * SS)) : 0;
    const line = (id[k] || shorts[k]) && dist[k] < 0.7 * SS ? 1 : 0;
    const base = shorts[k] ? [14, 19, 30] : [38, 46, 64];
    const gain = shorts[k] ? [34, 42, 60] : [104, 112, 132];
    const shade = 1 - groove * 0.22;
    const c = [0, 1, 2].map((i) => (base[i] + gain[i] * Math.pow(lit, 1.25)) * shade + [30, 80, 130][i] * inside + [70, 215, 255][i] * rim * 0.75 + [90, 190, 255][i] * line * 0.2);
    // Feet fade slightly into the floor.
    const alpha = 0.94 * Math.min(1, 0.75 + tall[k] * 3);
    big.set([Math.min(255, c[0]), Math.min(255, c[1]), Math.min(255, c[2]), alpha * 255], k * 4);
  }
  const rgba = Buffer.alloc(W * H * 4), ids = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) {
      const k = ((y * SS + j) * w + x * SS + i) * 4, al = big[k + 3];
      r += big[k] * al; g += big[k + 1] * al; b += big[k + 2] * al; a += al;
    }
    const o = (y * W + x) * 4;
    if (a) rgba.set([r / a, g / a, b / a, a / (SS * SS)].map(Math.round), o);
    const k = y * SS * w + x * SS;
    ids.set([cover[k] ? id[k] : 0, 0, 0, 255], o);
  }
  return { rgba, ids };
}

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function png(rgba) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13); head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head.set([8, 6, 0, 0, 0], 8);
  const raw = Buffer.alloc((W * 4 + 1) * H);
  // Try the PNG row filters and keep whichever compresses best.
  const paeth = (a, b, c) => { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
  const predict = [() => 0, (a) => a, (a, b) => b, (a, b) => (a + b) >> 1, paeth];
  const row = Buffer.alloc(W * 4);
  for (let y = 0; y < H; y++) {
    let best = Infinity;
    predict.forEach((guess, type) => {
      let cost = 0;
      for (let i = 0; i < W * 4; i++) {
        const at = y * W * 4 + i;
        row[i] = rgba[at] - guess(i >= 4 ? rgba[at - 4] : 0, y ? rgba[at - W * 4] : 0, y && i >= 4 ? rgba[at - W * 4 - 4] : 0);
        cost += row[i] < 128 ? row[i] : 256 - row[i];
      }
      if (cost < best) { best = cost; raw[y * (W * 4 + 1)] = type; row.copy(raw, y * (W * 4 + 1) + 1); }
    });
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
for (const view of ['front', 'back']) {
  const { rgba, ids } = render(view);
  writeFileSync(new URL(`${view}.png`, OUT), png(rgba));
  writeFileSync(new URL(`${view}-ids.png`, OUT), png(ids));
}
console.log(`vertices ${n}, triangles ${tris.length}, height ${height.toFixed(3)} m, bones ${bones.length}`);
for (const nm of ['upperarm_l', 'lowerarm_l', 'hand_l', 'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'pelvis', 'spine_03', 'neck_01', 'head']) console.log(nm, round(bone(nm).h).join(' '));
