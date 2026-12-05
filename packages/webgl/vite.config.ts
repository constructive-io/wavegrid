import { defineConfig } from 'vite';

const target = process.env.WAVEGRID_VIEWER_SERVER || 'http://127.0.0.1:3000';

export default defineConfig({
  root: '.',
  publicDir: 'public',
  optimizeDeps: {
    include: [
      '@wavegrid/vim3d > @vim3d/parser',
      '@vim3d/core',
      '@vim3d/core > @vim3d/parser',
      '@vim3d/threejs'
    ]
  },
  build: {
    outDir: 'dist',
    sourcemap: true
  },
  server: {
    port: 3004,
    proxy: {
      '^/wavegrid-api/(login|logout)$': {
        target,
        changeOrigin: true,
        rewrite: path => path.replace('/wavegrid-api/', '/api/')
      },
      '^/wavegrid-state(?:\\?|$)': {
        target,
        changeOrigin: true,
        ws: true,
        rewrite: path => path.replace('/wavegrid-state', '/')
      }
    }
  }
});
