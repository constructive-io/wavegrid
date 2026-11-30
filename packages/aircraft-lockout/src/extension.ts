import { createHash } from 'node:crypto';

import type { BrainConnection, BrainExtensionRegistration } from '@wavegrid/extensions';
import { AIRCRAFT_PERMIT_MS, AIRCRAFT_PERMIT_POLL_MS, AIRCRAFT_PERMIT_REVOKE, isAircraftPermitRequest, type PermitSigner } from '@wavegrid/lockout-permits';

import { type AircraftLockoutConfig, aircraftLockoutRequired, isRecord, validateAircraftLockout } from './config';
import { AircraftLockout, type LockoutStatus } from './decision';
import { type AircraftSecrets, createProvider, ProviderRateLimit } from './providers';

const HEARTBEAT_MS = 250;
const PERMIT_REQUEST_REFILL_MS = AIRCRAFT_PERMIT_POLL_MS / 2;
const PERMIT_REQUEST_BURST_WINDOW_MS = AIRCRAFT_PERMIT_POLL_MS * 2;
const PERMIT_REQUEST_CAPACITY = Math.ceil(PERMIT_REQUEST_BURST_WINDOW_MS / PERMIT_REQUEST_REFILL_MS);

export function aircraftPolicyId(value: unknown): string {
  try {
    return createHash('sha256').update(JSON.stringify(validateAircraftLockout(value))).digest('hex');
  } catch {
    return 'invalid';
  }
}

export function aircraftExtension<Store>(
  value: unknown,
  onTransition: (status: LockoutStatus) => void,
  { readSecrets = () => ({}), clock = Date.now, signPermit }: {
    readSecrets?: () => AircraftSecrets;
    clock?: () => number;
    signPermit?: PermitSigner;
  } = {}
): BrainExtensionRegistration<Store> {
  return {
    enabled: true,
    extension: {
      id: 'aircraft-lockout',
      setup(ctx) {
        const enabled = aircraftLockoutRequired(value);
        let config: AircraftLockoutConfig | undefined;
        if (enabled) {
          try { config = validateAircraftLockout(value); } catch { /* Invalid policy remains inhibited. */ }
        }
        const machine = config && new AircraftLockout(config, clock);
        const policy = aircraftPolicyId(value);
        const status = (): LockoutStatus => machine?.status() ??
          (enabled ? { reason: 'feed-unavailable', inhibited: true } : { reason: 'disabled', inhibited: false });
        let heartbeat: ReturnType<typeof setInterval> | undefined;
        let previous: string | undefined;
        let wasInhibited = false;
        let stopped = false;
        const timers = new Set<ReturnType<typeof setTimeout>>();
        const requests = new Set<AbortController>();
        const permitBudgets = new WeakMap<BrainConnection, { tokens: number; updatedAt: number }>();
        const publish = (current = status()) => {
          if (stopped) return;
          if (current.inhibited && !wasInhibited) ctx.publish('receiver', AIRCRAFT_PERMIT_REVOKE);
          wasInhibited = current.inhibited;
          const signature = JSON.stringify([current.reason, current.source, current.providers]);
          if (signature !== previous) {
            previous = signature;
            onTransition(current);
            ctx.publish('operator', { type: 'aircraft_lockout', ...current });
          }
        };
        return {
          start() {
            if (!enabled) return;
            const secrets = readSecrets();
            const sources = config?.providers.flatMap(provider => {
              const fetchSnapshot = createProvider(provider, secrets, fetch, clock);
              if (!fetchSnapshot) machine?.markMissingCredentials(provider.id);
              return fetchSnapshot ? [{ provider, fetchSnapshot }] : [];
            }) ?? [];
            publish();
            heartbeat = setInterval(publish, HEARTBEAT_MS);
            if (!config || !machine) return;
            const settings = config;
            const state = machine;
            for (const { provider: entry, fetchSnapshot } of sources) {
              let failures = 0;
              const poll = async () => {
                if (stopped) return;
                const startedAt = clock();
                const request = new AbortController();
                requests.add(request);
                const timeout = setTimeout(() => request.abort(), Math.min(settings.pollIntervalMs, 5000));
                let delay = settings.pollIntervalMs;
                try {
                  const radius = settings.lookaheadSec ? 250 : settings.radiusNm;
                  const snapshot = await fetchSnapshot(settings.site, radius, request.signal);
                  if (stopped) return;
                  if (request.signal.aborted) throw new Error('Poll timed out');
                  state.update(entry.id, snapshot);
                  failures = 0;
                } catch (error) {
                  if (stopped) return;
                  state.update(entry.id, null);
                  failures++;
                  delay = Math.max(delay, Math.min(60_000, settings.pollIntervalMs * 2 ** Math.min(failures, 8)));
                  if (error instanceof ProviderRateLimit) delay = Math.max(delay, error.retryAtMs - startedAt);
                } finally {
                  clearTimeout(timeout);
                  requests.delete(request);
                }
                publish();
                const timer = setTimeout(() => { timers.delete(timer); void poll(); },
                  Math.min(2_147_483_647, Math.max(0, delay - (clock() - startedAt))));
                timers.add(timer);
              };
              void poll();
            }
          },
          stop() {
            stopped = true;
            clearInterval(heartbeat);
            for (const timer of timers) clearTimeout(timer);
            timers.clear();
            for (const request of requests) request.abort();
          },
          onConnect: ({ principal }) => principal
            ? [{ type: 'aircraft_lockout', ...status() }]
            : [],
          onReceiverMessage(message, connection) {
            if (stopped || !enabled || !isAircraftPermitRequest(message, policy)) return;
            const now = performance.now();
            const budget = permitBudgets.get(connection);
            const tokens = budget
              ? Math.min(PERMIT_REQUEST_CAPACITY, budget.tokens + (now - budget.updatedAt) / PERMIT_REQUEST_REFILL_MS)
              : PERMIT_REQUEST_CAPACITY;
            if (tokens < 1) return;
            permitBudgets.set(connection, { tokens: tokens - 1, updatedAt: now });
            const current = status();
            publish(current);
            const remaining = config && !current.inhibited && current.lastSnapshotAtMs !== undefined
              ? current.lastSnapshotAtMs + config.maxSnapshotAgeMs - clock() : 0;
            const ttlMs = Math.max(0, Math.min(AIRCRAFT_PERMIT_MS, remaining));
            if (ttlMs <= 0 || !signPermit) return AIRCRAFT_PERMIT_REVOKE;
            return { ...signPermit({ policy, challenge: message.challenge, allowed: true, ttlMs }) };
          },
          projectState: state => ({ ...state, aircraftLockout: status() }),
          onOperatorMessage(message) {
            if (message.type !== 'aircraft_manual_blackout') return false;
            if (machine && isRecord(message) && typeof message.inhibited === 'boolean') {
              machine.setManual(message.inhibited);
              publish();
            }
            return true;
          },
          inhibitOutput: () => status().inhibited
        };
      }
    }
  };
}
