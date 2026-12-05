import { randomUUID } from 'node:crypto';

import type { JetstreamAction, JetstreamExecutor } from './manager.js';
import { type JetstreamStatus, meterFields } from './plug.js';

type Message = Record<string, unknown>;

export function parseJetstreamAction(packet: Message): JetstreamAction | undefined {
  if (packet.action === 'refresh' || packet.action === 'toggle') return { action: packet.action };
  if (packet.action === 'set' && typeof packet.on === 'boolean') return { action: 'set', on: packet.on };
}

export function receiverJetstreamExecutor(receiverId: string, send: (id: string, packet: Message) => boolean, timeoutMs = 12000) {
  const pending = new Map<string, (status?: JetstreamStatus) => void>();
  const execute: JetstreamExecutor = (id, operation) => new Promise((resolve, reject) => {
    const requestId = randomUUID();
    const timer = setTimeout(() => finish(), timeoutMs);
    timer.unref();
    function finish(status?: JetstreamStatus) {
      clearTimeout(timer);
      pending.delete(requestId);
      if (status) resolve(status);
      else reject(new Error('Jetstream receiver unavailable or device operation failed'));
    }
    pending.set(requestId, finish);
    if (!send(receiverId, { type: 'jetstream_execute', requestId, id, ...operation })) finish();
  });

  return {
    execute,
    receive(packet: Message, deviceId?: string) {
      if (deviceId !== receiverId || packet.type !== 'jetstream_result' || typeof packet.requestId !== 'string') return;
      pending.get(packet.requestId)?.(typeof packet.on === 'boolean' ? { ...meterFields(packet), on: packet.on } : undefined);
    },
    stop() {
      for (const finish of pending.values()) finish();
    }
  };
}

export function createJetstreamReceiverHandler(execute: JetstreamExecutor, send: (packet: Message) => void) {
  const active = new Map<string, Promise<void>>();
  return function handle(packet: Message): Promise<void> | undefined {
    if (packet.type !== 'jetstream_execute' || typeof packet.requestId !== 'string' || typeof packet.id !== 'string') return;
    const { id, requestId } = packet;
    const operation = parseJetstreamAction(packet);
    if (!operation) return;
    const job = (async () => {
      await active.get(id);
      let status: JetstreamStatus | undefined;
      try { status = await execute(id, operation); } catch { /* no credentials or device errors over the wire */ }
      send({ type: 'jetstream_result', requestId, ...status });
    })().finally(() => { if (active.get(id) === job) active.delete(id); });
    active.set(id, job);
    return job;
  };
}
