// format.js — date helpers. Dates in the data are plain "YYYY-MM-DD" strings.
// Parsing them with an explicit midnight keeps them out of the previous day in
// timezones behind UTC.

function asDate(date) {
  return new Date(`${date}T00:00:00`);
}

export function shortDate(date) {
  return asDate(date).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
}

export function weekday(date) {
  return asDate(date).toLocaleDateString('en-CA', { weekday: 'short' });
}

export function dayOfMonth(date) {
  return asDate(date).toLocaleDateString('en-CA', { day: 'numeric' });
}

export function longDate(date) {
  return asDate(date).toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' });
}

// "1 stop", not "1 stops". The count appears in menus, tooltips and the status
// bar, so it lives here rather than being retyped at each call site.
export function stopCount(n) {
  return `${n} ${n === 1 ? 'stop' : 'stops'}`;
}
