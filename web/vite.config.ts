import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: __dirname,
  plugins: [react()],
  server: {
    port: 5273,
    host: '127.0.0.1',
    proxy: {
      '/api': 'http://127.0.0.1:4100',
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
