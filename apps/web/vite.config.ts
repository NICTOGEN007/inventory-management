import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5173,
    // In development the API runs separately; forward /api calls to it.
    proxy: {
      '/api': {
        target: process.env.API_PROXY_TARGET ?? 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
});
