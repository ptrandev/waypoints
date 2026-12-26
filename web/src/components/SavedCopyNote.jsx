// SavedCopyNote.jsx — says that the page shows the copy saved on this device, and how old it is.

import { Alert } from '@mui/material';
import { useTrip } from '../store/TripContext.jsx';

function savedLabel(savedAt) {
  if (savedAt === 'unknown') return 'earlier';
  const label = new Date(savedAt).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' });
  return label.replace(/\.$/, '');   // "a.m." already ends in a period
}

export default function SavedCopyNote({ view }) {
  const { savedAt } = useTrip();
  if (!savedAt) return null;
  return (
    <Alert severity="warning" square sx={{ flexShrink: 0 }}>
      No signal. This is the copy saved {savedLabel(savedAt)}.
      {view !== 'go' && ' The live map does not load. The Go view has a map picture of each day.'}
    </Alert>
  );
}
