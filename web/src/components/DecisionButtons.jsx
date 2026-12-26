// DecisionButtons.jsx — keep, cut, and undo. Each one writes to your data folder through the dev
// server. The hosted copy is read-only, so there it shows nothing.

import { useState } from 'react';
import { Button, Stack } from '@mui/material';
import StarIcon from '@mui/icons-material/Star';
import StarBorderIcon from '@mui/icons-material/StarBorder';
import { CAN_EDIT } from '../lib/tripData.js';
import { useTrip } from '../store/TripContext.jsx';

export default function DecisionButtons({ place, isCut = false, editable = CAN_EDIT }) {
  const { decide } = useTrip();
  const [saving, setSaving] = useState(false);
  if (!editable) return null;
  const save = async action => {
    setSaving(true);
    await decide(place.id, action);
    setSaving(false);
  };
  if (isCut) {
    return <Button size="small" disabled={saving} onClick={() => save('undo')} aria-label={`Bring back ${place.name}`}>Bring back</Button>;
  }
  const kept = place.pick === 'keep';
  return (
    <Stack direction="row" spacing={0.5}>
      <Button
        size="small"
        disabled={saving}
        color={kept ? 'primary' : 'inherit'}
        startIcon={kept ? <StarIcon /> : <StarBorderIcon />}
        aria-pressed={kept}
        aria-label={`Keep ${place.name}`}
        onClick={() => save(kept ? 'undo' : 'keep')}
        sx={{ minWidth: 76 }}
      >
        {kept ? 'Kept' : 'Keep'}
      </Button>
      <Button size="small" color="inherit" disabled={saving} onClick={() => save('cut')} aria-label={`Cut ${place.name}`} sx={{ minWidth: 48 }}>
        Cut
      </Button>
    </Stack>
  );
}
