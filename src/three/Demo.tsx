import { Focus, Layers, Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { EX } from '../data/exercises';
import { useApp } from '../ui/context';
import { ANIMS, poseAt, type V } from './pose';
import type { Viewer, ViewName } from './scene';

const hasWebGL = (() => {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
})();

/** Flat 2D version of the same skeleton for devices without WebGL. */
function Flat({ id, view, playing, speed, nonce }: { id: string; view: ViewName; playing: boolean; speed: number; nonce: number }) {
  const [t, setT] = useState(0);
  useEffect(() => setT(0), [id, nonce]);
  useEffect(() => {
    if (!playing) return;
    const h = setInterval(() => setT((x) => (x + (0.05 * speed) / (ANIMS[id]?.period ?? 3)) % 1), 50);
    return () => clearInterval(h);
  }, [id, playing, speed]);
  const az = { front: 0, side: Math.PI / 2, rear: Math.PI, quarter: Math.PI / 4 }[view];
  const p = poseAt(id, t);
  const pr = (a: V) => `${(a[0] * Math.cos(az) - a[2] * Math.sin(az)) * 100},${-a[1] * 100}`;
  const e = EX[id];
  const tone = (...m: string[]) => (e.primary.some((x) => m.includes(x)) ? '#59dfff' : e.secondary.some((x) => m.includes(x)) ? '#9271ff' : '#475063');
  const line = (a: V, b: V, w: number, c: string) => <line x1={pr(a).split(',')[0]} y1={pr(a).split(',')[1]} x2={pr(b).split(',')[0]} y2={pr(b).split(',')[1]} stroke={c} strokeWidth={w} strokeLinecap="round" />;
  return (
    <svg viewBox="-130 -225 260 240" role="img" aria-label={`${e.name} demonstration`} style={{ width: '100%', height: '100%' }}>
      <line x1="-120" y1="2" x2="120" y2="2" stroke="#1d3a66" />
      {(['r', 'l'] as const).map((s) => (
        <g key={s}>
          {line(p[`${s}Hip`], p[`${s}Knee`], 14, tone('quads', 'hamstrings'))}
          {line(p[`${s}Knee`], p[`${s}Ankle`], 10, tone('calves'))}
          {line(p[`${s}Ankle`], p[`${s}Toe`], 7, '#475063')}
        </g>
      ))}
      {line(p.pelvis, p.chest, 22, tone('abs', 'obliques', 'lowerBack'))}
      {line(p.chest, p.neck, 28, tone('chest', 'lats', 'upperBack', 'traps'))}
      {line(p.neck, p.head, 8, '#475063')}
      <circle cx={pr(p.head).split(',')[0]} cy={pr(p.head).split(',')[1]} r="10" fill="#475063" />
      {(['r', 'l'] as const).map((s) => (
        <g key={s}>
          {line(p[`${s}Shoulder`], p[`${s}Elbow`], 10, tone('biceps', 'triceps', 'shoulders', 'rearDelts'))}
          {line(p[`${s}Elbow`], p[`${s}Wrist`], 7, tone('forearms'))}
        </g>
      ))}
    </svg>
  );
}

export function Demo({ id, compact = false }: { id: string; compact?: boolean }) {
  const { settings } = useApp();
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<Viewer | null>(null);
  const flat = !hasWebGL || settings.quality === 'off';
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(!settings.reducedMotion);
  const [speed, setSpeed] = useState(1);
  const [view, setView] = useState<ViewName>(ANIMS[id]?.view ?? 'quarter');
  const [nonce, setNonce] = useState(0);
  const [muscles, setMuscles] = useState(true);
  const use2d = flat || failed;

  useEffect(() => {
    if (use2d) return;
    let dead = false;
    import('./scene').then(({ createViewer }) => {
      if (dead || !host.current) return;
      // On "auto", weaker devices get the cheaper renderer.
      const low = settings.quality === 'low' || (settings.quality === 'auto' && (navigator.hardwareConcurrency ?? 8) <= 4);
      viewer.current = createViewer(host.current, low);
      setReady(true);
    }).catch(() => setFailed(true));
    return () => { dead = true; viewer.current?.dispose(); viewer.current = null; setReady(false); };
  }, [use2d, settings.quality]);

  useEffect(() => { setView(ANIMS[id]?.view ?? 'quarter'); viewer.current?.setExercise(id); }, [id, ready]);
  useEffect(() => { viewer.current?.setPlaying(playing); }, [playing, ready]);
  useEffect(() => { viewer.current?.setSpeed(speed); }, [speed, ready]);
  useEffect(() => { viewer.current?.setMuscles(muscles); }, [muscles, ready, id]);

  return (
    <figure className={`demo ${compact ? 'demo-compact' : ''}`}>
      <div className="demo-stage" ref={host} aria-label={`${EX[id]?.name} 3D demonstration. Drag to rotate.`}>
        {use2d && <Flat id={id} view={view} playing={playing} speed={speed} nonce={nonce} />}
        {!use2d && !ready && <div className="demo-loading">Materialising…</div>}
      </div>
      <figcaption className="demo-controls">
        <div className="seg">
          {(['front', 'side', 'rear'] as ViewName[]).map((v) => (
            <button key={v} className={view === v ? 'on' : ''} onClick={() => { setView(v); viewer.current?.setView(v); }}>{v}</button>
          ))}
        </div>
        <button className="icon-btn" aria-label={playing ? 'Pause' : 'Play'} onClick={() => setPlaying(!playing)}>{playing ? <Pause size={18} /> : <Play size={18} />}</button>
        <button className="icon-btn" aria-label="Replay" onClick={() => { setNonce((n) => n + 1); viewer.current?.replay(); setPlaying(true); }}><RotateCcw size={18} /></button>
        <button className="icon-btn" aria-label={`Speed ${speed}×`} onClick={() => setSpeed(speed === 1 ? 1.5 : speed === 1.5 ? 0.5 : 1)}>{speed}×</button>
        <button className={`icon-btn ${muscles ? 'lit' : ''}`} aria-label="Muscle highlighting" aria-pressed={muscles} onClick={() => setMuscles(!muscles)}><Layers size={18} /></button>
        <button className="icon-btn" aria-label="Reset view" onClick={() => { const v = ANIMS[id]?.view ?? 'quarter'; setView(v); viewer.current?.setView(v); }}><Focus size={18} /></button>
      </figcaption>
      <div className="legend"><span><i style={{ background: '#59dfff' }} />Primary</span><span><i style={{ background: '#9271ff' }} />Secondary</span><em title="Not reviewed by a professional">Illustrative</em></div>
    </figure>
  );
}
