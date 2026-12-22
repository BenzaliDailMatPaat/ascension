import { memo } from 'react';
import { ANIMS, poseAt, type V } from '../three/pose';

/** Static movement preview drawn from the same skeleton as the 3D demo, so no second canvas is needed. */
export const Thumb = memo(function Thumb({ id }: { id: string }) {
  const p = poseAt(id, 0.5);
  const az = { front: 0, side: Math.PI / 2, rear: Math.PI, quarter: Math.PI / 4 }[ANIMS[id]?.view ?? 'quarter'];
  const at = (a: V): [number, number] => [a[0] * Math.cos(az) - a[2] * Math.sin(az), -a[1]];
  const chains = [
    [p.lShoulder, p.lElbow, p.lWrist], [p.rShoulder, p.rElbow, p.rWrist], [p.lHip, p.lKnee, p.lAnkle, p.lToe], [p.rHip, p.rKnee, p.rAnkle, p.rToe],
    [p.pelvis, p.chest, p.neck, p.head], [p.lShoulder, p.neck, p.rShoulder], [p.lHip, p.pelvis, p.rHip],
  ].map((c) => c.map(at));
  const points = chains.flat();
  const xs = points.map((q) => q[0]), ys = points.map((q) => q[1]);
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) + 0.32;
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  const head = at(p.head);
  return (
    <svg className="thumb" viewBox={`${cx - size / 2} ${cy - size / 2} ${size} ${size}`} aria-hidden="true">
      {chains.map((c, i) => <polyline key={i} points={c.join(' ')} fill="none" stroke="#a9bcdf" strokeWidth={size * 0.06} strokeLinecap="round" strokeLinejoin="round" />)}
      <circle cx={head[0]} cy={head[1]} r={size * 0.075} fill="#a9bcdf" />
    </svg>
  );
});
