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

export interface AircraftMonitorStatus extends LockoutStatus {
  warning?: AircraftWarning;
  falsePositiveReporting?: boolean;
}

export class AircraftMonitor {
  private readonly risk: AircraftLockout;
  private readonly notifications: AircraftNotifications;
  private lastAirspace?: string;
  private warning?: AircraftWarning;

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

  observe(source: AircraftProvider['id'], snapshot: AircraftSnapshot | null, diagnostic?: string): AircraftMonitorStatus {
    this.audit({ type: 'detection', atMs: this.clock(), source, snapshot, diagnostic });
    this.risk.update(source, snapshot);
    return this.assess();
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
