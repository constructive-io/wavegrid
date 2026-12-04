import { randomUUID } from 'node:crypto';

import type { ShellySwitchStatus } from './client.js';
import type { ShellyExecutor, ShellyOperation } from './manager.js';

type Message = Record<string, unknown>;
type Pending = { finish: (status?: ShellySwitchStatus) => void; onIssued?: () => void };

function operation(packet: Message): ShellyOperation | undefined {
  const { on, toggleAfter } = packet;
  if (on !== undefined && typeof on !== 'boolean') return;
  if (toggleAfter !== undefined && (on === undefined || typeof toggleAfter !== 'number' ||
      !Number.isFinite(toggleAfter) || toggleAfter <= 0)) return;
  return { on: on as boolean | undefined, toggleAfter: toggleAfter as number | undefined };
}

export function receiverShellyExecutor(
  receiverId: string, send: (id: string, packet: Message) => boolean, timeoutMs = 12000
) {
  const pending = new Map<string, Pending>();
  const execute: ShellyExecutor = (id, operation, onIssued) => new Promise((resolve, reject) => {
    const requestId = randomUUID();
    const timeout = setTimeout(() => finish(), timeoutMs);
    timeout.unref();
    function finish(status?: ShellySwitchStatus) {
      clearTimeout(timeout);
      pending.delete(requestId);
      if (status) resolve(status);
      else reject(new Error('Shelly receiver unavailable or device operation failed'));
    }
    pending.set(requestId, { finish, onIssued });
    if (!send(receiverId, { type: 'shelly_execute', requestId, id, ...operation, ...(onIssued && { notifyIssued: true }) })) finish();
  });
  return {
    execute,
    receive(packet: Message, deviceId?: string) {
      if (deviceId !== receiverId || typeof packet.requestId !== 'string') return;
      const job = pending.get(packet.requestId);
      if (!job) return;
      if (packet.type === 'shelly_issued') {
        job.onIssued?.();
        job.onIssued = undefined;
        return;
      }
      if (packet.type !== 'shelly_result') return;
      const { generation, on } = packet;
      const status: ShellySwitchStatus | undefined = typeof on === 'boolean' && (generation === 1 || generation === 2 || generation === 3) ?
        { on, generation } : undefined;
      job.finish(status);
    },
    stop() {
      for (const job of pending.values()) job.finish();
    }
  };
}

export function createShellyReceiverHandler(execute: ShellyExecutor, send: (message: Message) => void) {
  const active = new Map<string, Promise<void>>();
  return function handle(packet: Message): Promise<void> | undefined {
    if (packet.type !== 'shelly_execute' ||
        typeof packet.requestId !== 'string' || typeof packet.id !== 'string') return;
    const { requestId, id } = packet;
    const op = operation(packet);
    if (!op) return;
    const job = (async () => {
      await active.get(id);
      let status: ShellySwitchStatus | undefined;
      const onIssued = packet.notifyIssued === true && op.on !== undefined ?
        () => send({ type: 'shelly_issued', requestId }) : undefined;
      try { status = await execute(id, op, onIssued); } catch { /* no device or transport details go over the wire */ }
      send({ type: 'shelly_result', requestId, ...status });
    })().finally(() => {
      if (active.get(id) === job) active.delete(id);
    });
    active.set(id, job);
    return job;
  };
}
