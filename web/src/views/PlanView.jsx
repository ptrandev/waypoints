// PlanView.jsx — one day, as a timed route beside its map. The day changes when the
// agent edits schedule.json, so this view only reads.

import { useMemo, useState } from 'react';
import { Alert, Box, Fab, Typography, useMediaQuery, useTheme } from '@mui/material';
import ListIcon from '@mui/icons-material/FormatListNumbered';
import MapIcon from '@mui/icons-material/MapOutlined';
import DayStrip from '../components/DayStrip.jsx';
import Disclosure from '../components/Disclosure.jsx';
import { MapPane } from '../components/LaterParts.jsx';
import NearbyList from '../components/NearbyList.jsx';
import Timeline from '../components/Timeline.jsx';
import { longDate } from '../lib/format.js';
import { tripNow, tripPhase } from '../lib/clock.js';
import { dayNearby } from '../lib/tripModel.js';
import { useTrip } from '../store/TripContext.jsx';

function anchorLine(day) {
  const names = [...new Set(day.stops.filter(s => s.source.anchor).map(s => s.source.name))];
  if (!names.length) return null;
  return `${names.length === 1 ? 'Anchor' : 'Anchors'}: ${names.join(', ')}`;
}

function DayHeading({ day }) {
  const anchors = anchorLine(day);
  const untimed = day.stops.length > 0 && !day.stops.some(s => s.time);
  return (
    <Box sx={{ mb: 1.5 }}>
      <Typography variant="h1">{longDate(day.date)}</Typography>
      <Typography color="text.secondary">{day.theme}</Typography>
      {anchors && <Typography variant="body2" sx={{ mt: 0.5 }}>★ {anchors}</Typography>}
      {day.note && <Alert severity="info" sx={{ mt: 1.5 }}>{day.note}</Alert>}
      {untimed && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          No stop times are recorded for this day.
        </Typography>
      )}
    </Box>
  );
}

function DayPanel({ day, rows, showNearby, selectedId, onToggle, onOpen }) {
  return (
    <Box sx={{ overflow: 'auto', px: 3, pt: 1.5, pb: { xs: 10, md: 2 } }}>
      <DayHeading day={day} />
      {day.stops.length
        ? <Timeline day={day} current={day.stops.findIndex(s => s.ref === selectedId)} follow onOpen={stop => onOpen(stop.ref)} />
        : <Typography>An open day. Nothing is planned.</Typography>}
      {rows.length > 0 && (
        <Box sx={{ mt: 1.5, pt: 0.5, borderTop: 1, borderColor: 'divider' }}>
          <Disclosure title="Good nearby" count={rows.length} open={showNearby} onToggle={onToggle}>
            <NearbyList rows={rows} onOpen={onOpen} />
          </Disclosure>
        </Box>
      )}
    </Box>
  );
}

// A small screen shows the list or the map, never half of each.
function PaneSwitch({ mapShown, onSwitch }) {
  return (
    <Fab
      variant="extended"
      size="medium"
      color="primary"
      onClick={() => onSwitch(!mapShown)}
      sx={{ position: 'absolute', zIndex: 1000, left: '50%', transform: 'translateX(-50%)', bottom: 'calc(16px + env(safe-area-inset-bottom))', gap: 1, boxShadow: 3 }}
    >
      {mapShown ? <><ListIcon />Show the list</> : <><MapIcon />Show the map</>}
    </Fab>
  );
}

function selectedDay(days, picked, today) {
  return days.find(d => d.date === picked)
    ?? days.find(d => today.phase === 'during' && d.date === today.date) ?? days[0];
}

export default function PlanView() {
  const { model, region, url, navigate, openPlace } = useTrip();
  // Opening the nearby list also puts its places on the map.
  const [showNearby, setShowNearby] = useState(false);
  const [mapShown, setMapShown] = useState(false);
  const small = useMediaQuery(useTheme().breakpoints.down('md'));
  const { trip, days } = model;
  const day = selectedDay(days, url.day, tripPhase(days, tripNow(trip.timezone)));
  const rows = useMemo(() => (day ? dayNearby(model, day) : []), [model, day]);
  const pins = useMemo(() => (showNearby ? rows.map(r => r.place) : []), [showNearby, rows]);

  if (!day) return <Typography sx={{ p: 3 }}>This trip has no days yet. Ask in the chat to plan the first one.</Typography>;

  return (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <DayStrip days={days} cities={trip.cities} selected={day.date} onPick={date => navigate({ day: date, place: null })} />
      <Box
        sx={{
          position: 'relative', flex: 1, minHeight: 0, display: 'grid', borderTop: 1, borderColor: 'divider',
          gridTemplateRows: 'minmax(0, 1fr)', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(380px, 460px) minmax(0, 1fr)' },
        }}
      >
        {!(small && mapShown) && (
          <DayPanel day={day} rows={rows} showNearby={showNearby} selectedId={url.place} onToggle={setShowNearby} onOpen={openPlace} />
        )}
        {(!small || mapShown) && (
          <MapPane
            key={trip.id}
            city={trip.cities.find(c => c.id === day.city)}
            tileKeys={region.tileLayers}
            stops={day.stops}
            legs={day.legs}
            candidates={pins}
            selectedId={url.place}
            onSelect={openPlace}
            fitKey={day.date}
          />
        )}
        {small && <PaneSwitch mapShown={mapShown} onSwitch={setMapShown} />}
      </Box>
    </Box>
  );
}
