import { dayNumber, dayStart } from '@starfall/shared';

export function relativeTime(ts: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr ago`;
  const d = Math.round(h / 24);
  if (d === 1) return 'yesterday';
  if (d < 7) return `${d} days ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const clock = (ts: number) => new Date(ts).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function dayTitle(day: number, today = dayNumber(Date.now())): string {
  if (day === today) return 'Today';
  if (day === today - 1) return 'Yesterday';
  return new Date(dayStart(day)).toLocaleDateString(undefined, { weekday: 'long' });
}

export const dayDate = (day: number) =>
  new Date(dayStart(day)).toLocaleDateString(undefined, { month: 'long', day: 'numeric' });

export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
