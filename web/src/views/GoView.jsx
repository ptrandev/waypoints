// GoView.jsx — the phone on the street. What is next, how to get there, what to do if it is
// full, and what is good around the corner. It reads only: to change the plan, ask in the chat.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Box, Button, Paper, Stack, Typography } from '@mui/material';
import DirectionsIcon from '@mui/icons-material/Directions';
import DayStrip from '../components/DayStrip.jsx';
import Disclosure from '../components/Disclosure.jsx';
import NearbyList from '../components/NearbyList.jsx';
import PlaceFacts from '../components/PlaceFacts.jsx';
import Timeline from '../components/Timeline.jsx';
import { useNow } from '../hooks/useNow.js';
import { nextStopIndex, tripPhase, untilLabel } from '../lib/clock.js';
import { longDate } from '../lib/format.js';
import { directionsUrl } from '../lib/links.js';
import { mapPictureUrls } from '../lib/tripData.js';
import { MODES } from '../lib/travel.js';
import { cityOf, nearby } from '../lib/tripModel.js';
import { useTrip } from '../store/TripContext.jsx';

const FACTS_ON_THE_STREET = ['allergy', 'toOrder', 'booking', 'hours'];
const FACTS_AT_THE_HOTEL = ['hours'];
const NEARBY_FIRST = 3;
const out = { target: '_blank', rel: 'noopener noreferrer' };

function DirectionsButton({ stop, trip, region }) {
  const href = directionsUrl(region, stop.source, stop.arriveBy, cityOf(trip, stop.source));
  if (!href) return null;
  const mode = MODES[stop.arriveBy];
  return (
    <Button fullWidth size="large" variant="contained" startIcon={<DirectionsIcon />} href={href} {...out} sx={{ minHeight: 48, fontSize: '1rem' }}>
      {mode ? `Directions: ${mode.label.toLowerCase()}` : 'Directions'}
    </Button>
  );
}

function Fallbacks({ stop, trip, region }) {
  const [open, setOpen] = useState(false);
  if (!stop.substitutes.length) return null;
  return (
    <Disclosure title="If it falls through" count={stop.substitutes.length} open={open} onToggle={setOpen}>
      <Stack spacing={1}>
        {stop.substitutes.map(({ place, when }) => (
          <Stack key={place.id} direction="row" spacing={1.5} alignItems="center" justifyContent="space-between">
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontWeight: 600 }}>{place.name}</Typography>
              {when && <Typography variant="body2" color="text.secondary">{when}</Typography>}
            </Box>
            <Button
              variant="outlined"
              href={directionsUrl(region, place, 'walk', cityOf(trip, place))}
              aria-label={`Directions to ${place.name}`}
              sx={{ minHeight: 44, flexShrink: 0 }}
              {...out}
            >
              Go
            </Button>
          </Stack>
        ))}
      </Stack>
    </Disclosure>
  );
}

function Nearby({ rows, onOpen }) {
  const [all, setAll] = useState(false);
  const hidden = rows.length - NEARBY_FIRST;
  return (
    <Box component="section">
      <Typography variant="h2" gutterBottom>Good nearby</Typography>
      <NearbyList rows={all ? rows : rows.slice(0, NEARBY_FIRST)} onOpen={onOpen} empty="Nothing on file is close to this stop." />
      {hidden > 0 && !all && <Button onClick={() => setAll(true)} sx={{ px: 0, minHeight: 44 }}>Show {hidden} more</Button>}
    </Box>
  );
}

function StopHeading({ stop, label, legNote }) {
  const { source } = stop;
  return (
    <Box>
      <Typography variant="body2" sx={{ color: 'primary.main', fontWeight: 700 }}>{label}</Typography>
      <Typography variant="h1" component="h2">
        {source.name}
        {source.anchor && <Box component="span" aria-label="anchor" sx={{ color: 'warning.main' }}> ★</Box>}
      </Typography>
      {source.nameLocal && source.nameLocal !== source.name && <Typography sx={{ fontSize: '1.125rem' }}>{source.nameLocal}</Typography>}
      {(stop.what || source.why) && <Typography sx={{ mt: 0.5, fontSize: '1rem' }}>{stop.what || source.why}</Typography>}
      {legNote && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>Getting there: {legNote}</Typography>}
    </Box>
  );
}

function StopCard({ stop, label, trip, region, legNote, onOpen }) {
  const { source } = stop;
  return (
    <Paper variant="outlined" component="section" aria-label="Next stop" sx={{ p: 2, borderRadius: 3 }}>
      <Stack spacing={1.75}>
        <StopHeading stop={stop} label={label} legNote={legNote} />
        <DirectionsButton stop={stop} trip={trip} region={region} />
        <PlaceFacts place={source} trip={trip} only={stop.isHotel ? FACTS_AT_THE_HOTEL : FACTS_ON_THE_STREET} />
        <Fallbacks key={stop.ref} stop={stop} trip={trip} region={region} />
        {stop.isPlace && <Button onClick={() => onOpen(stop.ref)} sx={{ alignSelf: 'flex-start', px: 0 }}>All details</Button>}
      </Stack>
    </Paper>
  );
}

function stopLabel({ stop, picked, today, now }) {
  const at = stop.time ? ` at ${stop.time}` : '';
  if (picked || !today) return `Stop ${stop.number}${at}`;
  if (!stop.time) return 'Next, no time set';
  const until = untilLabel(stop.time, now);
  return until ? `Next${at}, ${until}` : `Now, since ${stop.time}`;
}

function legNoteTo(day, index) {
  return day.legs.find(leg => leg.stops.at(-1) === index)?.note ?? null;
}

function MapPicture({ tripId, day }) {
  const [misses, setMisses] = useState(0);
  const url = mapPictureUrls(tripId, day.date)[misses];
  if (!url) return null;
  return (
    <Box
      component="img"
      src={url}
      width={860}
      height={640}
      loading="lazy"
      decoding="async"
      alt={`Map of the route on ${longDate(day.date)}`}
      onError={() => setMisses(misses + 1)}
      sx={{ width: '100%', height: 'auto', display: 'block', borderRadius: 3, border: 1, borderColor: 'divider' }}
    />
  );
}

function PhaseNote({ phase }) {
  if (phase === 'before') return <Alert severity="info">The trip has not started. This is the first day.</Alert>;
  if (phase === 'after') return <Alert severity="info">The trip is over. This is the last day.</Alert>;
  return null;
}

function DayBody({ day, now }) {
  const { model, region, tripId, openPlace } = useTrip();
  const [picked, setPicked] = useState(null);
  // A changed plan moves the stops, so a stop that you tapped before no longer counts.
  const route = `${day.date} ${day.stops.map(s => s.ref).join(' ')}`;
  useEffect(() => setPicked(null), [route]);

  // The card sits above the list, so a tap must bring it back into view.
  const topRef = useRef(null);
  const pick = s => { setPicked(s.number - 1); topRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' }); };

  const today = day.date === now.date;
  const nextIndex = nextStopIndex(day, now);
  const index = day.stops[picked] ? picked : nextIndex;
  const stop = day.stops[index];
  // Where you are now, and where you go next: either one can have the good bakery beside it.
  const around = useMemo(
    () => nearby(model.candidates, [day.stops[index - 1], stop].filter(s => s && !s.isHotel).map(s => s.source)),
    [model, day, index, stop],
  );

  if (!stop) return <Typography sx={{ fontSize: '1rem' }}>An open day. Nothing is planned.</Typography>;
  return (
    <>
      <Box ref={topRef} sx={{ scrollMarginTop: 8 }}>
        <StopCard
          stop={stop}
          label={stopLabel({ stop, picked: picked != null && picked !== nextIndex, today, now })}
          trip={model.trip}
          region={region}
          legNote={legNoteTo(day, index)}
          onOpen={openPlace}
        />
      </Box>
      <Box component="section">
        <Typography variant="h2" gutterBottom>The day</Typography>
        <Timeline day={day} current={index} fadePast={today} onOpen={pick} />
      </Box>
      <Nearby key={stop.ref} rows={around} onOpen={openPlace} />
      <MapPicture key={`${tripId} ${day.date}`} tripId={tripId} day={day} />
    </>
  );
}

export default function GoView() {
  const { model, url, navigate } = useTrip();
  const { trip, days } = model;
  const now = useNow(trip.timezone, url.at);
  const { phase, date } = tripPhase(days, now);
  const day = days.find(d => d.date === (url.day ?? date)) ?? days[0];

  // Today stays out of the address, so that the view moves on at midnight.
  const pickDay = d => navigate({ day: d === date && phase === 'during' ? null : d });
  if (!day) return <Typography sx={{ p: 3 }}>This trip has no days yet.</Typography>;
  return (
    <Box sx={{ height: '100%', overflow: 'auto' }}>
      <Box sx={{ maxWidth: 560, mx: 'auto', pb: 'calc(32px + env(safe-area-inset-bottom))' }}>
        <DayStrip days={days} cities={trip.cities} selected={day.date} today={now.date} onPick={pickDay} />
        <Stack spacing={2.5} sx={{ px: 2 }}>
          <PhaseNote phase={url.day ? null : phase} />
          <Box>
            <Typography variant="body2" color="text.secondary">{longDate(day.date)}</Typography>
            <Typography sx={{ fontWeight: 600 }}>{day.theme}</Typography>
            {day.note && <Alert severity="info" sx={{ mt: 1 }}>{day.note}</Alert>}
          </Box>
          <DayBody day={day} now={now} />
        </Stack>
      </Box>
    </Box>
  );
}
