import { AircraftNotifications, type AircraftWarning, type AircraftWarningSeverity } from '@wavegrid/aircraft-notifications';

import { type AircraftLockoutConfig, type AircraftProvider } from './config';
import { AircraftLockout, type AircraftSnapshot, type LockoutStatus } from './decision';

export interface AircraftAuditEvent {
  atMs: number;
  type: 'configuration' | 'detection' | 'airspace' | 'warning' | 'operator' | 'hardware';
  [field: string]: unknown;
}

export type AircraftAudit = (event: AircraftAuditEvent) => void;

export type AircraftOperatorAction =
  | { type: 'acknowledge'; warningId: string }
  | { type: 'false-positive'; warningId: string; note: string };

export interface AircraftDetectionDiagnostic {
  code: string;
  httpStatus?: number;
  headers?: Record<string, string>;
  quotaExhaustedUntilMs?: number;
  rateLimitedUntilMs?: number;
  activeProvider?: string;
  remaining?: number;
  limit?: number;
}

export interface AircraftMonitorStatus extends LockoutStatus {
  warning?: AircraftWarning;
  falsePositiveReporting?: boolean;
}

const FAILURE_LOG_INTERVAL_MS = 60_000;

export class AircraftMonitor {
  private readonly risk: AircraftLockout;
  private readonly notifications: AircraftNotifications;
  private lastAirspace?: string;
  private warning?: AircraftWarning;
  private readonly lastFailureLog = new Map<string, { atMs: number; code: string }>();

  constructor(
    private readonly config: AircraftLockoutConfig,
    private readonly clock: () => number,
    private readonly audit: AircraftAudit,
    namespace: string
  ) {
    this.risk = new AircraftLockout(config, clock);
    this.notifications = new AircraftNotifications(config.notificationIntervalMs, config.acknowledgementRequired,
      namespace, warning => this.audit({ type: 'warning', atMs: this.clock(), warning }));
  }

  markMissingCredentials(source: AircraftProvider['id']): void {
    this.risk.markMissingCredentials(source);
  }

  resetFeedObservations(): void {
    this.risk.resetFeedObservations();
    this.warning = this.notifications.assess(undefined, this.clock());
  }

  observe(
    source: AircraftProvider['id'],
    snapshot: AircraftSnapshot | null,
    diagnostic?: string | AircraftDetectionDiagnostic
  ): AircraftMonitorStatus {
    const detail = typeof diagnostic === 'string' ? { code: diagnostic } : diagnostic;
    const now = this.clock();
    const shouldLog = (() => {
      if (snapshot) return true;
      const code = detail?.code ?? 'provider-error';
      const prior = this.lastFailureLog.get(source);
      if (prior && prior.code === code && now - prior.atMs < FAILURE_LOG_INTERVAL_MS) return false;
      this.lastFailureLog.set(source, { atMs: now, code });
      return true;
    })();
    if (shouldLog) {
      this.audit({
        type: 'detection', atMs: now, source, snapshot,
        diagnostic: detail?.code,
        ...(detail?.httpStatus !== undefined ? { httpStatus: detail.httpStatus } : {}),
        ...(detail?.headers ? { headers: detail.headers } : {}),
        ...(detail?.quotaExhaustedUntilMs !== undefined ? { quotaExhaustedUntilMs: detail.quotaExhaustedUntilMs } : {}),
        ...(detail?.rateLimitedUntilMs !== undefined ? { rateLimitedUntilMs: detail.rateLimitedUntilMs } : {}),
        ...(detail?.activeProvider ? { activeProvider: detail.activeProvider } : {}),
        ...(detail?.remaining !== undefined ? { remaining: detail.remaining } : {}),
        ...(detail?.limit !== undefined ? { limit: detail.limit } : {})
      });
    }
    this.risk.update(source, snapshot);
    return this.assess();
  }

  /** Audit failover / failback / pause without a provider snapshot. */
  logFeedEvent(action: string, fields: Record<string, unknown> = {}): void {
    this.audit({ type: 'configuration', atMs: this.clock(), action, ...fields });
  }

  assess(): AircraftMonitorStatus {
    const status = this.risk.status();
    const signature = JSON.stringify([status.reason, status.airspace, status.source, status.providers, status.missingTrackIds]);
    if (signature !== this.lastAirspace) {
      this.lastAirspace = signature;
      this.audit({
        type: 'airspace', atMs: this.clock(), reason: status.reason, airspace: status.airspace,
        source: status.source, providers: status.providers, missingTrackIds: status.missingTrackIds
      });
    }
    const kind = status.airspace;
    const severity: AircraftWarningSeverity | undefined = kind === 'POTENTIAL_HAZARD' ? 'critical'
      : kind === 'UNKNOWN' ? this.config.unknownSeverity
        : kind === 'AIRCRAFT_DETECTED' && this.config.proximitySeverity !== 'none' ? this.config.proximitySeverity : undefined;
    this.warning = this.notifications.assess(kind && severity ? { kind, severity } : undefined, this.clock());
    return { ...status, warning: this.warning, falsePositiveReporting: this.config.falsePositiveReporting };
  }

  act(actor: string | undefined, action: AircraftOperatorAction): boolean {
    this.assess();
    const note = action.type === 'false-positive' ? action.note.trim() : undefined;
    const accepted = !!actor && this.warning?.id === action.warningId && (action.type === 'acknowledge'
      ? this.notifications.acknowledge(action.warningId, actor)
      : this.config.falsePositiveReporting && !!note && note.length <= 500);
    this.audit({
      type: 'operator', atMs: this.clock(), actor, action: action.type, accepted,
      warningId: action.warningId.slice(0, 96), ...(accepted && note ? { note } : {})
    });
    return accepted;
  }
}
