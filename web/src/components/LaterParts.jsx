// LaterParts.jsx — the two parts that hold a large library: the map (Leaflet) and the research note
// (a Markdown parser). The first screen on a phone needs neither, so they load after it.

import { lazy, Suspense } from 'react';
import { Box } from '@mui/material';

export class PartError extends Error {}

const part = load => () => load().catch(cause => { throw new PartError('A part of the app did not load.', { cause }); });
const loadMap = part(() => import('./MapPane.jsx'));
const loadResearch = part(() => import('./ResearchDialog.jsx'));
const LazyMap = lazy(loadMap);
const LazyResearch = lazy(loadResearch);

// An update can remove these files from the server while the page is open. A page that already
// holds them does not notice.
export const loadLaterParts = () => Promise.allSettled([loadMap(), loadResearch()]);

export function MapPane(props) {
  return <Suspense fallback={<Box sx={{ width: '100%', height: '100%' }} />}><LazyMap {...props} /></Suspense>;
}

export function ResearchDialog(props) {
  return <Suspense fallback={null}><LazyResearch {...props} /></Suspense>;
}
