import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    include: ['@wavegrid/vim3d > @vim3d/parser']
  },
  server: { host: '127.0.0.1', port: 3011, strictPort: true }
});
