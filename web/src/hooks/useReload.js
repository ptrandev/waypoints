// useReload.js — when to read the trip files again: a file changed on the laptop, or the
// phone came back to the screen.

import { useEffect } from 'react';

const EVERY_MS = 5 * 60 * 1000;

export function useReload(load) {
  useEffect(() => {
    import.meta.hot?.on('trips:changed', load);
    return () => import.meta.hot?.off?.('trips:changed', load);
  }, [load]);

  useEffect(() => {
    const onReturn = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('online', load);
    const timer = setInterval(onReturn, EVERY_MS);
    return () => {
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('online', load);
      clearInterval(timer);
    };
  }, [load]);
}
