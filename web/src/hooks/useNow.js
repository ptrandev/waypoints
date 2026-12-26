// useNow.js — the time on the trip, refreshed every half minute.

import { useEffect, useState } from 'react';
import { parseAt, tripNow } from '../lib/clock.js';

const TICK_MS = 30 * 1000;

export function useNow(timeZone, at) {
  const [now, setNow] = useState(() => tripNow(timeZone));
  useEffect(() => {
    const tick = () => setNow(tripNow(timeZone));
    tick();
    const timer = setInterval(tick, TICK_MS);
    return () => clearInterval(timer);
  }, [timeZone]);
  return parseAt(at) ?? now;
}
