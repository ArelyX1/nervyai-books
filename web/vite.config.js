import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    // Si el sistema agota los inotify watchers (ENOSPC):
    //   VITE_USE_POLLING=1 npm run dev
    // o sube el límite una vez con:
    //   sudo sysctl -w fs.inotify.max_user_watches=524288
    watch: {
      ignored: ['**/node_modules/**', '**/dist/**', '**/.git/**', '**/books/**'],
      usePolling: process.env.VITE_USE_POLLING === '1',
      interval: 300,
    },
    proxy: {
      '/api': {
        target: process.env.API_TARGET || 'http://127.0.0.1:8787',
        changeOrigin: false,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
