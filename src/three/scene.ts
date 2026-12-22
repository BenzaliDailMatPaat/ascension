/** Builds and animates the anatomical mannequin. Loaded lazily so three.js never slows first paint. */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EX } from '../data/exercises';
import { createBody, loadBody, type Grip } from './body';
import { ANIMS, poseAt, type Pose, type V } from './pose';

export type ViewName = 'front' | 'side' | 'rear' | 'quarter';

export function createViewer(host: HTMLElement, low: boolean) {
  const renderer = new THREE.WebGLRenderer({ antialias: !low, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(low ? 1 : Math.min(devicePixelRatio, 1.75));
  renderer.domElement.style.touchAction = 'none';
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 40);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.minDistance = 1.8;
  controls.maxDistance = 7;
  controls.maxPolarAngle = Math.PI * 0.53;

  // Dark studio: soft fill, one shadow-casting key and two rim lights.
  scene.add(new THREE.HemisphereLight(0xc8d8ff, 0x0a0c14, 1.25));
  const key = new THREE.DirectionalLight(0xffffff, 1.8); key.position.set(1.5, 4.5, 2.5); scene.add(key);
  const rim = new THREE.DirectionalLight(0x59dfff, 1.7); rim.position.set(-3, 2, -3); scene.add(rim);
  const rim2 = new THREE.DirectionalLight(0x9271ff, 1.1); rim2.position.set(3, 1.5, -2.5); scene.add(rim2);
  if (!low) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2 });
    key.shadow.radius = 4;
  }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShadowMaterial({ opacity: 0.4 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  // Faint pool of light so the figure stands on something without a grid.
  const pool = document.createElement('canvas'); pool.width = pool.height = 128;
  const ctx = pool.getContext('2d')!;
  const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  glow.addColorStop(0, 'rgba(110,150,230,0.22)'); glow.addColorStop(1, 'rgba(110,150,230,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, 128, 128);
  const poolTexture = new THREE.CanvasTexture(pool);
  const spot = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: poolTexture, transparent: true, depthWrite: false }));
  spot.rotation.x = -Math.PI / 2; spot.position.y = 0.001; scene.add(spot);

  const metal = new THREE.MeshStandardMaterial({ color: 0x6b768c, roughness: 0.35, metalness: 0.85 });
  const pad = new THREE.MeshStandardMaterial({ color: 0x1b2333, roughness: 0.85 });
  const matting = new THREE.MeshStandardMaterial({ color: 0x141b29, roughness: 0.95 });
  let body: ReturnType<typeof createBody> | null = null, disposed = false;
  const v = (a: V) => new THREE.Vector3(...a);
  let grip: Grip = 'auto';
  const apply = (p: Pose) => body?.apply(p, grip);

  const props = new THREE.Group(); scene.add(props);
  function add(geometry: THREE.BufferGeometry, material: THREE.Material, at: V) {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(...at); m.castShadow = true; m.receiveShadow = true;
    props.add(m);
    return m;
  }
  const block = (size: V, at: V, material: THREE.Material = pad) =>
    add(new RoundedBoxGeometry(...size, 3, Math.min(0.025, Math.min(...size) / 2.2)), material, at);
  const post = (x: number, z: number, height: number, r = 0.02) => add(new THREE.CylinderGeometry(r, r, height, 12), metal, [x, height / 2, z]);
  const rail = (length: number, axis: 'x' | 'z', at: V, r = 0.019) => {
    const m = add(new THREE.CylinderGeometry(r, r, length, 16), metal, at);
    if (axis === 'x') m.rotation.z = Math.PI / 2; else m.rotation.x = Math.PI / 2;
  };
  /** A padded bench or step: cushion on top of a steel frame. */
  function bench([w, h, d]: V, [x, , z]: V) {
    block([w, 0.09, d], [x, h - 0.045, z]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) post(x + sx * (w / 2 - 0.05), z + sz * (d / 2 - 0.05), h - 0.08);
    rail(d - 0.1, 'z', [x - w / 2 + 0.05, 0.08, z], 0.014); rail(d - 0.1, 'z', [x + w / 2 - 0.05, 0.08, z], 0.014);
  }
  function buildProps(id: string) {
    props.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    props.clear();
    const list = ANIMS[id]?.props ?? [];
    for (const p of list) {
      if (p.type === 'bar') {
        // The bar rests in the palms, just above the wrists.
        rail(1.3, 'x', [0, p.y + 0.07, p.z + 0.02], 0.017);
        for (const x of [-0.66, 0.66]) { post(x, p.z + 0.02, p.y + 0.09, 0.028); block([0.08, 0.03, 0.55], [x, 0.015, p.z + 0.02], metal); }
      } else if (p.type === 'parallettes') {
        for (const x of [p.x, -p.x]) {
          rail(0.44, 'z', [x, p.y - 0.045, p.z]);
          for (const z of [-0.18, 0.18]) { post(x, p.z + z, p.y - 0.045, 0.016); block([0.14, 0.025, 0.04], [x, 0.012, p.z + z], metal); }
        }
      } else if (p.size[1] >= 1.5) block(p.size, p.at, matting);
      else if (p.size[0] < 0.1) post(p.at[0], p.at[2], p.at[1] + p.size[1] / 2);
      else if (p.size[1] < 0.1) { rail(p.size[0], 'x', p.at); for (const x of [-1, 1]) post(x * p.size[0] / 2, p.at[2], p.at[1]); }
      else bench(p.size, p.at);
    }
    // A mat under anything done lying, kneeling or with the hands on the floor.
    const low = new THREE.Box3();
    let down = false;
    for (let i = 0; i < 8; i++) {
      const p = poseAt(id, i / 8);
      for (const j of [p.head, p.pelvis, p.lWrist, p.rWrist, p.lKnee, p.rKnee]) if (j[1] < 0.16) { down = true; low.expandByPoint(v(j)); }
      for (const j of [p.lAnkle, p.rAnkle]) if (j[1] < 0.16) low.expandByPoint(v(j));
    }
    const size = low.getSize(new THREE.Vector3()), mid = low.getCenter(new THREE.Vector3());
    if (down && Math.max(size.x, size.z) > 0.6 && !list.some((p) => p.type !== 'box')) block([Math.max(0.75, size.x + 0.3), 0.014, size.z + 0.4], [mid.x, -0.006, mid.z], matting);
  }

  let muscles = true;
  const paint = () => { const e = EX[id]; body?.highlight(muscles ? e?.primary ?? [] : [], muscles ? e?.secondary ?? [] : []); };
  let id = 'squat', t = 0, speed = 1, playing = true, visible = true, raf = 0, last = performance.now();
  const center = new THREE.Vector3();
  let dist = 4;

  function frameExercise() {
    const bounds = new THREE.Box3();
    for (let i = 0; i < 8; i++) {
      const p = poseAt(id, i / 8);
      for (const j of [p.head, p.pelvis, p.lWrist, p.rWrist, p.lToe, p.rToe, p.lKnee, p.rKnee]) bounds.expandByPoint(v(j));
    }
    bounds.getCenter(center);
    const size = bounds.getSize(new THREE.Vector3());
    const radius = Math.max(size.y * 0.62, Math.max(size.x, size.z) * 0.6 / Math.min(1.4, camera.aspect)) + 0.12;
    dist = Math.min(6.5, Math.max(2, radius / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))));
  }
  function setView(name: ViewName) {
    const az = { front: 0, side: Math.PI / 2, rear: Math.PI, quarter: Math.PI / 4 }[name];
    controls.target.copy(center);
    camera.position.set(center.x + Math.sin(az) * dist, center.y + dist * 0.16, center.z + Math.cos(az) * dist);
    controls.update();
  }
  function setExercise(next: string) {
    id = next; t = 0;
    const kinds = ANIMS[id]?.props?.map((p) => p.type) ?? [];
    grip = kinds.includes('bar') ? 'bar' : kinds.includes('parallettes') ? 'parallettes' : id === 'incline-pushup' ? 'surface' : id === 'wall-pushup' ? 'wall' : 'auto';
    paint();
    buildProps(id);
    apply(poseAt(id, 0));
    frameExercise();
    setView(ANIMS[id]?.view ?? 'quarter');
  }

  function loop(now: number) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!visible || document.hidden) return;
    if (playing) { t = (t + (dt * speed) / (ANIMS[id]?.period ?? 3)) % 1; apply(poseAt(id, t)); }
    controls.update();
    renderer.render(scene, camera);
  }

  let sized = false;
  const resize = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    if (!sized) { sized = true; frameExercise(); setView(ANIMS[id]?.view ?? 'quarter'); }
  });
  resize.observe(host);
  const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
  seen.observe(host);
  raf = requestAnimationFrame(loop);

  loadBody().then((data) => {
    if (disposed) return;
    body = createBody(data);
    body.root.traverse((o) => { o.castShadow = true; });
    scene.add(body.root);
    paint(); apply(poseAt(id, t));
  }).catch(() => host.dispatchEvent(new Event('bodyerror')));

  return {
    setExercise, setView,
    setMuscles: (on: boolean) => { muscles = on; paint(); },
    seek: (v: number) => { t = v; apply(poseAt(id, t)); },
    setPlaying: (p: boolean) => { playing = p; },
    setSpeed: (s: number) => { speed = s; },
    replay: () => { t = 0; apply(poseAt(id, 0)); },
    dispose() {
      cancelAnimationFrame(raf); resize.disconnect(); seen.disconnect(); controls.dispose();
      disposed = true; body?.dispose(); scene.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
      metal.dispose(); pad.dispose(); matting.dispose(); poolTexture.dispose();
      renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
    },
  };
}
export type Viewer = ReturnType<typeof createViewer>;
