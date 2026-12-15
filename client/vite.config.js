import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev: proxy API/uploads/socket to the Express server on :4000 (same-origin in prod — Express serves dist/).
// Prod build output (dist/) is served by Express with immutable caching for hashed /assets.
export default defineConfig({
  plugins: [react()],
  build: { outDir: 'dist', sourcemap: false },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:4000',
      '/uploads': 'http://localhost:4000',
      '/socket.io': { target: 'http://localhost:4000', ws: true },
    },
  },
});
