import { finite, type JetstreamStatus, type JetstreamTransport, record } from './plug.js';

export function tasmotaOrigin(host: string): URL {
  const address = host.trim();
  const url = new URL(address.includes('://') ? address : `http://${address}`);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) throw new Error('Invalid Tasmota host');
  return url;
}

export class TasmotaHttpTransport implements JetstreamTransport {
  private readonly origin: URL;

  constructor(host: string, private readonly timeoutMs = 4000, private readonly request = globalThis.fetch) {
    this.origin = tasmotaOrigin(host);
  }

  async read(): Promise<JetstreamStatus> {
    return this.status(await this.command('Status 0'));
  }

  async set(on: boolean): Promise<JetstreamStatus> {
    return this.switch(on ? 'On' : 'Off');
  }

  async toggle(): Promise<JetstreamStatus> {
    return this.switch('Toggle');
  }

  private async switch(action: 'On' | 'Off' | 'Toggle'): Promise<JetstreamStatus> {
    await this.command(`Power ${action}`);
    return this.read();
  }

  private async command(command: string): Promise<Record<string, unknown>> {
    const url = new URL('/cm', this.origin);
    url.searchParams.set('cmnd', command);
    const response = await this.request(url, { signal: AbortSignal.timeout(this.timeoutMs), redirect: 'error' });
    if (!response.ok) throw new Error('Tasmota HTTP request failed');
    return record(await response.json());
  }

  private status(data: Record<string, unknown>): JetstreamStatus {
    // Status.Power is the relay bitmask: older firmware emits a number, newer firmware a binary string.
    const power = record(data.Status).Power;
    const state = record(data.StatusSTS);
    const relay = state.POWER ?? state.POWER1;
    const on = typeof power === 'number' && Number.isSafeInteger(power) && power >= 0 ? power % 2 === 1 :
      typeof power === 'string' && /^[01]+$/.test(power) ? power.endsWith('1') :
        relay === 'ON' ? true : relay === 'OFF' ? false : undefined;
    if (on === undefined) throw new Error('Tasmota response missing relay state');
    const energy = record(record(data.StatusSNS).ENERGY);
    return { on, watts: finite(energy.Power), volts: finite(energy.Voltage),
      amps: finite(energy.Current), kWh: finite(energy.Total) };
  }
}
