// CandidateList.jsx — the candidates in one area, one section per category, so that a dinner
// stands next to a dinner. A row holds what a first choice needs. A click opens the rest.

import { useEffect, useRef } from 'react';
import { Box, ButtonBase, Typography } from '@mui/material';
import { allergyFlag, costBrief } from '../lib/brief.js';
import { byCategory } from '../lib/categories.js';
import { shortDate, weekday } from '../lib/format.js';
import { distanceLabel } from '../lib/geo.js';
import { useTrip } from '../store/TripContext.jsx';
import DecisionButtons from './DecisionButtons.jsx';

// The list measures itself, because the place details take part of the page when they open.
const ROOMY = '@container (min-width: 1000px)';
const TIGHT = '@container (max-width: 480px)';
const clampTo = lines => ({ display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: lines, overflow: 'hidden' });

// A stated risk stands out. A missing check stays quiet, because many places have none.
function AllergyFlag({ place }) {
  const { model } = useTrip();
  const flag = allergyFlag(place, model.trip.allergies);
  if (!flag) return null;
  const known = Boolean(place.allergy);
  return (
    <Typography variant="caption" component="span" sx={{ display: 'inline-block', ml: 1, fontWeight: known ? 600 : 400, color: known ? 'text.primary' : 'text.secondary' }}>
      {flag}
    </Typography>
  );
}

function RowText({ place, onOpen }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <ButtonBase
        onClick={() => onOpen(place.id)}
        // The whole row is the target. Keep and Cut sit above it.
        sx={{ position: 'static', textAlign: 'left', font: 'inherit', '&::after': { content: '""', position: 'absolute', inset: 0 } }}
      >
        <Typography component="span" sx={{ fontWeight: 600 }}>{place.name}</Typography>
        {place.pick === 'keep' && <Box component="span" aria-label="kept" sx={{ color: 'warning.main', ml: 0.5 }}>★</Box>}
      </ButtonBase>
      <AllergyFlag place={place} />
      <Typography variant="body2" sx={{ ...clampTo(2), maxWidth: '80ch' }}>{place.why ?? place.notes}</Typography>
    </Box>
  );
}

function RowFacts({ place, near }) {
  const cost = costBrief(place.estimatedCost);
  return (
    <Box
      sx={{
        gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', columnGap: 2, color: 'text.secondary',
        [ROOMY]: { gridColumn: 'auto', display: 'grid', gridTemplateColumns: '170px 216px', alignItems: 'start' },
      }}
    >
      <Typography variant="body2" title={cost ?? undefined} sx={{ ...clampTo(1), '&:empty': { display: 'none' }, [ROOMY]: { WebkitLineClamp: 2, '&:empty': { display: 'block' } } }}>
        {cost}
      </Typography>
      <Typography variant="body2">
        {near ? `${distanceLabel(near.metres)} from the ${weekday(near.date)} ${shortDate(near.date)} route` : 'No route yet'}
      </Typography>
    </Box>
  );
}

function CandidateRow({ row, isCut, selected, onOpen }) {
  const ref = useRef(null);
  useEffect(() => { if (selected) ref.current?.scrollIntoView?.({ block: 'nearest' }); }, [selected]);
  const { place, near } = row;
  return (
    <Box
      component="li"
      ref={ref}
      aria-current={selected || undefined}
      sx={{
        position: 'relative', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', columnGap: 2,
        px: 2, py: 1, borderBottom: 1, borderColor: 'divider', scrollMarginTop: 40,
        bgcolor: selected ? 'action.selected' : 'transparent', '&:hover': { bgcolor: selected ? 'action.selected' : 'action.hover' },
        [ROOMY]: { gridTemplateColumns: 'minmax(0, 1fr) auto auto' },
      }}
    >
      <RowText place={place} onOpen={onOpen} />
      <Box sx={{ position: 'relative', zIndex: 1, alignSelf: 'start', [ROOMY]: { order: 1 }, [TIGHT]: { display: isCut ? 'block' : 'none' } }}>
        <DecisionButtons place={place} isCut={isCut} />
      </Box>
      <RowFacts place={place} near={near} />
    </Box>
  );
}

export default function CandidateList({ rows, isCut, selectedId, onOpen }) {
  if (!rows.length) return <Typography sx={{ p: 2 }} color="text.secondary">No places to show here.</Typography>;
  return (
    <Box role="region" aria-label={isCut ? 'Cut places' : 'Candidates'} sx={{ containerType: 'inline-size' }}>
      {byCategory(rows).map(({ category, rows: places }) => (
        <Box component="section" key={category.key} sx={{ pb: 2 }}>
          <Typography
            variant="h3"
            sx={{ position: 'sticky', top: 0, zIndex: 2, px: 2, py: 1, bgcolor: 'background.default', borderBottom: 1, borderColor: 'divider' }}
          >
            <span aria-hidden>{category.emoji}</span> {category.label}
          </Typography>
          <Box component="ul" aria-label={category.label} sx={{ m: 0, p: 0, listStyle: 'none' }}>
            {places.map(row => (
              <CandidateRow key={row.place.id} row={row} isCut={isCut} selected={row.place.id === selectedId} onOpen={onOpen} />
            ))}
          </Box>
        </Box>
      ))}
    </Box>
  );
}
