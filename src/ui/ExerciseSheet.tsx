import { EX } from '../data/exercises';
import { Demo } from '../three/Demo';
import { Modal, go } from './kit';

/** Demonstration and instructions, without starting a workout. */
export function ExerciseSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const e = EX[id];
  return (
    <Modal title={e.name} onClose={onClose}>
      <Demo id={id} />
      <ol className="bullets">{e.steps.map((s) => <li key={s}>{s}</li>)}</ol>
      <p><b>Breathing.</b> {e.breathing}</p>
      <details>
        <summary>Common mistakes</summary>
        <ul className="bullets">{e.mistakes.map((s) => <li key={s}>{s}</li>)}</ul>
      </details>
      <button className="btn" onClick={() => { onClose(); go(`library/${id}`); }}>Full exercise guide</button>
    </Modal>
  );
}
