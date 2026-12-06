import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Relative base works identically on GitHub Pages (/MusicTools/), custom domains, and local dev.
export default defineConfig({
  base: './',
  plugins: [react()],
});
