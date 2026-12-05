import type { JetstreamConfig } from '@wavegrid/layout';

import { record } from './plug.js';
import { tasmotaOrigin } from './tasmota.js';
import { validateTuyaHost } from './tuya.js';

export function parseJetstreamConfig(value: unknown): JetstreamConfig {
  if (value === undefined) return { plugs: [] };
  const { plugs, via, receiverId } = record(value);
  if (!Array.isArray(plugs)) throw new Error('jetstream.plugs must be an array');
  if ((via !== undefined && via !== 'direct' && via !== 'receiver') ||
      (via === 'receiver' && (typeof receiverId !== 'string' || !receiverId.trim()))) {
    throw new Error('jetstream.via must be direct or receiver (requires receiverId)');
  }
  const ids = new Set<string>();
  return {
    via: via === 'receiver' || via === 'direct' ? via : undefined,
    receiverId: typeof receiverId === 'string' ? receiverId : undefined,
    plugs: plugs.map((plug: unknown, index) => {
      const { id, label, host, enabled, transport = 'tasmota', deviceId, version, port } = record(plug);
      const invalid = () => new Error(`Invalid jetstream.plugs[${index}]`);
      if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/i.test(id) || ids.has(id) ||
          typeof label !== 'string' || !label.trim() || typeof host !== 'string' || typeof enabled !== 'boolean') {
        throw invalid();
      }
      ids.add(id);
      try {
        if (transport === 'tasmota') {
          tasmotaOrigin(host);
          return { id, label, host, enabled, transport };
        }
        if (transport === 'tuya' && typeof deviceId === 'string' && deviceId.trim() &&
            (version === undefined || version === '3.3' || version === '3.4') &&
            (port === undefined || (typeof port === 'number' && Number.isInteger(port) && port > 0 && port <= 65535))) {
          validateTuyaHost(host);
          return { id, label, host, enabled, transport, deviceId,
            version: version === '3.3' || version === '3.4' ? version : undefined,
            port: typeof port === 'number' ? port : undefined };
        }
      } catch {
        throw invalid();
      }
      throw invalid();
    })
  };
}
