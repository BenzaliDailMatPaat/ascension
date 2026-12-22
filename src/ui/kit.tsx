import { X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, type ReactNode } from 'react';

/** The ASCENSION mark: a broken gate with a rising double chevron. */
export const Mark = ({ size = 28 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <path d="M24 6 10 14v30l16 12M40 6l14 8v30L38 56" fill="none" stroke="#3a4a6b" strokeWidth="3" />
    <path d="M18 34 32 18l14 16" fill="none" stroke="#e8efff" strokeWidth="5" />
    <path d="M20 46 32 33l12 13" fill="none" stroke="#35d6ff" strokeWidth="5" />
  </svg>
);
export const Wordmark = ({ size = 28 }: { size?: number }) => (
  <span className="wordmark" style={{ fontSize: size * 0.62 }}><Mark size={size} />ASCENSION</span>
);

export const go = (path: string) => { location.hash = path; };

export function Page({ title, kicker, action, children }: { title?: string; kicker?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <motion.main className="page" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}>
      {title && (
        <header className="page-head">
          <div><h1>{title}</h1>{kicker && <p className="kicker">{kicker}</p>}</div>
          {action}
        </header>
      )}
      {children}
    </motion.main>
  );
}
export const Panel = ({ title, aside, children, className = '' }: { title?: string; aside?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`panel ${className}`}>
    {title && <header className="panel-head"><h2>{title}</h2>{aside}</header>}
    {children}
  </section>
);
export const Bar = ({ value, max, tone = 'blue', label }: { value: number; max: number; tone?: 'blue' | 'cyan' | 'violet'; label?: string }) => (
  <div className={`bar ${tone}`} role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
    <motion.i initial={false} animate={{ width: `${max ? Math.min(100, (value / max) * 100) : 0}%` }} />
  </div>
);
export const Empty = ({ children }: { children: ReactNode }) => <p className="empty">{children}</p>;

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="scrim" onClick={onClose}>
      <motion.div className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}>
        <header className="panel-head"><h2>{title}</h2><button className="icon-btn" aria-label="Close" onClick={onClose}><X size={18} /></button></header>
        {children}
      </motion.div>
    </div>
  );
}

export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="field"><span>{label}</span>{children}</label>
);
/** Turns an input value into an optional positive number. */
export const num = (v: string) => (v.trim() === '' || !(Number(v) > 0) ? undefined : Number(v));

export const Tabs = <T extends string>({ tabs, value, onChange }: { tabs: readonly T[]; value: T; onChange: (t: T) => void }) => (
  <div className="seg tabs" role="tablist">
    {tabs.map((t) => <button key={t} role="tab" aria-selected={t === value} className={t === value ? 'on' : ''} onClick={() => onChange(t)}>{t}</button>)}
  </div>
);
export function Ring({ value, max, size = 52 }: { value: number; max: number; size?: number }) {
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg className="gauge" width={size} height={size} aria-hidden="true">
      <circle className="track" cx={size / 2} cy={size / 2} r={r} />
      <circle className="value-arc" cx={size / 2} cy={size / 2} r={r} strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, max ? value / max : 0))} opacity={value ? 1 : 0} />
    </svg>
  );
}
