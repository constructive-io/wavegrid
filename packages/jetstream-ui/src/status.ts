import type { JetstreamPlugStatus, JetstreamStatusMessage } from '@wavegrid/jetstream';

function number(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

export function parseJetstreamStatus(message: Record<string, unknown>): JetstreamStatusMessage | undefined {
  if (message.type !== 'jetstream_status' || !Array.isArray(message.plugs)) return;
  const plugs: JetstreamPlugStatus[] = [];
  for (const plug of message.plugs) {
    if (!plug || typeof plug !== 'object') return;
    const { id, label, on, online, busy, transport, version, watts, volts, amps, kWh } = plug;
    if (typeof id !== 'string' || typeof label !== 'string' || (on !== null && typeof on !== 'boolean') ||
        typeof online !== 'boolean' || typeof busy !== 'boolean' || (transport !== 'tasmota' && transport !== 'tuya')) return;
    plugs.push({ id, label, on, online, busy, transport, version: version === '3.3' || version === '3.4' ? version : undefined,
      watts: number(watts), volts: number(volts), amps: number(amps), kWh: number(kWh) });
  }
  return { type: 'jetstream_status', plugs };
}

export type { JetstreamStatusMessage };
