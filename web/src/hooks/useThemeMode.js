// useThemeMode.js — light, dark, or the system setting. A choice about this screen, not the
// trip, so it is the one thing that stays in the browser.

import { useCallback, useState } from 'react';

const KEY = 'tripPlanner:themeMode';
export const THEME_MODES = ['light', 'dark', 'system'];

export function useThemeMode() {
  const [mode, setMode] = useState(() => {
    const stored = localStorage.getItem(KEY);
    return THEME_MODES.includes(stored) ? stored : 'system';
  });
  const choose = useCallback(next => {
    localStorage.setItem(KEY, next);
    setMode(next);
  }, []);
  return [mode, choose];
}
