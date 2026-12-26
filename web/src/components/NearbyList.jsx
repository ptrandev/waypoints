// NearbyList.jsx — good places a short walk from the route, for the time you leave open.

import { Box, ButtonBase, Typography } from '@mui/material';
import { categoryMeta } from '../lib/categories.js';
import { distanceLabel } from '../lib/geo.js';

export default function NearbyList({ rows, onOpen, empty = 'Nothing on file is close to this route.' }) {
  if (!rows.length) return <Typography variant="body2" color="text.secondary">{empty}</Typography>;
  return (
    <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
      {rows.map(({ place, metres }) => (
        <li key={place.id}>
          <ButtonBase
            onClick={() => onOpen(place.id)}
            sx={{
              width: '100%', display: 'block', textAlign: 'left', py: 1, px: 1, mx: -1, boxSizing: 'content-box',
              borderRadius: 2, '&:hover': { bgcolor: 'action.hover' },
            }}
          >
            <Typography sx={{ fontWeight: 600 }}>
              <span aria-hidden>{categoryMeta(place.category).emoji}</span> {place.name}
              {place.pick === 'keep' && <Box component="span" aria-label="kept" sx={{ color: 'warning.main' }}> ★</Box>}
              <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}> · {distanceLabel(metres)}</Box>
            </Typography>
            <Typography variant="body2" color="text.secondary">{place.why}</Typography>
          </ButtonBase>
        </li>
      ))}
    </Box>
  );
}
