// PlaceDetails.jsx — everything known about one place. To change a fact, ask in the chat.
//
// On a laptop it opens beside the list and the map, so that you keep your position and can
// click from place to place. On a small screen it covers the page.

import { useEffect, useRef, useState } from 'react';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Link, Stack,
  Typography, useMediaQuery, useTheme,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { categoryMeta } from '../lib/categories.js';
import { longDate } from '../lib/format.js';
import { directionsUrl, searchLinks } from '../lib/links.js';
import { areaOf, cityOf } from '../lib/tripModel.js';
import { useTrip } from '../store/TripContext.jsx';
import DecisionButtons from './DecisionButtons.jsx';
import PlaceFacts from './PlaceFacts.jsx';
import ResearchDialog from './ResearchDialog.jsx';

const VERDICTS = { again: 'Go again', fine: 'Glad we went once', skip: 'Skip it', missed: 'Planned, but missed' };

function Title({ place, subtitle, onClose }) {
  const localNames = [place.nameLocal !== place.name && place.nameLocal, place.nameRoman].filter(Boolean);
  return (
    <DialogTitle component="div" sx={{ pr: 7 }}>
      <Typography id="place-title" variant="h2">
        <span aria-hidden>{place.emoji ?? categoryMeta(place.category).emoji}</span> {place.name}
        {place.anchor && <Box component="span" sx={{ color: 'warning.main' }} aria-label="anchor"> ★</Box>}
      </Typography>
      {localNames.length > 0 && <Typography variant="body1">{localNames.join(' · ')}</Typography>}
      <Typography variant="body2" color="text.secondary">{subtitle}</Typography>
      <IconButton aria-label="Close" onClick={onClose} sx={{ position: 'absolute', right: 8, top: 8 }}>
        <CloseIcon />
      </IconButton>
    </DialogTitle>
  );
}

function Fallbacks({ place, byId, onOpen }) {
  const rows = (place.substitutes ?? []).map(s => ({ ...s, target: byId.get(s.id) })).filter(s => s.target);
  if (!rows.length) return null;
  return (
    <Box>
      <Typography variant="h3" gutterBottom>If this falls through</Typography>
      {rows.map(({ id, when, target }, i) => (
        <Typography key={id} variant="body2">
          {i + 1}. <Button size="small" sx={{ p: 0, minWidth: 0, verticalAlign: 'baseline' }} onClick={() => onOpen(id)}>{target.name}</Button>
          {when && `: ${when}`}
        </Typography>
      ))}
    </Box>
  );
}

function Visit({ visit }) {
  if (!visit) return null;
  const when = visit.date ? `${longDate(visit.date)}. ` : '';
  return <Alert severity={visit.verdict === 'skip' ? 'warning' : 'info'}>{VERDICTS[visit.verdict]}. {when}{visit.note}</Alert>;
}

// Research notes can run to a page. The first lines show, and the rest waits for a click.
const LONG_NOTE = 220;

function Notes({ text }) {
  const [open, setOpen] = useState(false);
  if (!text) return null;
  const long = text.length > LONG_NOTE;
  const clamp = long && !open
    ? { display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 3, overflow: 'hidden' } : {};
  return (
    <Box>
      <Typography variant="body2" sx={{ whiteSpace: 'pre-line', ...clamp }}>{text}</Typography>
      {long && (
        <Button size="small" aria-expanded={open} onClick={() => setOpen(!open)} sx={{ px: 0 }}>
          {open ? 'Show less' : 'Show the whole note'}
        </Button>
      )}
    </Box>
  );
}

function Body({ place, trip, byId, onOpen }) {
  return (
    <Stack spacing={2}>
      <Visit visit={place.visit} />
      {place.why && <Typography variant="body1">{place.why}</Typography>}
      <PlaceFacts place={place} trip={trip} />
      <Fallbacks place={place} byId={byId} onOpen={onOpen} />
      <Notes key={place.id} text={place.notes} />
      {place.incomplete && (
        <Alert severity="warning">Part of this record was lost. Check the details before you go.</Alert>
      )}
    </Stack>
  );
}

const out = { target: '_blank', rel: 'noopener noreferrer' };

function SearchLinks({ links }) {
  if (!links.length) return null;
  return (
    <Typography variant="body2" color="text.secondary" sx={{ width: '100%', display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 2 }}>
      <span>Look it up:</span>
      {links.map(link => <Link key={link.key} href={link.href} {...out} sx={{ py: { xs: 1, md: 0 } }}>{link.label}</Link>)}
    </Typography>
  );
}

function Actions({ place, trip, region, onResearch }) {
  const city = cityOf(trip, place);
  const directions = directionsUrl(region, place, 'transit', city);
  return (
    <DialogActions disableSpacing sx={{ flexWrap: 'wrap', justifyContent: 'flex-start', gap: 1, px: 3, py: 1.5 }}>
      {place.research && <Button variant="contained" onClick={onResearch}>Read the research</Button>}
      {directions && <Button variant="outlined" href={directions} {...out}>Directions</Button>}
      {place.category && <SearchLinks links={searchLinks(region, place, city)} />}
    </DialogActions>
  );
}

function subtitleOf(place, { trip, daysOf }) {
  const dates = daysOf.get(place.id) ?? [];
  return [
    place.category && categoryMeta(place.category).label,
    areaOf(trip, place)?.name,
    dates.length ? dates.map(longDate).join(', ') : null,
  ].filter(Boolean).join(' · ');
}

// The panel beside the page. Focus moves in when it opens, and goes back when it closes, so
// that a keyboard reader does not lose the list.
function SidePanel({ id, onClose, children }) {
  const ref = useRef(null);
  const opener = useRef(null);
  useEffect(() => {
    if (!ref.current.contains(document.activeElement)) opener.current = document.activeElement;
    ref.current.focus({ preventScroll: true });
  }, [id]);
  // Only lost focus goes back. A click on a day or an area keeps its own.
  useEffect(() => () => {
    if (document.activeElement === document.body && opener.current?.isConnected) opener.current.focus({ preventScroll: true });
  }, []);
  return (
    <Box
      ref={ref}
      role="dialog"
      aria-labelledby="place-title"
      tabIndex={-1}
      onKeyDown={e => { if (e.key === 'Escape') onClose(); }}
      sx={{
        position: 'relative', width: 400, flexShrink: 0, display: 'flex', flexDirection: 'column', outline: 'none',
        bgcolor: 'background.paper', borderLeft: 1, borderColor: 'divider',
      }}
    >
      {children}
    </Box>
  );
}

function findPlace(id, model, archive) {
  const cut = archive.find(p => p.id === id);
  return { cut, place: model.byId.get(id) ?? model.extras.get(id) ?? cut };
}

export default function PlaceDetails() {
  const { model, archive, region, url, navigate, openPlace } = useTrip();
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const beside = useMediaQuery(theme.breakpoints.up('lg'));
  const [researchOpen, setResearchOpen] = useState(false);
  useEffect(() => setResearchOpen(false), [url.place]);

  const id = url.place;
  const { cut, place } = findPlace(id, model, archive);
  if (!place) return null;
  const isCandidate = model.byId.has(id) && !model.daysOf.has(id);
  const close = () => navigate({ place: null });

  const content = (
    <>
      <Title place={place} subtitle={subtitleOf(place, model)} onClose={close} />
      <DialogContent dividers>
        {(isCandidate || cut) && <Box sx={{ mb: 1.5, ml: -0.75 }}><DecisionButtons place={place} isCut={Boolean(cut)} /></Box>}
        <Body place={place} trip={model.trip} byId={model.byId} onOpen={openPlace} />
      </DialogContent>
      <Actions place={place} trip={model.trip} region={region} onResearch={() => setResearchOpen(true)} />
    </>
  );
  return (
    <>
      {beside
        ? <SidePanel id={id} onClose={close}>{content}</SidePanel>
        : (
          <Dialog open onClose={close} fullWidth maxWidth="sm" fullScreen={fullScreen} aria-labelledby="place-title">
            {content}
          </Dialog>
        )}
      <ResearchDialog open={researchOpen} path={place.research} placeName={place.name} onClose={() => setResearchOpen(false)} />
    </>
  );
}
