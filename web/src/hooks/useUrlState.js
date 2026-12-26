// useUrlState.js — the position in the app, kept in the address bar. Back and forward work,
// and copying the address copies the view.

import { useCallback, useEffect, useState } from 'react';
import { readUrl, urlFor } from '../lib/url.js';

export function useUrlState() {
  const [url, setUrl] = useState(() => readUrl());

  useEffect(() => {
    const sync = () => setUrl(readUrl());
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  // `changes` merges into the current position. A null clears a key.
  const navigate = useCallback((changes, { replace = false } = {}) => {
    const next = { ...readUrl(), ...changes };
    window.history[replace ? 'replaceState' : 'pushState'](null, '', urlFor(next));
    setUrl(next);
  }, []);

  return [url, navigate];
}
