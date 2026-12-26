// TripContext.jsx — the loaded trip, where the reader is in it, and the few actions there are.
//
// The address bar owns the position (view, day, area, place). The files in your data folder own the trip.
// This provider joins the two and holds nothing else.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { buildModel } from '../lib/tripModel.js';
import { fetchManifest, fetchTrip, fetchTripList, postDecision } from '../lib/tripData.js';
import { useReload } from '../hooks/useReload.js';
import { useUrlState } from '../hooks/useUrlState.js';

const TripContext = createContext(null);

export function useTrip() {
  const ctx = useContext(TripContext);
  if (!ctx) throw new Error('useTrip must be used inside <TripProvider>.');
  return ctx;
}

// The trip in the address bar, or the last one in the list: trips.json grows downward, so
// the last trip is the newest.
function pickTrip(ids, requested) {
  return ids.includes(requested) ? requested : ids.at(-1);
}

function useTripFiles(requested) {
  const [state, setState] = useState({ status: 'loading', error: null, tripId: null, files: null, model: null });
  const latest = useRef(0);
  const [tripList, setTripList] = useState([]);

  const load = useCallback(async () => {
    // Loads can overlap. Only the last one that started may change the screen.
    latest.current += 1;
    const run = latest.current;
    const isStale = () => run !== latest.current;
    try {
      const ids = await fetchManifest();
      const tripId = pickTrip(ids, requested);
      const files = await fetchTrip(tripId);
      if (isStale()) return;
      setState({ status: 'ready', error: null, requested, tripId, files, model: buildModel(files) });
      // The picker must not delay the first paint, and it can do without the list.
      fetchTripList(ids).then(setTripList, () => {});
    } catch (error) {
      if (isStale()) return;
      // A failed refresh keeps the trip that is already on screen.
      setState(old => (old.files && [old.requested, old.tripId].includes(requested)
        ? { ...old, error: error.message }
        : { status: 'error', error: error.message, tripId: null, files: null, model: null }));
    }
  }, [requested]);

  useEffect(() => { load(); }, [load]);
  useReload(load);

  return { ...state, tripList, reload: load };
}

function useDocumentTitle(trip) {
  useEffect(() => {
    if (trip) document.title = [trip.title, trip.emoji].filter(Boolean).join(' ');
  }, [trip]);
}

export function TripProvider({ children }) {
  const [url, navigate] = useUrlState();
  const { status, error, tripId, files, model, tripList, reload } = useTripFiles(url.trip);
  const [saveError, setSaveError] = useState(null);

  useDocumentTitle(files?.trip);

  const decide = useCallback(async (placeId, action) => {
    try {
      await postDecision(tripId, placeId, action);
      setSaveError(null);
    } catch (err) {
      setSaveError(err.message);
    }
    await reload();
  }, [tripId, reload]);

  const value = useMemo(() => ({
    status, error, tripId, tripList, url, navigate, decide, reload,
    model,
    archive: files?.archive ?? [],
    savedAt: files?.savedAt ?? null,
    region: files?.trip.region ?? {},
    saveError,
    clearSaveError: () => setSaveError(null),
    openPlace: id => navigate({ place: id }),
  }), [status, error, tripId, tripList, url, navigate, decide, reload, model, files, saveError]);

  return <TripContext.Provider value={value}>{children}</TripContext.Provider>;
}
