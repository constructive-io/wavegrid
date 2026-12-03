export type AircraftWarningSeverity = 'advisory' | 'warning' | 'critical';

export interface AircraftWarning {
  id: string;
  kind: string;
  severity: AircraftWarningSeverity;
  notification: number;
  acknowledgementRequired: boolean;
  acknowledgedBy?: string;
}

export class AircraftNotifications {
  private warning?: AircraftWarning;
  private lastNotificationAt = -Infinity;
  private nextId = 0;

  constructor(
    private readonly intervalMs: number,
    private readonly acknowledgementRequired: boolean,
    private readonly namespace: string,
    private readonly onNotification: (warning: AircraftWarning) => void
  ) {}

  assess(signal: { kind: string; severity: AircraftWarningSeverity } | undefined, now: number): AircraftWarning | undefined {
    if (!signal) {
      this.warning = undefined;
      return;
    }
    if (!this.warning || this.warning.kind !== signal.kind || this.warning.severity !== signal.severity) {
      this.warning = {
        ...signal, id: `${this.namespace}:${++this.nextId}`, notification: 0,
        acknowledgementRequired: this.acknowledgementRequired
      };
      this.lastNotificationAt = -Infinity;
    }
    if (!this.warning.acknowledgedBy && (this.warning.notification === 0 ||
      (this.acknowledgementRequired && now - this.lastNotificationAt >= this.intervalMs))) {
      this.warning = { ...this.warning, notification: this.warning.notification + 1 };
      this.lastNotificationAt = now;
      this.onNotification(this.warning);
    }
    return this.warning;
  }

  acknowledge(id: string, actor: string): boolean {
    if (!actor || !this.warning || this.warning.id !== id || this.warning.acknowledgedBy) return false;
    this.warning = { ...this.warning, acknowledgedBy: actor };
    return true;
  }
}
