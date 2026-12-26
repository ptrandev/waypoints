// useMapResize.js — keeps Leaflet's internal size in sync when the place
// details or the window change the map's width.

import { useEffect } from 'react';

export function useMapResize(map, containerRef) {
  useEffect(() => {
    const el = containerRef.current;
    if (!map || !el || typeof ResizeObserver === 'undefined') return undefined;

    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => map.invalidateSize());
    });
    observer.observe(el);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [map, containerRef]);
}
