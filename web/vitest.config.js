// vitest.config.js — the test run. Kept apart from vite.config.js so the dev
// and build configuration stays free of test-only settings.
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.js'],
    include: ['src/**/*.test.{js,jsx}', 'server/**/*.test.js'],
    coverage: {
      provider: 'v8',
      // Fallow reads coverage-final.json to score CRAP exactly.
      reporter: ['text-summary', 'json'],
      reportsDirectory: './coverage',
      include: ['src/**/*.{js,jsx}', 'server/**/*.js'],
      exclude: ['src/main.jsx', 'src/**/*.test.{js,jsx}'],
    },
  },
});
