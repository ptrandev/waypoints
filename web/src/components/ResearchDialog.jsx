// ResearchDialog.jsx — the long-form research note for one place.
//
// The note is markdown on disk. It renders here as HTML, so the parser is
// configured to treat raw HTML in the note as text rather than markup.

import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, IconButton, Skeleton, Stack, Typography, useMediaQuery,
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import CloseIcon from '@mui/icons-material/Close';
import { marked, Renderer } from 'marked';
import { useTrip } from '../store/TripContext.jsx';
import { fetchResearch } from '../lib/tripData.js';

function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// No sanitiser is installed, and the contract forbids adding one. Instead the
// renderer turns every raw HTML token, block and inline, into escaped text.
// Markdown syntax still renders, so a note reads normally, but a <script> or an
// onclick attribute written into a note shows as characters and never executes.
const renderer = new Renderer();
renderer.html = ({ text }) => escapeHtml(text);

const SAFE_SCHEME = /^(https?:|mailto:|#|\/|\.)/i;

// Every anchor in the output comes from markdown link syntax, because raw HTML
// is already escaped. Two things still need doing: open external notes in a new
// tab, and refuse a javascript: or data: href that markdown syntax allows.
function hardenLinks(html) {
  return html.replace(/<a\s+href="([^"]*)"/gi, (match, href) => {
    const safe = SAFE_SCHEME.test(href.trim()) ? href : '#';
    return `<a href="${safe}" target="_blank" rel="noopener noreferrer"`;
  });
}

// A research table is often wider than the dialog. Each one gets its own
// scroller so the table scrolls and the prose around it does not.
function wrapTables(html) {
  return html
    .replace(/<table>/g, '<div class="md-table-wrap"><table>')
    .replace(/<\/table>/g, '</table></div>');
}

function ResearchTitle({ placeName, onClose }) {
  return (
    <DialogTitle id="research-dialog-title" sx={{ pr: 7 }}>
      <Stack direction="row" spacing={1} alignItems="baseline" sx={{ minWidth: 0 }}>
        <Typography component="span" aria-hidden sx={{ fontSize: '1.25rem' }}>📖</Typography>
        <Typography component="span" variant="h2" sx={{ minWidth: 0 }}>
          {placeName || 'Research'}
        </Typography>
      </Stack>
      <IconButton
        aria-label="Close"
        onClick={onClose}
        sx={{ position: 'absolute', right: 8, top: 8 }}
      >
        <CloseIcon />
      </IconButton>
    </DialogTitle>
  );
}

function LoadingState() {
  return (
    <Stack spacing={1.5} sx={{ py: 2 }}>
      <Stack direction="row" spacing={1.5} alignItems="center">
        <CircularProgress size={18} />
        <Typography variant="body2" color="text.secondary">Loading research…</Typography>
      </Stack>
      <Skeleton variant="text" width="45%" height={32} />
      <Skeleton variant="text" />
      <Skeleton variant="text" />
      <Skeleton variant="text" width="80%" />
    </Stack>
  );
}

function ErrorState({ path, error }) {
  return (
    <Alert severity="warning">
      <Typography variant="body2" gutterBottom>
        Could not load <code>{path}</code>.
      </Typography>
      <Typography variant="caption" color="text.secondary">{error}</Typography>
    </Alert>
  );
}

// Split from ReadyState so the rendered note's prose and table rules do not
// count toward one function's line total; it is data, not logic.
function readyStateSx(theme) {
  return {
    color: 'text.primary',
    fontSize: '0.9375rem',
    lineHeight: 1.65,
    '& > *:first-of-type': { mt: 0 },
    '& h1': { fontSize: '1.375rem', fontWeight: 600, mt: 3, mb: 1, lineHeight: 1.3 },
    '& h2': { fontSize: '1.125rem', fontWeight: 600, mt: 3, mb: 1, lineHeight: 1.3 },
    '& h3': { fontSize: '1rem', fontWeight: 600, mt: 2.5, mb: 0.75 },
    '& p': { my: 1.5, maxWidth: '72ch' },
    '& ul, & ol': { my: 1.5, pl: 3, maxWidth: '72ch' },
    '& li': { mb: 0.5 },
    '& li > p': { my: 0.5 },
    '& .md-table-wrap': { overflowX: 'auto', maxWidth: '100%', my: 2 },
    '& table': {
      borderCollapse: 'collapse',
      width: '100%',
      fontSize: '0.875rem',
    },
    '& th, & td': {
      border: 1,
      borderColor: 'divider',
      px: 1.25,
      py: 0.75,
      textAlign: 'left',
      verticalAlign: 'top',
    },
    '& th': { fontWeight: 600, bgcolor: alpha(theme.palette.text.primary, 0.04) },
    '& code': {
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      fontSize: '0.85em',
      bgcolor: alpha(theme.palette.text.primary, 0.07),
      px: 0.625,
      py: 0.125,
      borderRadius: 1,
    },
    '& pre': {
      bgcolor: alpha(theme.palette.text.primary, 0.07),
      p: 1.5,
      borderRadius: 1,
      overflowX: 'auto',
      my: 2,
    },
    '& pre code': { bgcolor: 'transparent', p: 0 },
    '& blockquote': {
      my: 2,
      ml: 0,
      pl: 2,
      borderLeft: 3,
      borderColor: 'divider',
      color: 'text.secondary',
      maxWidth: '72ch',
    },
    '& a': { color: 'primary.main', textDecorationColor: alpha(theme.palette.primary.main, 0.4) },
    '& img': { maxWidth: '100%', height: 'auto', borderRadius: 1 },
    '& hr': { border: 0, borderTop: 1, borderColor: 'divider', my: 3 },
  };
}

// The markdown is already escaped and its links are hardened above.
function ReadyState({ html, theme }) {
  return (
    <Box
      dangerouslySetInnerHTML={{ __html: html }}
      sx={readyStateSx(theme)}
    />
  );
}

function ResearchBody({ status, path, error, html, theme }) {
  if (status === 'loading') return <LoadingState />;
  if (status === 'error') return <ErrorState path={path} error={error} />;
  if (status === 'ready') return <ReadyState html={html} theme={theme} />;
  return null;
}

export default function ResearchDialog({ open, path, placeName, onClose }) {
  const { tripId } = useTrip();
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));

  const [status, setStatus] = useState('idle');   // 'idle' | 'loading' | 'ready' | 'error'
  const [markdown, setMarkdown] = useState('');
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open || !path || !tripId) return undefined;
    let cancelled = false;
    setStatus('loading');
    setError(null);
    fetchResearch(tripId, path)
      .then(text => {
        if (cancelled) return;
        setMarkdown(text);
        setStatus('ready');
      })
      .catch(err => {
        if (cancelled) return;
        setError(err.message);
        setStatus('error');
      });
    return () => { cancelled = true; };
  }, [open, path, tripId]);

  const html = useMemo(() => {
    if (status !== 'ready') return '';
    return wrapTables(hardenLinks(marked.parse(markdown, { async: false, renderer })));
  }, [status, markdown]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      fullScreen={fullScreen}
      aria-labelledby="research-dialog-title"
    >
      <ResearchTitle placeName={placeName} onClose={onClose} />

      <DialogContent dividers>
        <ResearchBody status={status} path={path} error={error} html={html} theme={theme} />
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}
