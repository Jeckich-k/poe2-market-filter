import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  root: path.resolve(__dirname, 'web'),
  base: process.env.VITE_BASE_PATH || './',
  plugins: [react()],
  define: {
    'import.meta.env.VITE_STATIC_MODE': JSON.stringify(process.env.VITE_STATIC_MODE ?? 'false')
  },
  build: {
    outDir: path.resolve(__dirname, 'dist/web'),
    emptyOutDir: true
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3845',
        changeOrigin: true
      }
    }
  }
});
