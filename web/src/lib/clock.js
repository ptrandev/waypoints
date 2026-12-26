// clock.js — what time it is on the trip, and which stop comes next.
//
// The phone can still be on home time, so the trip's own time zone decides.

export function tripNow(timeZone, now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(now).map(p => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

// `?at=2026-10-10T15:05` rehearses a moment of the trip.
export function parseAt(text) {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(text ?? '');
  return match ? { date: match[1], time: match[2] } : null;
}

// Where the trip stands: 'before', 'during' or 'after', and the day to open on.
export function tripPhase(days, now) {
  const dates = days.map(d => d.date);
  if (!dates.length) return { phase: 'before', date: null };
  if (now.date < dates[0]) return { phase: 'before', date: dates[0] };
  if (now.date > dates.at(-1)) return { phase: 'after', date: dates.at(-1) };
  return { phase: 'during', date: dates.includes(now.date) ? now.date : dates.find(d => d > now.date) };
}

// The index of the stop to head for: the one after the last stop that started. A stop with no
// time counts as not started. After the last stop starts, it stays on the last stop.
export function nextStopIndex(day, now) {
  if (!day.stops.length) return -1;
  if (day.date !== now.date) return 0;
  const started = day.stops.findLastIndex(s => s.time && s.time <= now.time);
  return Math.min(started + 1, day.stops.length - 1);
}

// "in 25 min", "in 1 h 10 min", or null when the time has passed.
export function untilLabel(time, now) {
  const minutes = toMinutes(time) - toMinutes(now.time);
  if (minutes <= 0) return null;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `in ${[hours && `${hours} h`, rest && `${rest} min`].filter(Boolean).join(' ')}`;
}

function toMinutes(time) {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}
