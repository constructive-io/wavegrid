import type { PaintMessage } from '@wavegrid/tablet-controller';

import { StateController } from './StateController';

const SESSION_REVOKED = 4001;

export function liveSocketUrl(origin: string, token: string): string {
  const url = new URL('/wavegrid-state', origin);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  url.searchParams.set('token', token);
  return url.toString();
}

/**
 * Connects to the Simulator WebSocket and feeds state updates
 * to the StateController. Auto-reconnects on disconnect.
 */
export class MessageReceiver {
  private ws: WebSocket | null = null;
  private url: string;
  private controller: StateController;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private _connected = false;

  constructor(url: string, controller: StateController, private onSessionEnded?: () => void) {
    this.url = url;
    this.controller = controller;
  }

  get connected(): boolean {
    return this._connected;
  }

  sendPaint(message: PaintMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ ...message, tablet: true }));
  }

  connect(): void {
    if (this.ws) return;
    try {
      this.ws = new WebSocket(this.url);
    } catch {
      this.scheduleReconnect();
      return;
    }

    this.ws.onopen = () => {
      this._connected = true;
    };

    this.ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        this.controller.handleMessage(msg);
      } catch { /* ignore malformed */ }
    };

    this.ws.onclose = (event) => {
      this._connected = false;
      this.controller.clearLiveConnection();
      this.ws = null;
      if (event.code === SESSION_REVOKED) this.onSessionEnded?.();
      else this.scheduleReconnect();
    };

    this.ws.onerror = () => {
      this.ws?.close();
    };
  }

  disconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.onmessage = null;
      this.ws.close();
      this.ws = null;
    }
    this._connected = false;
    this.controller.clearLiveConnection();
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, 2000);
  }
}
