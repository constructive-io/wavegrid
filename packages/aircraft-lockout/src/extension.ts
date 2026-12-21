import { randomUUID } from 'node:crypto';

import type { BrainConnection, BrainExtensionRegistration, BrainMessage } from '@wavegrid/extensions';

import { type AircraftLockoutConfig, aircraftLockoutRequired, aircraftMode, validateAircraftLockout } from './config';
import { type AircraftAudit, AircraftMonitor, type AircraftMonitorStatus } from './monitor';
import { liveAircraftPolicyId } from './permit-policy';
import { type AircraftSecrets, createProvider, ProviderRateLimit } from './providers';

const HEARTBEAT_MS = 250;

export interface AircraftLiveStatus extends AircraftMonitorStatus {
  radiusNm?: number;
  warningFlash?: AircraftLockoutConfig['warningFlash'];
  proximityAlertsDisabled?: boolean;
  configuredMode?: ReturnType<typeof aircraftMode>;
  mode: ReturnType<typeof aircraftMode>;
  configurationError?: string;
  auditUnavailable?: boolean;
}

export interface AircraftInterlock {
  assess(status: AircraftMonitorStatus): boolean;
  request(message: BrainMessage, connection: BrainConnection, status: AircraftMonitorStatus): BrainMessage | undefined;
  setSuspended(suspended: boolean, actor: string, status: AircraftMonitorStatus): void;
}

export function aircraftExtension<Store>(
  value: unknown,
  onTransition: (status: AircraftLiveStatus) => void,
  { readSecrets = () => ({}), clock = Date.now, audit = () => undefined, createInterlock }: {
    readSecrets?: () => AircraftSecrets;
    clock?: () => number;
    audit?: AircraftAudit;
    createInterlock?: (policy: string, config: AircraftLockoutConfig, audit: AircraftAudit) => AircraftInterlock;
  } = {}
): BrainExtensionRegistration<Store> {
  return {
    enabled: true,
    extension: {
      id: 'aircraft-lockout',
      setup(ctx) {
        const enabled = aircraftLockoutRequired(value);
        let config: AircraftLockoutConfig | undefined;
        let configurationError: string | undefined;
        if (value !== undefined) {
          try {
            config = validateAircraftLockout(value);
          } catch (error) {
            configurationError = error instanceof Error ? error.message : 'Invalid aircraft configuration';
          }
        }
        const run = randomUUID();
        let auditUnavailable = false;
        const writeAudit: AircraftAudit = event => {
          try { audit({ ...event, run }); } catch { auditUnavailable = true; }
        };
        // An invalid policy still produces an audible/visual unknown warning without starting any feeds.
        const machine = enabled ? new AircraftMonitor(config ?? validateAircraftLockout({
          site: { lat: 0, lon: 0 }, radiusNm: 1, providers: []
        }), clock, writeAudit, run) : undefined;
        const configuredMode = config ? aircraftMode(config) : undefined;
        const policy = liveAircraftPolicyId(value);
        const interlock = policy && config ? createInterlock?.(policy, config, writeAudit) : undefined;
        const mode = policy && config ? aircraftMode(config) : 'WARNING_ONLY';
        let current: AircraftLiveStatus = {
          reason: enabled ? 'feed-unavailable' : 'disabled', airspace: enabled ? 'UNKNOWN' : 'DISABLED',
          inhibited: !!policy, mode, configuredMode, configurationError, radiusNm: config?.radiusNm,
          warningFlash: config?.warningFlash, proximityAlertsDisabled: config?.proximitySeverity === 'none'
        };
        let heartbeat: ReturnType<typeof setInterval> | undefined;
        let previous: string | undefined;
        let stopped = false;
        const timers = new Set<ReturnType<typeof setTimeout>>();
        const requests = new Set<AbortController>();
        const publish = (assessment = machine?.assess()) => {
          if (stopped) return;
          const inhibited = !!policy && (!interlock || !assessment || interlock.assess(assessment));
          current = { ...current, ...assessment, inhibited, auditUnavailable };
          const signature = JSON.stringify([current.reason, current.airspace, current.source, current.providers,
            current.missingTrackIds, current.warning, current.auditUnavailable, current.inhibited, current.insideProtectedRadius]);
          if (signature !== previous) {
            previous = signature;
            onTransition(current);
            ctx.publish('operator', { type: 'aircraft_lockout', ...current });
          }
        };
        return {
          start() {
            if (value !== undefined) {
              writeAudit({ type: 'configuration', atMs: clock(), action: 'activated', config, configurationError,
                effectiveMode: mode, configuredMode });
            }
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
                  const radius = Math.min(250, Math.max(settings.warningRadiusNm + 5,
                    settings.radiusNm + (settings.lookaheadSec + settings.maxPositionAgeMs / 1000) * 1500 / 3600));
                  const snapshot = await fetchSnapshot(settings.site, radius, request.signal);
                  if (stopped) return;
                  if (request.signal.aborted) throw new Error('Poll timed out');
                  publish(state.observe(entry.id, snapshot));
                  failures = 0;
                } catch (error) {
                  if (stopped) return;
                  failures++;
                  const diagnostic = request.signal.aborted ? 'timeout' : error instanceof ProviderRateLimit ? 'rate-limited' : 'provider-error';
                  publish(state.observe(entry.id, null, diagnostic));
                  delay = Math.max(delay, Math.min(60_000, settings.pollIntervalMs * 2 ** Math.min(failures, 8)));
                  if (error instanceof ProviderRateLimit) delay = Math.max(delay, error.retryAtMs - startedAt);
                } finally {
                  clearTimeout(timeout);
                  requests.delete(request);
                }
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
            ? [{ type: 'aircraft_lockout', ...current }]
            : [],
          onOperatorMessage(message, connection) {
            if (message.type === 'aircraft_manual_blackout') {
              const status = machine?.assess();
              const actor = connection?.principal?.sub;
              if (!stopped && interlock && status && actor && typeof message.inhibited === 'boolean') {
                interlock.setSuspended(message.inhibited, actor, status);
                publish(status);
              }
              return true;
            }
            if (message.type !== 'aircraft_acknowledge' && message.type !== 'aircraft_false_positive') return false;
            const actor = connection?.principal?.sub;
            if (machine && typeof message.warningId === 'string' && message.warningId.length <= 96) {
              if (message.type === 'aircraft_acknowledge') {
                machine.act(actor, { type: 'acknowledge', warningId: message.warningId });
              } else if (typeof message.note === 'string' && message.note.length <= 500) {
                machine.act(actor, { type: 'false-positive', warningId: message.warningId, note: message.note });
              }
              publish();
            }
            return true;
          },
          projectState: state => ({ ...state, aircraftLockout: current }),
          projectSocketState: (state, { principal }) => principal ? state : { ...state, aircraftLockout: undefined },
          ...(policy ? {
            inhibitOutput: () => { publish(); return current.inhibited; },
            onReceiverMessage: (message: BrainMessage, connection: BrainConnection) => {
              if (stopped || !interlock || !machine) return;
              const assessment = machine.assess();
              publish(assessment);
              return interlock.request(message, connection, assessment);
            }
          } : {})
        };
      }
    }
  };
}
