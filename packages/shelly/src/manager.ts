import type { ShellyConfig, ShellyGeneration, ShellyPlugConfig } from '@wavegrid/layout';

import { ShellyClient, shellyOrigin, type ShellySwitchStatus } from './client.js';

export interface ShellyPlugStatus {
  id: string;
  label: string;
  online: boolean;
  on: boolean | null;
  busy: boolean;
  group?: string;
  generation?: ShellyGeneration;
}

export type ShellyAction = { action: 'refresh' | 'toggle' } | { action: 'set'; on: boolean; toggleAfter?: number };

export type ShellyOperation = { on?: boolean; toggleAfter?: number };
/** Notify on dispatch of the write, not when its status response arrives. */
export type ShellyExecutor = (id: string, operation: ShellyOperation, onIssued?: () => void) => Promise<ShellySwitchStatus>;

type Entry = { status: ShellyPlugStatus; reading?: Promise<void>; writing?: Promise<void> };
type RunOptions = { waitForWrite?: boolean; signal?: AbortSignal; onIssued?: () => void };

export function parseShellyConfig(value: unknown): ShellyConfig {
  if (value === undefined) return { plugs: [] };
  if (!value || typeof value !== 'object' || !('plugs' in value) || !Array.isArray(value.plugs)) {
    throw new Error('shelly.plugs must be an array');
  }
  const { via, receiverId } = value as ShellyConfig;
  if ((via !== undefined && via !== 'direct' && via !== 'receiver') ||
      (via === 'receiver' && (typeof receiverId !== 'string' || !receiverId.trim()))) {
    throw new Error('shelly.via must be direct or receiver (requires receiverId)');
  }
  const ids = new Set<string>();
  const plugs = value.plugs.map((plug: Partial<ShellyPlugConfig>, index) => {
    const fail = () => new Error(`Invalid shelly.plugs[${index}]`);
    if (!plug || typeof plug !== 'object') throw fail();
    const { id, label, host, channel, enabled, generation, group, order } = plug;
    if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/i.test(id) || ids.has(id) ||
        typeof label !== 'string' || !label.trim() || typeof host !== 'string' ||
        !Number.isSafeInteger(channel) || channel < 0 || typeof enabled !== 'boolean' ||
        (generation !== undefined && ![1, 2, 3, 'auto'].includes(generation)) ||
        (group !== undefined && (typeof group !== 'string' || !group.trim())) ||
        (order !== undefined && !Number.isSafeInteger(order))) throw fail();
    try { shellyOrigin(host); } catch { throw fail(); }
    ids.add(id);
    return { id, label, host, channel, enabled, generation, group, order };
  });
  return { plugs, via, receiverId };
}

export interface ShellyPlugManagerOptions {
  execute?: ShellyExecutor;
  readPassword?: (id: string) => string | undefined;
  onChange?: (plugs: ShellyPlugStatus[]) => void;
  pollMs?: number;
  timeoutMs?: number;
}

export function directShellyExecutor(plugs: readonly ShellyPlugConfig[], options: Pick<ShellyPlugManagerOptions, 'readPassword' | 'timeoutMs'> = {}): ShellyExecutor {
  const clients = new Map(plugs.filter(plug => plug.enabled).map(plug => [plug.id, new ShellyClient({
    ...plug, readPassword: () => options.readPassword?.(plug.id), timeoutMs: options.timeoutMs
  })]));
  return async (id, operation, onIssued) => {
    const client = clients.get(id);
    if (!client) throw new Error('Unknown or disabled Shelly plug');
    return operation.on === undefined ? client.getStatus() : client.set(operation.on, operation.toggleAfter, onIssued);
  };
}

export class ShellyPlugManager {
  private readonly entries = new Map<string, Entry>();
  private timer?: ReturnType<typeof setInterval>;
  private stopped = false;
  private readonly execute: ShellyExecutor;

  constructor(plugs: readonly ShellyPlugConfig[], private readonly options: ShellyPlugManagerOptions = {}) {
    this.execute = options.execute ?? directShellyExecutor(plugs, options);
    for (const plug of plugs) {
      if (!plug.enabled) continue;
      this.entries.set(plug.id, {
        status: { id: plug.id, label: plug.label, group: plug.group, online: false, on: null, busy: false }
      });
    }
  }

  snapshot(): ShellyPlugStatus[] {
    return [...this.entries.values()].map(({ status }) => ({ ...status }));
  }

  start(): void {
    if (this.stopped || this.timer || !this.entries.size) return;
    const poll = () => {
      for (const id of this.entries.keys()) void this.run(id, { action: 'refresh' });
    };
    poll();
    this.timer = setInterval(poll, this.options.pollMs ?? 5000);
    this.timer.unref();
  }

  stop(): void {
    this.stopped = true;
    clearInterval(this.timer);
  }

  async run(id: string, command: ShellyAction, options: RunOptions = {}): Promise<void> {
    const { waitForWrite, signal, onIssued } = options;
    const entry = this.entries.get(id);
    if (this.stopped || signal?.aborted || !entry) return;
    if (command.action === 'refresh') {
      if (entry.writing) return entry.writing;
      return entry.reading ??= this.update(entry, () => this.execute(id, {})).finally(() => { entry.reading = undefined; });
    }
    if (entry.writing) {
      if (!waitForWrite) return entry.writing;
      await entry.writing;
      return this.run(id, command, options);
    }
    entry.writing = this.update(entry, async () => {
      await entry.reading;
      if (this.stopped || signal?.aborted) return;
      const on = command.action === 'set' ? command.on : !(await this.execute(id, {})).on;
      if (this.stopped || signal?.aborted) return;
      const operation = { on, toggleAfter: command.action === 'set' ? command.toggleAfter : undefined };
      return onIssued ? this.execute(id, operation, onIssued) : this.execute(id, operation);
    }).finally(() => {
      entry.writing = undefined;
      this.publish(entry, { busy: false });
    });
    this.publish(entry, { busy: true });
    return entry.writing;
  }

  private async update(entry: Entry, fetchStatus: () => Promise<ShellySwitchStatus | undefined>): Promise<void> {
    let status: ShellySwitchStatus | undefined;
    try {
      status = await fetchStatus();
    } catch {
      this.publish(entry, { online: false, on: null });
      return;
    }
    if (status) this.publish(entry, { online: true, ...status });
  }

  private publish(entry: Entry, patch: Partial<ShellyPlugStatus>): void {
    if (this.stopped || Object.entries(patch).every(([key, value]) => entry.status[key as keyof ShellyPlugStatus] === value)) return;
    entry.status = { ...entry.status, ...patch };
    this.options.onChange?.(this.snapshot());
  }
}
