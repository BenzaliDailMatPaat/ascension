/** All "days" in the app are Asia/Manila calendar dates written as YYYY-MM-DD. */
const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit',
});
const timeFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', hour12: false,
});

export const today = (now: Date = new Date()) => fmt.format(now);
export const manilaTime = (now: Date = new Date()) => timeFmt.format(now);

// Date-string arithmetic is done in UTC so the device timezone never leaks in.
const toUtc = (d: string) => new Date(d + 'T00:00:00Z');
export const addDays = (d: string, n: number) => {
  const x = toUtc(d);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
export const diffDays = (a: string, b: string) => Math.round((toUtc(b).getTime() - toUtc(a).getTime()) / 864e5);
/** 0 = Sunday ... 6 = Saturday */
export const weekday = (d: string) => toUtc(d).getUTCDay();
/** Monday of the week containing d. */
export const weekStart = (d: string) => addDays(d, -((weekday(d) + 6) % 7));
export const monthKey = (d: string) => d.slice(0, 7);
export const range = (from: string, to: string) => {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
};
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const pretty = (d: string, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) =>
  toUtc(d).toLocaleDateString('en-US', { timeZone: 'UTC', ...opts });

/** Minutes slept, handling a bedtime before midnight and wake time after it. */
export const sleepMinutes = (bed: string, wake: string) => {
  const m = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return (m(wake) - m(bed) + 1440) % 1440;
};
export const duration = (min: number) => `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m`;
export const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
