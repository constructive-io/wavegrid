import { randomUUID } from 'node:crypto';

import type { BrainConnection, BrainExtensionRegistration, BrainMessage } from '@wavegrid/extensions';

import {
  type AircraftLockoutConfig, aircraftLockoutRequired, aircraftMode, resolveAircraftProviders, validateAircraftLockout
} from './config';
import type { ProviderHealth, ProviderStatus } from './decision';
import { type AircraftAudit, AircraftMonitor, type AircraftMonitorStatus } from './monitor';
import { liveAircraftPolicyId } from './permit-policy';
import {
  type AircraftSecrets, createProvider, type FetchAircraft, ProviderHttpError, ProviderRateLimit
} from './providers';
import {
  lowBudget, nextEpochDayBoundaryMs, pacedPollMs, pollDelayMs, projectUsage, reserveForLimit
} from './rate-limit';
import { type AircraftUsageStore, createFileUsageStore, createMemoryUsageStore } from './usage';

const HEARTBEAT_MS = 250;
const PROVIDER_LABEL: Record<string, string> = {
  readsb: 'local readsb',
  'adsb-lol': 'adsb.lol',
  'adsb-fi': 'adsb.fi',
  opensky: 'OpenSky'
};

export interface AircraftFeedUsageView {
  id: string;
  health: ProviderHealth;
  untilMs?: number;
  requestsToday: number;
  dailyLimit?: number;
  remaining?: number;
  resetAtMs?: number;
  pollIntervalMs: number;
  pacedPollIntervalMs?: number;
  budgetMode: 'off' | 'pace';
  projection?: string;
  budgetWarning?: string;
  active: boolean;
}

export interface AircraftLiveStatus extends AircraftMonitorStatus {
  radiusNm?: number;
  warningFlash?: AircraftLockoutConfig['warningFlash'];
  proximityAlertsDisabled?: boolean;
  configuredMode?: ReturnType<typeof aircraftMode>;
  mode: ReturnType<typeof aircraftMode>;
  configurationError?: string;
  auditUnavailable?: boolean;
  /** True when the operator paused all provider fetching. */
  feedPaused?: boolean;
  primaryProvider?: string;
  activeProvider?: string;
  failover?: {
    active: boolean;
    primary: string;
    backup: string;
    reason?: string;
    untilMs?: number;
  };
  feedUsage?: AircraftFeedUsageView[];
  budgetWarning?: string;
  feedNotice?: string;
}

export interface AircraftInterlock {
  assess(status: AircraftMonitorStatus): boolean;
  request(message: BrainMessage, connection: BrainConnection, status: AircraftMonitorStatus): BrainMessage | undefined;
  setSuspended(suspended: boolean, actor: string, status: AircraftMonitorStatus): void;
}

interface Source {
  provider: AircraftLockoutConfig['providers'][number];
  fetchSnapshot: FetchAircraft;
}

export function aircraftExtension<Store>(
  value: unknown,
  onTransition: (status: AircraftLiveStatus) => void,
  { readSecrets = () => ({}), clock = Date.now, audit = () => undefined, createInterlock, usageStore, random = Math.random, stateDir }: {
    readSecrets?: () => AircraftSecrets;
    clock?: () => number;
    audit?: AircraftAudit;
    createInterlock?: (policy: string, config: AircraftLockoutConfig, audit: AircraftAudit) => AircraftInterlock;
    usageStore?: AircraftUsageStore;
    random?: () => number;
    stateDir?: string;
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
        const usage = usageStore ?? (stateDir ? createFileUsageStore(stateDir) : createMemoryUsageStore());
        const effectiveConfig = (base: AircraftLockoutConfig): AircraftLockoutConfig => ({
          ...base, providers: resolveAircraftProviders(base)
        });
        // An invalid policy still produces an audible/visual unknown warning without starting any feeds.
        const newMonitor = (cfg?: AircraftLockoutConfig) => new AircraftMonitor(cfg ? { ...effectiveConfig(cfg), enabled: true }
          : validateAircraftLockout({ site: { lat: 0, lon: 0 }, radiusNm: 1, providers: [] }), clock, writeAudit, run);
        let machine = enabled && config ? newMonitor(config) : enabled ? newMonitor() : undefined;
        let configuredMode = config ? aircraftMode(config) : undefined;
        const policy = liveAircraftPolicyId(value);
        const interlock = policy && config ? createInterlock?.(policy, config, writeAudit) : undefined;
        const initialStatus = (): AircraftLiveStatus => ({
          reason: enabled ? 'feed-unavailable' : policy ? 'monitoring-paused' : 'disabled',
          airspace: enabled || policy ? 'UNKNOWN' : 'DISABLED',
          inhibited: !!policy, mode: policy && config ? aircraftMode(config) : 'WARNING_ONLY',
          configuredMode, configurationError, radiusNm: config?.radiusNm,
          warningFlash: config?.warningFlash, proximityAlertsDisabled: config?.proximitySeverity === 'none',
          feedPaused: !enabled && !!policy
        });
        let current = initialStatus();
        let heartbeat: ReturnType<typeof setInterval> | undefined;
        let previous: string | undefined;
        let stopped = false;
        let generation = 0;
        const timers = new Set<ReturnType<typeof setTimeout>>();
        const requests = new Set<AbortController>();

        // Failover / quota / usage runtime state
        const quotaUntil = new Map<string, number>();
        const rateLimitedUntil = new Map<string, number>();
        const lastHealth = new Map<string, ProviderHealth>();
        const pacedPoll = new Map<string, number>();
        const budgetWarnings = new Map<string, string>();
        let primaryHealthyStreak = 0;
        let backupIndex: number | undefined;
        let activeSourceIndex = 0;
        let failoverLogged = false;

        const providerLabel = (id: string) => PROVIDER_LABEL[id] ?? id;

        const enrichProviders = (status: AircraftMonitorStatus): ProviderStatus[] => {
          const now = clock();
          return (status.providers ?? []).map(provider => {
            const until = quotaUntil.get(provider.id);
            if (until !== undefined && until > now) {
              return { id: provider.id, health: 'quota-exhausted' as const, untilMs: until };
            }
            const limited = rateLimitedUntil.get(provider.id);
            if (limited !== undefined && limited > now) {
              return { id: provider.id, health: 'rate-limited' as const, untilMs: limited };
            }
            if (!enabled) return { id: provider.id, health: 'paused' as const };
            return provider;
          });
        };

        const buildFeedUsage = (settings: AircraftLockoutConfig, activeId?: string): AircraftFeedUsageView[] => {
          const now = clock();
          return resolveAircraftProviders(settings).map(provider => {
            const record = usage.snapshot(provider.id, now);
            const dailyLimit = record.limit ?? provider.dailyRequestLimit;
            const remaining = record.remaining ?? (dailyLimit !== undefined
              ? Math.max(0, dailyLimit - record.requests) : undefined);
            const resetAtMs = record.resetAtMs ?? nextEpochDayBoundaryMs(now);
            const pollMs = pacedPoll.get(provider.id) ?? settings.pollIntervalMs;
            const budgetMode = provider.budgetMode ?? 'off';
            const until = quotaUntil.get(provider.id) ?? rateLimitedUntil.get(provider.id);
            let health: ProviderHealth = lastHealth.get(provider.id)
              ?? (enabled ? 'starting' : 'paused');
            if (!enabled) health = 'paused';
            else if ((quotaUntil.get(provider.id) ?? 0) > now) health = 'quota-exhausted';
            else if ((rateLimitedUntil.get(provider.id) ?? 0) > now) health = 'rate-limited';
            const projection = dailyLimit !== undefined
              ? projectUsage(settings.pollIntervalMs, dailyLimit, record.requests, now, resetAtMs)
              : undefined;
            const warning = budgetWarnings.get(provider.id)
              ?? (projection?.overDailyLimit && budgetMode !== 'pace' ? projection.summary : undefined)
              ?? (lowBudget(remaining, dailyLimit)
                ? `Feed usage for ${providerLabel(provider.id)} is below 15% remaining`
                : undefined);
            return {
              id: provider.id,
              health,
              ...(until !== undefined && until > now ? { untilMs: until } : {}),
              requestsToday: record.requests,
              ...(dailyLimit !== undefined ? { dailyLimit } : {}),
              ...(remaining !== undefined ? { remaining } : {}),
              resetAtMs,
              pollIntervalMs: settings.pollIntervalMs,
              ...(budgetMode === 'pace' && pollMs !== settings.pollIntervalMs ? { pacedPollIntervalMs: pollMs } : {}),
              budgetMode,
              ...(projection ? { projection: projection.summary } : {}),
              ...(warning ? { budgetWarning: warning } : {}),
              active: provider.id === activeId
            };
          });
        };

        const feedNotice = (settings: AircraftLockoutConfig, activeId?: string): string | undefined => {
          if (!enabled) return 'Aircraft feed paused — laser off';
          const primary = settings.providers[0]?.id;
          if (!primary || !activeId || activeId === primary) return;
          const until = quotaUntil.get(primary) ?? rateLimitedUntil.get(primary);
          const when = until && until > clock()
            ? new Date(until).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
            : undefined;
          const reason = (quotaUntil.get(primary) ?? 0) > clock() ? 'primary rate-limited'
            : (rateLimitedUntil.get(primary) ?? 0) > clock() ? 'primary rate-limited'
              : 'primary unavailable';
          return when
            ? `Backup feed (${providerLabel(activeId)}) — ${reason} until ${when}`
            : `Backup feed (${providerLabel(activeId)}) — ${reason}`;
        };

        const publish = (assessment = enabled ? machine?.assess() : undefined) => {
          if (stopped) return;
          const settings = config;
          const inhibited = !!policy && (!interlock || interlock.assess(assessment ?? current));
          const providers = assessment ? enrichProviders(assessment) : current.providers;
          const activeProvider = assessment?.source ?? current.source;
          const primaryProvider = settings ? resolveAircraftProviders(settings)[0]?.id : undefined;
          const usageViews = settings ? buildFeedUsage(effectiveConfig(settings), activeProvider) : undefined;
          const notice = settings ? feedNotice(effectiveConfig(settings), activeProvider) : undefined;
          const budgetWarning = usageViews?.map(v => v.budgetWarning).find(Boolean);
          const failover = primaryProvider && activeProvider && activeProvider !== primaryProvider
            ? {
              active: true,
              primary: primaryProvider,
              backup: activeProvider,
              reason: (quotaUntil.get(primaryProvider) ?? 0) > clock() ? 'quota-exhausted'
                : (rateLimitedUntil.get(primaryProvider) ?? 0) > clock() ? 'rate-limited' : 'unavailable',
              untilMs: quotaUntil.get(primaryProvider) ?? rateLimitedUntil.get(primaryProvider)
            }
            : primaryProvider ? { active: false, primary: primaryProvider, backup: '' } : undefined;
          // While paused, suppress warning/sounds and show a calm status.
          const paused = !enabled && !!policy;
          current = {
            ...current,
            ...assessment,
            providers,
            inhibited: paused ? true : inhibited,
            auditUnavailable,
            feedPaused: paused,
            primaryProvider,
            activeProvider,
            failover: failover?.active ? failover : undefined,
            feedUsage: usageViews,
            budgetWarning,
            feedNotice: notice,
            ...(paused ? {
              reason: 'monitoring-paused' as const,
              airspace: 'UNKNOWN' as const,
              warning: undefined,
              mode: config ? aircraftMode(config) : current.mode
            } : {})
          };
          const signature = JSON.stringify([current.reason, current.airspace, current.source, current.providers,
            current.missingTrackIds, current.warning, current.auditUnavailable, current.inhibited,
            current.insideProtectedRadius, current.feedPaused, current.activeProvider, current.feedNotice,
            current.budgetWarning, current.feedUsage]);
          if (signature !== previous) {
            previous = signature;
            onTransition(current);
            ctx.publish('operator', { type: 'aircraft_lockout', ...current });
          }
        };

        const markExhausted = (id: string, untilMs: number, rateLimited = false) => {
          if (rateLimited) rateLimitedUntil.set(id, untilMs);
          else quotaUntil.set(id, untilMs);
          lastHealth.set(id, rateLimited ? 'rate-limited' : 'quota-exhausted');
        };

        const clearExhaustion = (id: string) => {
          quotaUntil.delete(id);
          rateLimitedUntil.delete(id);
        };

        const startPolling = () => {
          const activeGeneration = generation;
          const active = () => !stopped && generation === activeGeneration;
          if (!enabled) return;
          const secrets = readSecrets();
          if (!config || !machine) return;
          const settings = effectiveConfig(config);
          const state = machine;
          const sources: Source[] = settings.providers.flatMap(provider => {
            const fetchSnapshot = createProvider(provider, secrets, fetch, clock);
            if (!fetchSnapshot) {
              state.markMissingCredentials(provider.id);
              lastHealth.set(provider.id, 'missing-credentials');
              return [];
            }
            return [{ provider, fetchSnapshot }];
          });
          publish();
          heartbeat = setInterval(publish, HEARTBEAT_MS);
          if (!sources.length) return;

          const running = new Set<number>();
          const inFlight = new Set<number>();
          const sourceTimers = new Map<number, ReturnType<typeof setTimeout>>();

          const stopIndex = (index: number) => {
            running.delete(index);
            const timer = sourceTimers.get(index);
            if (timer) {
              clearTimeout(timer);
              timers.delete(timer);
              sourceTimers.delete(index);
            }
          };

          const schedule = (index: number, delay: number) => {
            if (!active() || !running.has(index)) return;
            const prior = sourceTimers.get(index);
            if (prior) { clearTimeout(prior); timers.delete(prior); }
            const timer = setTimeout(() => {
              timers.delete(timer);
              sourceTimers.delete(index);
              void poll(index);
            }, Math.min(2_147_483_647, Math.max(0, delay)));
            sourceTimers.set(index, timer);
            timers.add(timer);
          };

          const chooseBackup = (): number | undefined => {
            const primary = sources[0];
            const now = clock();
            const primaryId = primary.provider.id;
            const health = lastHealth.get(primaryId);
            // Do not start a backup until the primary has actually failed — "starting"
            // means the first poll is still in flight.
            const primaryBad = (quotaUntil.get(primaryId) ?? 0) > now
              || (rateLimitedUntil.get(primaryId) ?? 0) > now
              || (health !== undefined && health !== 'healthy' && health !== 'starting');
            if (!primaryBad && primaryHealthyStreak >= settings.failbackHealthyPolls) {
              if (backupIndex !== undefined) {
                state.logFeedEvent('failback', {
                  from: sources[backupIndex]?.provider.id, to: primaryId, activeProvider: primaryId
                });
                stopIndex(backupIndex);
                backupIndex = undefined;
                failoverLogged = false;
              }
              return undefined;
            }
            if (!primaryBad) return backupIndex;
            for (let i = 1; i < sources.length; i++) {
              const id = sources[i].provider.id;
              if ((quotaUntil.get(id) ?? 0) > now) continue;
              if (lastHealth.get(id) === 'missing-credentials') continue;
              return i;
            }
            return undefined;
          };

          const syncLoops = () => {
            if (!active()) return;
            const now = clock();
            const primary = sources[0];
            // Primary: poll unless quota-exhausted (sleep until reset).
            const primaryQuota = quotaUntil.get(primary.provider.id) ?? 0;
            if (primaryQuota > now) {
              if (running.has(0)) stopIndex(0);
              const wait = primaryQuota - now;
              running.add(0);
              schedule(0, wait);
            } else if (!running.has(0)) {
              running.add(0);
              schedule(0, 0);
            }
            const nextBackup = chooseBackup();
            if (nextBackup !== undefined && nextBackup !== backupIndex) {
              if (backupIndex !== undefined) stopIndex(backupIndex);
              backupIndex = nextBackup;
              if (!failoverLogged) {
                state.logFeedEvent('failover', {
                  from: primary.provider.id,
                  to: sources[nextBackup].provider.id,
                  reason: lastHealth.get(primary.provider.id),
                  quotaExhaustedUntilMs: quotaUntil.get(primary.provider.id),
                  activeProvider: sources[nextBackup].provider.id
                });
                failoverLogged = true;
              }
              running.add(nextBackup);
              schedule(nextBackup, 0);
            } else if (nextBackup === undefined && backupIndex !== undefined) {
              stopIndex(backupIndex);
              backupIndex = undefined;
            }
            // Stop any other secondaries that shouldn't run.
            for (const index of [...running]) {
              if (index !== 0 && index !== backupIndex) stopIndex(index);
            }
          };

          const poll = async (index: number) => {
            if (!active() || !running.has(index) || inFlight.has(index)) return;
            inFlight.add(index);
            const entry = sources[index];
            const startedAt = clock();
            const request = new AbortController();
            requests.add(request);
            const basePoll = pacedPoll.get(entry.provider.id) ?? settings.pollIntervalMs;
            const timeout = setTimeout(() => request.abort(), Math.min(basePoll, 5000));
            let delay = pollDelayMs(basePoll, settings.maxSnapshotAgeMs, random);
            try {
              const now = clock();
              if ((quotaUntil.get(entry.provider.id) ?? 0) > now) {
                delay = Math.max(delay, (quotaUntil.get(entry.provider.id) ?? now) - now);
                publish(state.observe(entry.provider.id, null, {
                  code: 'quota-exhausted',
                  quotaExhaustedUntilMs: quotaUntil.get(entry.provider.id),
                  activeProvider: sources[activeSourceIndex]?.provider.id
                }));
                return;
              }
              const radius = Math.min(250, Math.max(settings.warningRadiusNm + 5,
                settings.radiusNm + (settings.lookaheadSec + settings.maxPositionAgeMs / 1000) * 1500 / 3600));
              const result = await entry.fetchSnapshot(settings.site, radius, request.signal);
              if (!active()) return;
              if (request.signal.aborted) throw new Error('Poll timed out');
              usage.recordRequest(entry.provider.id, clock(), result.rateLimit);
              clearExhaustion(entry.provider.id);
              lastHealth.set(entry.provider.id, 'healthy');
              if (index === 0) primaryHealthyStreak++;
              activeSourceIndex = index;
              // Pace / budget warnings
              const record = usage.snapshot(entry.provider.id, clock());
              // Manual dailyRequestLimit caps below (or stands in for) the provider header limit.
              const headerLimit = result.rateLimit?.limit ?? record.limit;
              const dailyLimit = entry.provider.dailyRequestLimit ?? headerLimit;
              const headerRemaining = result.rateLimit?.remaining ?? record.remaining;
              const remaining = dailyLimit !== undefined
                ? Math.min(dailyLimit - record.requests, headerRemaining ?? dailyLimit - record.requests)
                : headerRemaining;
              const clampedRemaining = remaining !== undefined ? Math.max(0, remaining) : undefined;
              const resetAtMs = result.rateLimit?.resetAtMs ?? result.rateLimit?.retryAtMs
                ?? record.resetAtMs ?? nextEpochDayBoundaryMs(clock());
              if (entry.provider.budgetMode === 'pace' && dailyLimit !== undefined && clampedRemaining !== undefined) {
                const paced = pacedPollMs({
                  remaining: clampedRemaining, reserveRequests: reserveForLimit(dailyLimit, entry.provider.reserveRequests),
                  resetAtMs, nowMs: clock(), pollMs: settings.pollIntervalMs,
                  maxPollMs: settings.maxPollMs, maxSnapshotAgeMs: settings.maxSnapshotAgeMs
                });
                if (paced.overBudget) {
                  pacedPoll.delete(entry.provider.id);
                  budgetWarnings.set(entry.provider.id,
                    'Not enough budget to protect all day — add a key / backup feed / pause idle laptops');
                } else {
                  pacedPoll.set(entry.provider.id, paced.pollMs);
                  budgetWarnings.delete(entry.provider.id);
                  delay = pollDelayMs(paced.pollMs, settings.maxSnapshotAgeMs, random);
                }
              } else {
                pacedPoll.delete(entry.provider.id);
              }
              const exhaustedByHeader = result.rateLimit?.remaining === 0;
              const exhaustedByCap = entry.provider.dailyRequestLimit !== undefined
                && record.requests >= entry.provider.dailyRequestLimit;
              if (exhaustedByHeader || exhaustedByCap) {
                const until = result.rateLimit?.retryAtMs ?? result.rateLimit?.resetAtMs
                  ?? nextEpochDayBoundaryMs(clock());
                markExhausted(entry.provider.id, until);
                if (index === 0) primaryHealthyStreak = 0;
                state.logFeedEvent('quota-exhausted', {
                  source: entry.provider.id, quotaExhaustedUntilMs: until,
                  remaining: 0, limit: dailyLimit, headers: result.headers
                });
              }
              if (lowBudget(clampedRemaining, dailyLimit) && clampedRemaining !== undefined) {
                budgetWarnings.set(entry.provider.id,
                  `Feed usage for ${providerLabel(entry.provider.id)} is low (${clampedRemaining} requests left)`);
              }
              publish(state.observe(entry.provider.id, result.snapshot, undefined));
              syncLoops();
            } catch (error) {
              if (!active()) return;
              if (index === 0) primaryHealthyStreak = 0;
              const httpStatus = error instanceof ProviderRateLimit || error instanceof ProviderHttpError
                ? error.httpStatus : undefined;
              const headers = error instanceof ProviderRateLimit || error instanceof ProviderHttpError
                ? error.headers : undefined;
              const info = error instanceof ProviderRateLimit || error instanceof ProviderHttpError
                ? error.info : undefined;
              let code = request.signal.aborted ? 'timeout'
                : error instanceof ProviderRateLimit
                  ? (error.quotaExhausted ? 'quota-exhausted' : 'rate-limited')
                  : 'provider-error';
              if (error instanceof ProviderRateLimit) {
                // Prefer Retry-After / reset headers — do not assume local or UTC midnight.
                const until = error.retryAtMs || info?.retryAtMs || info?.resetAtMs || nextEpochDayBoundaryMs(clock());
                const asRateLimit = error.httpStatus === 429 && info?.remaining !== 0 && !error.quotaExhausted;
                code = asRateLimit ? 'rate-limited' : 'quota-exhausted';
                markExhausted(entry.provider.id, until, asRateLimit);
                delay = Math.max(delay, until - startedAt);
                usage.recordRequest(entry.provider.id, clock(), info);
              } else {
                lastHealth.set(entry.provider.id, 'unavailable');
                delay = Math.max(delay, Math.min(60_000, settings.pollIntervalMs * 2));
                if (!(error instanceof Error && error.message === 'Poll timed out')) {
                  usage.recordRequest(entry.provider.id, clock(), info);
                }
              }
              publish(state.observe(entry.provider.id, null, {
                code,
                httpStatus,
                headers,
                quotaExhaustedUntilMs: quotaUntil.get(entry.provider.id),
                rateLimitedUntilMs: rateLimitedUntil.get(entry.provider.id),
                activeProvider: sources[backupIndex ?? 0]?.provider.id,
                remaining: info?.remaining,
                limit: info?.limit
              }));
              syncLoops();
            } finally {
              clearTimeout(timeout);
              requests.delete(request);
              inFlight.delete(index);
              if (active() && running.has(index)) {
                schedule(index, Math.max(0, delay - (clock() - startedAt)));
              }
            }
          };

          // Kick off primary immediately (matching prior poll-on-start behaviour for tests
          // and resume-from-pause). syncLoops may also start a backup once primary fails.
          running.add(0);
          void poll(0);
          syncLoops();
        };

        const stopPolling = () => {
          generation++;
          clearInterval(heartbeat);
          for (const timer of timers) clearTimeout(timer);
          timers.clear();
          for (const request of requests) request.abort();
          requests.clear();
          backupIndex = undefined;
          primaryHealthyStreak = 0;
          failoverLogged = false;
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
          if (enabled) machine ??= newMonitor(config);
          else machine?.resetFeedObservations();
          current = initialStatus();
          writeAudit({
            type: 'configuration', atMs: clock(),
            action: next ? 'feed-resumed' : 'feed-paused',
            enabled
          });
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
            if (message.type === 'aircraft_feed_pause' && typeof message.paused === 'boolean') {
              const actor = connection?.principal?.sub;
              if (!stopped && actor && config) {
                setMonitoring?.(!message.paused, config);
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
