// ViewGuard.jsx — one bad value in a trip file must not blank the whole app. It shows the
// error, and tries again when the files change.

import { Component } from 'react';
import { Alert, Box } from '@mui/material';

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
    return (
      <Box sx={{ p: 3, maxWidth: 560, mx: 'auto' }}>
        <Alert severity="error">
          A value in the trip files broke this page. Ask in the chat for a trip check. {this.state.error.message}
        </Alert>
      </Box>
    );
  }
}
