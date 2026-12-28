// ViewGuard.jsx — one bad value in a trip file must not blank the whole app. It shows the
// error, and tries again when the files change. A part of the app that did not load needs a new page.

import { Component } from 'react';
import { Alert, Box, Button } from '@mui/material';
import { PartError } from './LaterParts.jsx';

export default class ViewGuard extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidUpdate(before) {
    if (this.state.error && before.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    if (this.state.error instanceof PartError) {
      return (
        <Box sx={{ p: 3, maxWidth: 560, mx: 'auto' }}>
          <Alert severity="warning" action={<Button color="inherit" onClick={() => window.location.reload()}>Reload</Button>}>
            A part of the app did not load. Check your signal, then reload the page.
          </Alert>
        </Box>
      );
    }
    return (
      <Box sx={{ p: 3, maxWidth: 560, mx: 'auto' }}>
        <Alert severity="error">
          A value in the trip files broke this page. Ask in the chat for a trip check. {this.state.error.message}
        </Alert>
      </Box>
    );
  }
}
