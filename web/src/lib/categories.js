// categories.js — the one list of place categories, their emoji, and their map colour.

export const CATEGORIES = [
  { key: 'food',          emoji: '🍜',      label: 'Food',      color: '#e85d04' },
  { key: 'history',       emoji: '🏯',      label: 'History',   color: '#6a4c93' },
  { key: 'museum',        emoji: '🏛️',      label: 'Museum',    color: '#1982c4' },
  { key: 'modern',        emoji: '🏙️',      label: 'Modern',    color: '#0496ff' },
  { key: 'nightlife',     emoji: '🌃',      label: 'Nightlife', color: '#8338ec' },
  { key: 'menswear',      emoji: '👔',      label: 'Menswear',  color: '#fb5607' },
  { key: 'womenswear',    emoji: '👗',      label: 'Womenswear', color: '#f72585' },
  { key: 'clothing',      emoji: '👕',      label: 'Clothing',  color: '#9c6644' },
  { key: 'vinyl',         emoji: '💿',      label: 'Vinyl',     color: '#2b2d42' },
  { key: 'artists',       emoji: '🎨',      label: 'Artists',   color: '#b5179e' },
  { key: 'shopping',      emoji: '🛍️',      label: 'Shopping',  color: '#b07d2b' },
  { key: 'tea',           emoji: '🍵',      label: 'Tea',       color: '#6b8e23' },
  { key: 'electronics',   emoji: '🔌',      label: 'Tech',      color: '#d6336c' },
  { key: 'nature',        emoji: '🌿',      label: 'Nature',    color: '#3a9b5c' },
  { key: 'family',        emoji: '👨‍👩‍👧', label: 'Family',    color: '#ff595e' },
  { key: 'accommodation', emoji: '🏨',      label: 'Stay',      color: '#0d9488' },
];

const BY_KEY = Object.fromEntries(CATEGORIES.map(c => [c.key, c]));
const FALLBACK = { key: 'other', emoji: '📍', label: 'Other', color: '#7a7a7a' };

export function categoryMeta(key) {
  return BY_KEY[key] ?? FALLBACK;
}

// Rows that hold a `place`, split into one section per category, in the order of the list above.
export function byCategory(rows) {
  return [...CATEGORIES, FALLBACK]
    .map(category => ({ category, rows: rows.filter(r => categoryMeta(r.place.category) === category) }))
    .filter(section => section.rows.length);
}
