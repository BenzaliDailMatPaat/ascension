import { useEffect, useRef, useState, type MouseEvent } from 'react';

const W = 600, H = 1200;
const load = (src: string) => new Promise<HTMLImageElement>((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = src; });
const pixels = (img: HTMLImageElement) => {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0);
  return g.getImageData(0, 0, W, H);
};
const cache: Record<string, Promise<[ImageData, ImageData]>> = {};
const view = (side: string) => (cache[side] ??= Promise.all([load(`body/${side}.png`), load(`body/${side}-ids.png`)]).then(([a, b]) => [pixels(a), pixels(b)] as [ImageData, ImageData]));

/** The pre-rendered anatomy illustration. `tint` recolours muscle regions: id -> [r, g, b, strength]. */
export function BodyMap({ side = 'front', tint = {}, onPick, label }: {
  side?: 'front' | 'back'; tint?: Record<number, [number, number, number, number]>; onPick?: (id: number) => void; label: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const ids = useRef<Uint8ClampedArray>(null);
  const [failed, setFailed] = useState(false);
  const key = JSON.stringify(tint);
  useEffect(() => {
    let live = true;
    view(side).then(([art, map]) => {
      const g = ref.current?.getContext('2d');
      if (!live || !g) return;
      ids.current = map.data;
      const out = new ImageData(new Uint8ClampedArray(art.data), W, H), d = out.data;
      for (let i = 0; i < d.length; i += 4) {
        const t = tint[map.data[i]];
        if (!t || !d[i + 3]) continue;
        // Keep the shading of the illustration under the colour.
        const shade = 0.35 + (d[i] * 0.3 + d[i + 1] * 0.55 + d[i + 2] * 0.15) / 190;
        for (let k = 0; k < 3; k++) d[i + k] += (t[k] * shade - d[i + k]) * t[3];
      }
      g.putImageData(out, 0, 0);
    }).catch(() => setFailed(true));
    return () => { live = false; };
  }, [side, key]);

  const pick = (e: MouseEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    // The canvas is letterboxed inside its box (object-fit: contain).
    const scale = Math.min(box.width / W, box.height / H);
    const x = Math.round((e.clientX - box.left - (box.width - W * scale) / 2) / scale), y = Math.round((e.clientY - box.top - (box.height - H * scale) / 2) / scale);
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    // Fingers are blunt: take the nearest muscle within a few pixels.
    for (let r = 0; r <= 18; r += 3) for (let a = 0; a < 8; a++) {
      const px = x + Math.round(Math.cos((a * Math.PI) / 4) * r), py = y + Math.round(Math.sin((a * Math.PI) / 4) * r);
      const id = ids.current?.[(py * W + px) * 4];
      if (id) return onPick?.(id);
    }
  };
  if (failed) return <p className="muted">The body illustration could not be loaded.</p>;
  return <canvas ref={ref} className={`bodymap ${onPick ? 'pickable' : ''}`} width={W} height={H} role="img" aria-label={label} onClick={onPick && pick} />;
}
