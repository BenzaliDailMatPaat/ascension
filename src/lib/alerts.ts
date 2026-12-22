/** Sound effects (synthesised, no files) and reminder delivery. */
let audio: AudioContext | null = null;
export function beep(kind: 'tick' | 'done' | 'level', enabled: boolean) {
  if (!enabled) return;
  try {
    audio ??= new AudioContext();
    const notes = { tick: [660], done: [520, 780], level: [392, 523, 659, 1046] }[kind];
    notes.forEach((f, i) => {
      const o = audio!.createOscillator(), g = audio!.createGain(), at = audio!.currentTime + i * 0.11;
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.12, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.22);
      o.connect(g).connect(audio!.destination); o.start(at); o.stop(at + 0.24);
    });
  } catch { /* audio unavailable */ }
}

export async function browserNotify(title: string, body: string) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification(title, { body, icon: 'icon-192.png' });
    else new Notification(title, { body });
  } catch { /* the in-app notice is still shown */ }
}
