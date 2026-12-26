// TopBar.jsx — which trip, which view, and light or dark.

import { useState } from 'react';
import { Box, IconButton, Menu, MenuItem, Select, Tab, Tabs, Typography } from '@mui/material';
import ContrastIcon from '@mui/icons-material/Contrast';
import { THEME_MODES } from '../hooks/useThemeMode.js';
import { useTrip } from '../store/TripContext.jsx';

const LABELS = { plan: 'Plan', choose: 'Choose', go: 'Go' };

function ThemeMenu({ mode, onChange }) {
  const [anchor, setAnchor] = useState(null);
  return (
    <>
      <IconButton aria-label="Light or dark" onClick={e => setAnchor(e.currentTarget)}><ContrastIcon /></IconButton>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
        {THEME_MODES.map(m => (
          <MenuItem key={m} selected={m === mode} onClick={() => { onChange(m); setAnchor(null); }} sx={{ textTransform: 'capitalize' }}>
            {m}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

function TripPicker({ trip, tripList, onPick }) {
  if (tripList.length < 2) return <Typography variant="h3" component="h1">{trip.emoji} {trip.title}</Typography>;
  return (
    <Select
      value={trip.id}
      variant="standard"
      disableUnderline
      onChange={e => onPick(e.target.value)}
      inputProps={{ 'aria-label': 'Trip' }}
      sx={{ fontWeight: 600, fontSize: '1.0625rem', minWidth: 0 }}
    >
      {tripList.map(t => <MenuItem key={t.id} value={t.id}>{t.emoji} {t.title}</MenuItem>)}
    </Select>
  );
}

export default function TopBar({ view, themeMode, onThemeMode }) {
  const { model, tripList, navigate } = useTrip();
  return (
    <Box
      component="header"
      sx={{
        display: 'flex', alignItems: 'center', columnGap: 2, flexWrap: 'wrap', px: 2, flexShrink: 0,
        bgcolor: 'background.paper', borderBottom: 1, borderColor: 'divider',
      }}
    >
      <TripPicker
        trip={model.trip}
        tripList={tripList}
        onPick={id => navigate({ trip: id, day: null, area: null, place: null, at: null })}
      />
      <Tabs value={view} onChange={(_, v) => navigate({ view: v, place: null })} aria-label="Views" sx={{ order: { xs: 3, sm: 0 }, width: { xs: '100%', sm: 'auto' } }}>
        {Object.entries(LABELS).map(([key, label]) => <Tab key={key} value={key} label={label} sx={{ flex: { xs: 1, sm: 'none' } }} />)}
      </Tabs>
      <Box sx={{ flex: 1 }} />
      <ThemeMenu mode={themeMode} onChange={onThemeMode} />
    </Box>
  );
}
