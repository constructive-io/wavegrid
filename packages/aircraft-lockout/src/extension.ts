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
): BrainExtensionRegistration<Store> & { setMonitoring(enabled: boolean, initialPolicy?: unknown): void } {
  let setMonitoring: ((enabled: boolean, initialPolicy?: unknown) => void) | undefined;
  return {
    setMonitoring: (enabled, initialPolicy) => setMonitoring?.(enabled, initialPolicy),
    enabled: true,
    extension: {
      id: 'aircraft-lockout',
      setup(ctx) {
        let enabled = aircraftLockoutRequired(value);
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
        const newMonitor = () => new AircraftMonitor(config ? { ...config, enabled: true } : validateAircraftLockout({
          site: { lat: 0, lon: 0 }, radiusNm: 1, providers: []
        }), clock, writeAudit, run);
        let machine = enabled ? newMonitor() : undefined;
        let configuredMode = config ? aircraftMode(config) : undefined;
        const policy = liveAircraftPolicyId(value);
        const interlock = policy && config ? createInterlock?.(policy, config, writeAudit) : undefined;
        const initialStatus = (): AircraftLiveStatus => ({
          reason: enabled ? 'feed-unavailable' : policy ? 'monitoring-paused' : 'disabled',
          airspace: enabled || policy ? 'UNKNOWN' : 'DISABLED',
          inhibited: !!policy, mode: policy && config ? aircraftMode(config) : 'WARNING_ONLY',
          configuredMode, configurationError, radiusNm: config?.radiusNm,
          warningFlash: config?.warningFlash, proximityAlertsDisabled: config?.proximitySeverity === 'none'
        });
        let current = initialStatus();
        let heartbeat: ReturnType<typeof setInterval> | undefined;
        let previous: string | undefined;
        let stopped = false;
        let generation = 0;
        const timers = new Set<ReturnType<typeof setTimeout>>();
        const requests = new Set<AbortController>();
        const publish = (assessment = enabled ? machine?.assess() : undefined) => {
          if (stopped) return;
          const inhibited = !!policy && (!interlock || interlock.assess(assessment ?? current));
          current = { ...current, ...assessment, inhibited, auditUnavailable };
          const signature = JSON.stringify([current.reason, current.airspace, current.source, current.providers,
            current.missingTrackIds, current.warning, current.auditUnavailable, current.inhibited, current.insideProtectedRadius]);
          if (signature !== previous) {
            previous = signature;
            onTransition(current);
            ctx.publish('operator', { type: 'aircraft_lockout', ...current });
          }
        };
        const startPolling = () => {
          const activeGeneration = generation;
          const active = () => !stopped && generation === activeGeneration;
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
              if (!active()) return;
              const startedAt = clock();
              const request = new AbortController();
              requests.add(request);
              const timeout = setTimeout(() => request.abort(), Math.min(settings.pollIntervalMs, 5000));
              let delay = settings.pollIntervalMs;
              try {
                const radius = Math.min(250, Math.max(settings.warningRadiusNm + 5,
                  settings.radiusNm + (settings.lookaheadSec + settings.maxPositionAgeMs / 1000) * 1500 / 3600));
                const snapshot = await fetchSnapshot(settings.site, radius, request.signal);
                if (!active()) return;
                if (request.signal.aborted) throw new Error('Poll timed out');
                publish(state.observe(entry.id, snapshot));
                failures = 0;
              } catch (error) {
                if (!active()) return;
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
        };
        const stopPolling = () => {
          generation++;
          clearInterval(heartbeat);
          for (const timer of timers) clearTimeout(timer);
          timers.clear();
          for (const request of requests) request.abort();
          requests.clear();
        };
        setMonitoring = (next, initialPolicy) => {
          if (stopped || enabled === next) return;
          if (next && !config && initialPolicy !== undefined) {
            config = validateAircraftLockout(initialPolicy);
            configurationError = undefined;
            configuredMode = aircraftMode(config);
          }
          stopPolling();
          enabled = next;
          if (enabled) machine ??= newMonitor();
          else machine?.resetFeedObservations();
          current = initialStatus();
          writeAudit({ type: 'configuration', atMs: clock(), action: 'monitoring-changed', enabled });
          publish();
          if (enabled) startPolling();
        };
        return {
          start() {
            if (value !== undefined) {
              writeAudit({ type: 'configuration', atMs: clock(), action: 'activated', config, configurationError,
                effectiveMode: current.mode, configuredMode });
            }
            startPolling();
          },
          stop() {
            stopped = true;
            stopPolling();
          },
          onConnect: ({ principal }) => principal
            ? [{ type: 'aircraft_lockout', ...current }]
            : [],
          onOperatorMessage(message, connection) {
            if (message.type === 'aircraft_manual_blackout') {
              const status = enabled ? machine?.assess() : undefined;
              const actor = connection?.principal?.sub;
              if (!stopped && interlock && status && actor && typeof message.inhibited === 'boolean') {
                interlock.setSuspended(message.inhibited, actor, status);
                publish(status);
              }
              return true;
            }
            if (message.type !== 'aircraft_acknowledge' && message.type !== 'aircraft_false_positive') return false;
            const actor = connection?.principal?.sub;
            if (enabled && machine && typeof message.warningId === 'string' && message.warningId.length <= 96) {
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
          inhibitOutput: () => { if (policy) publish(); return !!policy && current.inhibited; },
          onReceiverMessage: (message: BrainMessage, connection: BrainConnection) => {
            if (stopped || !interlock || !machine) return;
            const assessment = enabled ? machine.assess() : current;
            publish(assessment);
            return interlock.request(message, connection, assessment);
          }
        };
      }
    }
  };
}
