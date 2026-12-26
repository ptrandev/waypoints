// url.js — the address bar holds the whole view, so a link opens exactly one day or place.
//
//   ?trip=lisbon-2027&view=plan&day=2027-05-15&place=lis-jeronimos

const KEYS = ['trip', 'view', 'day', 'area', 'place', 'at'];
const VIEWS = ['plan', 'choose', 'go'];

export function readUrl(search = window.location.search) {
  const params = new URLSearchParams(search);
  const state = Object.fromEntries(KEYS.map(key => [key, params.get(key)]));
  return { ...state, view: VIEWS.includes(state.view) ? state.view : null };
}

export function urlFor(state) {
  const params = new URLSearchParams();
  for (const key of KEYS) if (state[key]) params.set(key, state[key]);
  return `?${params}`;
}
