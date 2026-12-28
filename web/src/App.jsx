// App.jsx — the shell. A top bar, and one of three views over the same trip files.

import { useEffect } from 'react';
import {
  Alert, Box, Button, CircularProgress, CssBaseline, Snackbar, Stack, ThemeProvider, Typography, useMediaQuery,
} from '@mui/material';
import PlaceDetails from './components/PlaceDetails.jsx';
import SavedCopyNote from './components/SavedCopyNote.jsx';
import TopBar from './components/TopBar.jsx';
import ViewGuard from './components/ViewGuard.jsx';
import { useAppTheme } from './hooks/useAppTheme.js';
import { useThemeMode } from './hooks/useThemeMode.js';
import { useTrip } from './store/TripContext.jsx';
import ChooseView from './views/ChooseView.jsx';
import GoView from './views/GoView.jsx';
import PlanView from './views/PlanView.jsx';

const VIEW_COMPONENTS = { plan: PlanView, choose: ChooseView, go: GoView };

function Loading() {
  return (
    <Stack sx={{ height: '100%' }} alignItems="center" justifyContent="center" spacing={2}>
      <CircularProgress size={28} />
      <Typography color="text.secondary">Loading the trip</Typography>
    </Stack>
  );
}

function LoadError({ error, onRetry }) {
  return (
    <Box sx={{ p: 3, maxWidth: 560, mx: 'auto' }}>
      <Alert severity="error" action={<Button color="inherit" onClick={onRetry}>Try again</Button>}>
        The trip did not load. {error}
      </Alert>
    </Box>
  );
}

function Shell({ themeMode, onThemeMode }) {
  const { url, model, error, saveError, clearSaveError } = useTrip();
  const phone = useMediaQuery('(max-width: 600px)');
  // A phone opens on the street view. A laptop opens on the plan.
  const view = url.view ?? (phone ? 'go' : 'plan');
  const View = VIEW_COMPONENTS[view];
  return (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <TopBar view={view} themeMode={themeMode} onThemeMode={onThemeMode} />
      <SavedCopyNote view={view} />
      {error && (
        <Alert severity="warning" square sx={{ flexShrink: 0 }}>
          The files did not load, so this is the last good copy. {error}
        </Alert>
      )}
      <Box sx={{ flex: 1, minHeight: 0, display: 'flex' }}>
        <Box component="main" sx={{ flex: 1, minWidth: 0 }}>
          <ViewGuard resetKey={model}><View /></ViewGuard>
        </Box>
        <ViewGuard resetKey={model}><PlaceDetails /></ViewGuard>
      </Box>
      <Snackbar open={Boolean(saveError)} onClose={clearSaveError}>
        <Alert severity="error" onClose={clearSaveError}>{saveError}</Alert>
      </Snackbar>
    </Box>
  );
}

// `onFirstScreen` starts the downloads that must not slow the first screen.
export default function App({ onFirstScreen }) {
  const { status, error, reload } = useTrip();
  const settled = status !== 'loading';
  useEffect(() => { if (settled) onFirstScreen?.(); }, [settled, onFirstScreen]);
  const [themeMode, setThemeMode] = useThemeMode();
  const theme = useAppTheme(themeMode);
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {status === 'loading' && <Loading />}
      {status === 'error' && <LoadError error={error} onRetry={reload} />}
      {status === 'ready' && <Shell themeMode={themeMode} onThemeMode={setThemeMode} />}
    </ThemeProvider>
  );
}
