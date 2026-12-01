import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

import { createRadarMiddleware } from './server/http';
import { RadarService } from './server/service';

function localRadar(env: NodeJS.ProcessEnv): Plugin {
  return {
    name: 'wavegrid-local-flight-radar',
    configureServer(server) {
      const service = new RadarService({ env });
      server.middlewares.use(createRadarMiddleware(service));
      server.httpServer?.once('close', () => service.dispose());
    },
    configurePreviewServer(server) {
      const service = new RadarService({ env });
      server.middlewares.use(createRadarMiddleware(service));
      server.httpServer.once('close', () => service.dispose());
    }
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    localRadar({ ...loadEnv(mode, process.cwd(), ''), ...process.env })
  ],
  // Only VITE_* variables are exposed by Vite. ADSB_LOL_API_KEY stays in Node.
  server: { host: '127.0.0.1', port: 3010, strictPort: true },
  preview: { host: '127.0.0.1', port: 3010, strictPort: true }
}));
