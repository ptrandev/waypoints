// useAppTheme.js — resolves the chosen theme mode against the operating system
// setting, and keeps the browser tab colour in step with the result.

import { useEffect, useMemo } from 'react';
import { useMediaQuery } from '@mui/material';
import { buildTheme } from '../theme.js';

// The browser tab colour should track the theme, not stay dark forever.
function useThemeColorMeta(theme) {
  useEffect(() => {
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    meta.content = theme.palette.background.default;
  }, [theme]);
}

export function useAppTheme(themeMode) {
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)');
  const resolvedMode = themeMode === 'system' ? (prefersDark ? 'dark' : 'light') : themeMode;
  const theme = useMemo(() => buildTheme(resolvedMode), [resolvedMode]);

  useThemeColorMeta(theme);

  return theme;
}
