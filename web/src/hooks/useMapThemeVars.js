// useMapThemeVars.js — hands the theme's colors to map.css, because Leaflet renders its
// markers outside React.

import { useEffect } from 'react';
import { alpha } from '@mui/material/styles';

export function useMapThemeVars(containerRef, theme) {
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const { palette } = theme;
    const vars = {
      '--map-bg': palette.background.default,
      '--map-paper': palette.background.paper,
      '--map-text': palette.text.primary,
      '--map-muted': palette.text.secondary,
      '--map-line': palette.divider,
      '--map-accent': palette.primary.main,
      '--map-accent-text': palette.primary.contrastText,
      '--map-halo': alpha(palette.primary.main, 0.35),
      '--map-star': palette.warning.main,
      '--map-hover': alpha(palette.primary.main, 0.14),
      '--map-link': palette.secondary.main,
    };
    Object.entries(vars).forEach(([name, value]) => el.style.setProperty(name, value));
  }, [theme, containerRef]);
}
