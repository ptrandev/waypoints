// travel.js — the three ways to get between stops. The colors and dashes match the day cards
// in scripts/day-cards.py, so a line means the same thing in the app and on the card. The hue
// and the dash both change, which keeps the modes apart for a colorblind reader.

export const MODES = {
  walk: { label: 'Walk', emoji: '🚶', light: '#0072b2', dark: '#56b4e9', dash: null },
  taxi: { label: 'Taxi', emoji: '🚕', light: '#b84d00', dark: '#ff9a4d', dash: '10 7' },
  transit: { label: 'Transit', emoji: '🚇', light: '#7b2d9b', dark: '#cf8fe8', dash: '1 8' },
};
