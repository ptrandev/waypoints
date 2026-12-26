import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { tripsPlugin } from './server/tripsPlugin.js';

// The trip files live in your data folder, apart from this code. The plugin serves them.
export default defineConfig({
  base: './',
  plugins: [react(), tripsPlugin()],
  server: { port: 8000 },
  build: { outDir: 'dist', emptyOutDir: true },
});
