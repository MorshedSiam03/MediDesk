import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5175 },
  build: {
    // No source maps on the live site: the original code and file names are not published
    sourcemap: false,
    minify: 'esbuild',
  },
  esbuild: {
    // Production build only: no debugger lines, no comments left in the code
    drop: process.env.NODE_ENV === 'production' || process.argv.includes('build') ? ['debugger'] : [],
    legalComments: 'none',
  },
});
