// PlaceFacts.jsx — the practical lines about a place, in the order you need them on the
// street. A line with no fact does not print.

import { Box, Link, Typography } from '@mui/material';
import { allergyLabel, allergyNote } from '../lib/brief.js';

const SHOPS = ['menswear', 'womenswear', 'clothing', 'vinyl', 'artists', 'shopping', 'electronics', 'tea'];

// Booking lines often hold a web address. It must work as a link on the phone.
const ADDRESS = /(https?:\/\/[^\s)]*[^\s).,])/;

function hostOf(address) {
  try {
    return new URL(address).hostname.replace('www.', '');
  } catch {
    return address;
  }
}

function withLinks(text) {
  return String(text).split(ADDRESS).map((part, i) => (i % 2
    ? <Link key={part} href={part} target="_blank" rel="noopener noreferrer">{hostOf(part)}</Link>
    : part));
}

function rowsFor(place, { region, allergies }) {
  const facts = { ...place, allergy: allergyNote(place, allergies) };
  return [
    { key: 'allergy', label: allergyLabel(allergies), warn: true },
    { key: 'toOrder', label: SHOPS.includes(place.category) ? 'Buy' : 'Order' },
    { key: 'booking', label: 'Booking' },
    { key: 'hours', label: 'Hours' },
    { key: 'estimatedCost', label: 'Cost' },
    { key: 'nearestMetro', label: region?.transitLabel ?? 'Transit' },
    { key: 'address', label: 'Address' },
  ].map(row => ({ ...row, text: facts[row.key] })).filter(row => row.text);
}

export default function PlaceFacts({ place, trip, only }) {
  const rows = rowsFor(place, trip).filter(row => !only || only.includes(row.key));
  if (!rows.length) return null;
  return (
    <Box
      component="dl"
      sx={{ m: 0, display: 'grid', gridTemplateColumns: 'minmax(64px, auto) 1fr', columnGap: 2, rowGap: 0.75 }}
    >
      {rows.map(row => (
        <Box key={row.key} sx={{ display: 'contents' }}>
          <Typography component="dt" variant="body2" color="text.secondary" sx={{ maxWidth: 110 }}>
            {row.label}
          </Typography>
          <Typography component="dd" variant="body2" sx={{ m: 0, fontWeight: row.warn ? 600 : 400 }}>
            {withLinks(row.text)}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}
