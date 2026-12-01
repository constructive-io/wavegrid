import type { IncomingMessage, ServerResponse } from 'node:http';

import type { RadarService } from './service';

export function createRadarMiddleware(service: RadarService) {
  return async (
    req: IncomingMessage,
    res: ServerResponse,
    next?: () => void
  ) => {
    if (req.url?.split('?')[0] !== '/api/radar') {
      if (next) next();
      else {
        res.statusCode = 404;
        res.end();
      }
      return;
    }
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    const send = (code: number, value: unknown) => {
      res.statusCode = code;
      res.end(JSON.stringify(value));
    };
    // This middleware runs before Vite's own host check. Enforce the local
    // boundary here too, including reads, to prevent DNS rebinding.
    let localHost = false;
    try {
      const host = new URL(`http://${req.headers.host ?? ''}`);
      localHost = ['localhost', '127.0.0.1', '[::1]'].includes(host.hostname) &&
        !host.username && !host.password;
    } catch { /* Invalid/missing Host is rejected below. */ }
    if (!localHost) return send(403, { error: 'Local hosts only' });
    if (req.method === 'GET') return send(200, service.state());
    if (req.method !== 'POST') return send(405, { error: 'Use GET or POST' });
    // Local-only tool: reject cross-site writes and require JSON (no form posts).
    if (
      req.headers.origin &&
      req.headers.origin !== `http://${req.headers.host}` &&
      req.headers.origin !== `https://${req.headers.host}`
    ) {
      return send(403, { error: 'Cross-origin writes are not allowed' });
    }
    if (!req.headers['content-type']?.startsWith('application/json'))
      return send(415, { error: 'JSON required' });
    try {
      let body = '';
      for await (const chunk of req) {
        body += chunk;
        if (Buffer.byteLength(body) > 8192)
          return send(413, { error: 'Request too large' });
      }
      return send(200, await service.control(JSON.parse(body)));
    } catch (error) {
      return send(400, {
        error:
          error instanceof SyntaxError
            ? 'Invalid JSON'
            : error instanceof Error
              ? error.message
              : 'Invalid request'
      });
    }
  };
}
