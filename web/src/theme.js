// theme.js — one MUI theme in two palettes. The app is a dense planning tool, so
// the type scale is one step tighter than the MUI default and surfaces stay flat.

import { createTheme, alpha } from '@mui/material/styles';

const BRAND = '#e8722c';

const light = {
  mode: 'light',
  primary: { main: '#c85a14', light: '#f08a48', dark: '#9c4108', contrastText: '#fff' },
  secondary: { main: '#3a6ea5' },
  background: { default: '#f6f5f3', paper: '#ffffff' },
  text: { primary: '#1c1b19', secondary: '#5c5850', disabled: '#8a857c' },
  divider: '#e2dfd9',
};

const dark = {
  mode: 'dark',
  primary: { main: BRAND, light: '#ff9a5c', dark: '#b8541b', contrastText: '#1a1208' },
  secondary: { main: '#7fb2e5' },
  background: { default: '#0f1116', paper: '#171a21' },
  text: { primary: '#eceae6', secondary: '#a3a09a', disabled: '#6b6862' },
  divider: '#282c35',
};

export function buildTheme(mode) {
  const palette = mode === 'light' ? light : dark;

  return createTheme({
    palette,
    shape: { borderRadius: 10 },
    typography: {
      fontFamily: '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif',
      h1: { fontSize: '1.5rem', fontWeight: 600, letterSpacing: '-0.01em' },
      h2: { fontSize: '1.25rem', fontWeight: 600, letterSpacing: '-0.01em' },
      h3: { fontSize: '1.0625rem', fontWeight: 600 },
      subtitle2: { fontSize: '0.8125rem', fontWeight: 600 },
      body1: { fontSize: '0.9375rem' },
      body2: { fontSize: '0.875rem', lineHeight: 1.5 },
      caption: { fontSize: '0.8125rem', lineHeight: 1.45 },
      button: { textTransform: 'none', fontWeight: 500 },
      overline: { fontSize: '0.6875rem', fontWeight: 600, letterSpacing: '0.08em' },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          // The app owns the viewport. Nothing outside the shell scrolls.
          'html, body, #root': { height: '100%', overflow: 'hidden' },
          // The phone's status bar and home bar sit over the page when it runs from the Home Screen.
          body: { paddingTop: 'env(safe-area-inset-top)' },
          '*::-webkit-scrollbar': { width: 8, height: 8 },
          '*::-webkit-scrollbar-thumb': {
            background: alpha(palette.text.primary, 0.18),
            borderRadius: 4,
          },
          '*::-webkit-scrollbar-track': { background: 'transparent' },
        },
      },
      MuiPaper: { defaultProps: { elevation: 0 } },
      MuiButton: { defaultProps: { disableElevation: true } },
      MuiTooltip: { defaultProps: { enterDelay: 500 } },
      MuiChip: {
        styleOverrides: {
          root: { fontWeight: 500 },
          sizeSmall: { height: 26 },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: { minHeight: 44, fontSize: '0.8125rem', fontWeight: 600 },
        },
      },
      MuiListItemButton: {
        styleOverrides: { root: { borderRadius: 8 } },
      },
      MuiDialog: {
        styleOverrides: { paper: { backgroundImage: 'none' } },
      },
      MuiTextField: { defaultProps: { size: 'small' } },
      MuiSelect: { defaultProps: { size: 'small' } },
    },
  });
}
