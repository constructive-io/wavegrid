import type { JetstreamPlugConfig } from '@wavegrid/layout';

import { JetstreamPlug, type JetstreamStatus } from './plug.js';
import { TasmotaHttpTransport } from './tasmota.js';
import { TuyaLanTransport } from './tuya.js';

export type JetstreamAction = { action: 'refresh' | 'toggle' } | { action: 'set'; on: boolean };
export type JetstreamExecutor = (id: string, operation: JetstreamAction) => Promise<JetstreamStatus>;

export interface JetstreamPlugStatus extends Omit<JetstreamStatus, 'on'> {
  id: string;
  label: string;
  on: boolean | null;
  online: boolean;
  busy: boolean;
  transport: 'tasmota' | 'tuya';
  version?: '3.3' | '3.4';
}

export function directJetstreamExecutor(plugs: readonly JetstreamPlugConfig[], readKey?: (id: string) => string | undefined): JetstreamExecutor {
  const clients = new Map(plugs.filter(plug => plug.enabled).map(plug => [
    plug.id, new JetstreamPlug(plug.transport === 'tuya' ?
      new TuyaLanTransport({ ...plug, readKey: () => readKey?.(plug.id) }) : new TasmotaHttpTransport(plug.host))
  ]));
  return (id, operation) => {
    const client = clients.get(id);
    if (!client) return Promise.reject(new Error('Unknown or disabled Jetstream plug'));
    if (operation.action === 'set') return client.set(operation.on);
    return operation.action === 'toggle' ? client.toggle() : client.getStatus();
  };
}

type Entry = { status: JetstreamPlugStatus; reading?: Promise<void>; writing?: Promise<void> };

export class JetstreamManager {
  private readonly entries = new Map<string, Entry>();
  private timer?: ReturnType<typeof setInterval>;
  private stopped = false;

  constructor(plugs: readonly JetstreamPlugConfig[], private readonly execute: JetstreamExecutor,
    private readonly onChange: () => void, private readonly pollMs = 5000) {
    for (const plug of plugs) {
      if (!plug.enabled) continue;
      this.entries.set(plug.id, { status: {
        id: plug.id, label: plug.label, transport: plug.transport ?? 'tasmota',
        version: plug.transport === 'tuya' ? plug.version ?? '3.3' : undefined,
        on: null, online: false, busy: false
      } });
    }
  }

  snapshot(): JetstreamPlugStatus[] {
    return [...this.entries.values()].map(({ status }) => ({ ...status }));
  }

  start(): void {
    if (this.stopped || this.timer || !this.entries.size) return;
    const poll = () => { for (const id of this.entries.keys()) void this.run(id, { action: 'refresh' }); };
    poll();
    this.timer = setInterval(poll, this.pollMs);
    this.timer.unref();
  }

  stop(): void {
    this.stopped = true;
    clearInterval(this.timer);
  }

  async run(id: string, operation: JetstreamAction): Promise<void> {
    const entry = this.entries.get(id);
    if (this.stopped || !entry) return;
    if (entry.writing) return entry.writing;
    if (operation.action === 'refresh') {
      return entry.reading ??= this.update(entry, operation).finally(() => { entry.reading = undefined; });
    }
    entry.writing = (async () => {
      await entry.reading;
      if (!this.stopped) await this.update(entry, operation);
    })().finally(() => {
      entry.writing = undefined;
      this.publish(entry, { busy: false });
    });
    this.publish(entry, { busy: true });
    return entry.writing;
  }

  private async update(entry: Entry, operation: JetstreamAction): Promise<void> {
    try {
      const { on, watts, volts, amps, kWh } = await this.execute(entry.status.id, operation);
      this.publish(entry, { online: true, on, watts, volts, amps, kWh });
    } catch {
      this.publish(entry, { online: false, on: null, watts: undefined, volts: undefined, amps: undefined, kWh: undefined });
    }
  }

  private publish(entry: Entry, patch: Partial<JetstreamPlugStatus>): void {
    if (this.stopped || Object.entries(patch).every(([key, value]) => entry.status[key as keyof JetstreamPlugStatus] === value)) return;
    entry.status = { ...entry.status, ...patch };
    this.onChange();
  }
}
