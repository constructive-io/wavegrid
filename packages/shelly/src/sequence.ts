import { setTimeout as delay } from 'node:timers/promises';

import type { ShellyPlugConfig } from '@wavegrid/layout';

import type { ShellyPlugManager } from './manager.js';
import { SHELLY_TIMING } from './timing.js';

export type ShellyRun = 'burst' | 'wave' | 'stopping';
type Selection = { group?: string; ids?: readonly string[] };
type Sequence = Selection & { pulseSeconds: number } & (
  { action: 'burst' } | { action: 'wave'; stepSeconds: number; direction: 'forward' | 'reverse' }
);

export function parseShellySequence(packet: Record<string, unknown>): Sequence | undefined {
  const { action, group, ids } = packet;
  if ((action !== 'burst' && action !== 'wave') ||
      (group !== undefined && (typeof group !== 'string' || !group)) ||
      (ids !== undefined && (!Array.isArray(ids) || !ids.length || ids.some(id => typeof id !== 'string'))) ||
      (group !== undefined && ids !== undefined)) return;
  const pulseSeconds = seconds(packet.pulseSeconds, SHELLY_TIMING.pulseSeconds, SHELLY_TIMING.maxPulseSeconds);
  if (pulseSeconds === undefined) return;
  const selection = { group: group as string | undefined, ids: ids as string[] | undefined, pulseSeconds };
  if (action === 'burst') return { ...selection, action };
  const stepSeconds = seconds(packet.stepSeconds, SHELLY_TIMING.stepSeconds, SHELLY_TIMING.maxStepSeconds);
  const direction = packet.direction ?? 'forward';
  if (stepSeconds === undefined || (direction !== 'forward' && direction !== 'reverse')) return;
  return { ...selection, action, stepSeconds, direction };
}

function seconds(value: unknown, fallback: number, max: number): number | undefined {
  if (value === undefined) return fallback;
  if (typeof value === 'number' && Number.isFinite(value) && value >= SHELLY_TIMING.minSeconds && value <= max) return value;
}

export class ShellySequenceController {
  private readonly plugs: ShellyPlugConfig[];
  private active?: AbortController;
  private stopped = false;
  running: ShellyRun | null = null;

  constructor(plugs: readonly ShellyPlugConfig[], private readonly manager: ShellyPlugManager, private readonly publish: () => void) {
    this.plugs = plugs.filter(plug => plug.enabled);
  }

  async start(command: Sequence): Promise<void> {
    if (this.stopped || this.active) return;
    const ids = command.ids && new Set(command.ids);
    if (ids && [...ids].some(id => !this.plugs.some(plug => plug.id === id))) return;
    const selected = this.plugs.filter(plug => ids ? ids.has(plug.id) : command.group === undefined || plug.group === command.group);
    if (!selected.length) return;
    const steps = command.action === 'burst' ? [selected] : this.waveSteps(selected, command.direction);
    const run = new AbortController();
    const { signal } = run;
    this.active = run;
    this.running = command.action;
    const startedAt = performance.now();
    this.publish();
    try {
      let nextGroupStart: Promise<void> | undefined;
      await Promise.all(steps.flatMap((plugs, index) => {
        const ready = nextGroupStart;
        const groupIssued: Promise<void>[] = [];
        const pulses = plugs.map(async plug => {
          let onIssued!: () => void;
          const issued = new Promise<void>(resolve => { onIssued = resolve; });
          groupIssued.push(issued);
          try {
            if (ready) await ready;
            await this.manager.run(plug.id, { action: 'set', on: true, toggleAfter: command.pulseSeconds }, {
              waitForWrite: true, signal, onIssued: command.action === 'wave' ? onIssued : undefined
            });
          } finally {
            onIssued();
          }
          await delay(command.pulseSeconds * 1000, undefined, { signal });
          await this.manager.run(plug.id, { action: 'set', on: false }, { waitForWrite: true, signal });
        });
        if (command.action === 'wave' && index < steps.length - 1) {
          const { stepSeconds } = command;
          const groupStarted = ready ? ready.then(() => performance.now()) : Promise.resolve(startedAt);
          const nextSlot = groupStarted.then(at =>
            delay(Math.max(0, Math.ceil(at + stepSeconds * 1000 - performance.now())), undefined, { signal }));
          nextGroupStart = Promise.all([nextSlot, ...groupIssued]).then(() => {});
        }
        return pulses;
      }));
    } catch (error) {
      if (!signal.aborted) throw error;
    } finally {
      this.finish(run);
    }
  }

  async stopAll(): Promise<void> {
    if (this.stopped || this.running === 'stopping') return;
    this.active?.abort();
    const run = new AbortController();
    this.active = run;
    this.running = 'stopping';
    this.publish();
    try {
      await Promise.all(this.plugs.map(plug => this.manager.run(plug.id, { action: 'set', on: false }, {
        waitForWrite: true, signal: run.signal
      })));
    } finally {
      this.finish(run);
    }
  }

  stop(): void {
    this.stopped = true;
    this.active?.abort();
  }

  private finish(run: AbortController): void {
    if (this.active !== run || this.stopped) return;
    this.active = undefined;
    this.running = null;
    this.publish();
  }

  private waveSteps(plugs: ShellyPlugConfig[], direction: 'forward' | 'reverse'): ShellyPlugConfig[][] {
    const groups = new Map<string, ShellyPlugConfig[]>();
    for (const plug of plugs) {
      const key = plug.group === undefined ? `plug:${plug.id}` : `group:${plug.group}`;
      const group = groups.get(key);
      if (group) group.push(plug);
      else groups.set(key, [plug]);
    }
    const order = (step: ShellyPlugConfig[]) => Math.min(...step.map(plug => plug.order ?? Infinity));
    const steps = [...groups.values()].sort((a, b) => order(a) - order(b));
    return direction === 'reverse' ? steps.reverse() : steps;
  }
}
