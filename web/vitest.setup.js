// vitest.setup.js — shared browser-shims for the jsdom test environment. The build test has no window.
import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

// jsdom has no layout engine, so MUI's useMediaQuery finds no matchMedia.
// Every query answers false, which is the desktop branch of every component.
if (globalThis.window && !window.matchMedia) {
  window.matchMedia = query => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  });
}

if (globalThis.window && !window.URL.createObjectURL) {
  window.URL.createObjectURL = () => 'blob:test';
  window.URL.revokeObjectURL = () => {};
}

afterEach(() => {
  cleanup();
  globalThis.window?.localStorage.clear();
  vi.restoreAllMocks();
});
