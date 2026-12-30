import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Relative base (`./`) keeps the static build portable across GitHub Pages
// project sites, custom domains, and any plain static file host.
export default defineConfig({
  base: process.env.VITE_BASE ?? './',
  plugins: [react()],
  worker: {
    format: 'es',
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    restoreMocks: true,
  },
});