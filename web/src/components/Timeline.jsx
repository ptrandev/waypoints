// Timeline.jsx — a day, top to bottom: when, where, what, and how you get to the next stop.
// Each stop takes two lines. Its fallbacks, its hours, and the rest are in the place details.

import { useEffect, useRef } from 'react';
import { Box, ButtonBase, Stack, Typography, useTheme } from '@mui/material';
import { MODES } from '../lib/travel.js';

const TIME_WIDTH = 44;
const BADGE = 26;

function Badge({ stop }) {
  return (
    <Box
      sx={{
        width: BADGE, height: BADGE, borderRadius: '50%', flexShrink: 0,
        display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 700,
        bgcolor: stop.isHotel ? 'text.primary' : 'primary.main',
        color: stop.isHotel ? 'background.paper' : 'primary.contrastText',
      }}
    >
      {stop.number}
    </Box>
  );
}

function Leg({ leg, timed }) {
  const dark = useTheme().palette.mode === 'dark';
  const mode = MODES[leg.mode];
  const color = dark ? mode.dark : mode.light;
  return (
    <Stack direction="row" spacing={1.5} sx={{ pl: timed ? `${TIME_WIDTH + 12}px` : 0 }}>
      <Box sx={{ width: BADGE, display: 'flex', justifyContent: 'center', flexShrink: 0 }}>
        <Box sx={{ borderLeft: 3, borderStyle: { walk: 'solid', taxi: 'dashed', transit: 'dotted' }[leg.mode], borderColor: color }} />
      </Box>
      <Typography variant="caption" sx={{ py: 0.5, color: 'text.secondary', minWidth: 0 }}>
        <Box component="span" sx={{ color, fontWeight: 600 }}>{mode.label}</Box>
        {leg.note && ` · ${leg.note}`}
      </Typography>
    </Stack>
  );
}

function StopName({ source }) {
  return (
    <Typography sx={{ fontWeight: 600, lineHeight: `${BADGE}px` }}>
      {source.name}
      {source.anchor && <Box component="span" aria-label="anchor" sx={{ color: 'warning.main' }}> ★</Box>}
      {source.nameLocal && source.nameLocal !== source.name && (
        <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}> {source.nameLocal}</Box>
      )}
      {source.optional && <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}> (optional)</Box>}
    </Typography>
  );
}

function fallbackCount(n) {
  return n ? `${n} ${n === 1 ? 'fallback' : 'fallbacks'}` : null;
}

function StopText({ stop }) {
  const what = stop.what || stop.source.why;
  const fallbacks = fallbackCount(stop.substitutes.length);
  return (
    <Box sx={{ minWidth: 0, flex: 1 }}>
      <StopName source={stop.source} />
      <Typography variant="body2">
        {what}
        {fallbacks && <Box component="span" sx={{ color: 'text.secondary' }}>{what && ' · '}<Box component="span" sx={{ whiteSpace: 'nowrap' }}>{fallbacks}</Box></Box>}
      </Typography>
    </Box>
  );
}

function Stop({ stop, timed, highlighted, follow, past, onOpen }) {
  const ref = useRef(null);
  useEffect(() => { if (highlighted && follow) ref.current?.scrollIntoView?.({ block: 'nearest' }); }, [highlighted, follow]);
  return (
    <ButtonBase
      ref={ref}
      onClick={() => onOpen(stop)}
      aria-current={highlighted ? 'step' : undefined}
      sx={{
        width: '100%', justifyContent: 'flex-start', alignItems: 'flex-start', textAlign: 'left', gap: 1.5,
        py: 0.5, px: 1, mx: -1, boxSizing: 'content-box', borderRadius: 2, opacity: past ? 0.6 : 1,
        bgcolor: highlighted ? 'action.selected' : 'transparent', '&:hover': { bgcolor: 'action.hover' },
      }}
    >
      {timed && (
        <Typography sx={{ width: TIME_WIDTH, flexShrink: 0, lineHeight: `${BADGE}px`, fontVariantNumeric: 'tabular-nums' }}>
          {stop.time}
        </Typography>
      )}
      <Badge stop={stop} />
      <StopText stop={stop} />
    </ButtonBase>
  );
}

// `current` marks one stop: the next one in Go, or the open one in Plan. Stops before it fade
// when `fadePast` is set. `follow` keeps the marked stop on the screen.
export default function Timeline({ day, current = -1, fadePast = false, follow = false, onOpen }) {
  const timed = day.stops.some(s => s.time);
  return (
    <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0 }}>
      {day.stops.map((stop, i) => (
        <li key={stop.number}>
          <Stop stop={stop} timed={timed} highlighted={i === current} follow={follow} past={fadePast && i < current} onOpen={onOpen} />
          {stop.leg && <Leg leg={stop.leg} timed={timed} />}
        </li>
      ))}
    </Box>
  );
}
