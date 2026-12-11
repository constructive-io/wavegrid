import type { AircraftAudit, AircraftInterlock, AircraftLockoutConfig, AircraftMonitorStatus } from '@wavegrid/aircraft-lockout';
import type { BrainConnection } from '@wavegrid/extensions';
import {
  AIRCRAFT_PERMIT_MS, AIRCRAFT_PERMIT_POLL_MS, AIRCRAFT_PERMIT_REVOKE, isAircraftPermitRequest, type PermitSigner
} from '@wavegrid/lockout-permits';

const REFILL_MS = AIRCRAFT_PERMIT_POLL_MS / 2;
const REQUEST_CAPACITY = 4;

export function createAircraftInterlock(
  policy: string,
  config: AircraftLockoutConfig,
  audit: AircraftAudit,
  revoke: (message: typeof AIRCRAFT_PERMIT_REVOKE) => void,
  signPermit?: PermitSigner,
  clock = Date.now,
  monotonic = () => performance.now()
): AircraftInterlock {
  const budgets = new WeakMap<BrainConnection, { tokens: number; updatedAt: number }>();
  let latched = true;
  // An operator's suspension outlasts a clear sky, even when resuming is automatic.
  let manual = false;
  let wasInhibited = false;
  const hardware = (command: string) => audit({ type: 'hardware', atMs: clock(), command });

  function assess(status: AircraftMonitorStatus): boolean {
    if (status.inhibited || !signPermit) latched = true;
    else if (config.autoOn && !manual) latched = false;
    if (latched && !wasInhibited) {
      revoke(AIRCRAFT_PERMIT_REVOKE);
      hardware('revoke-permits');
    }
    wasInhibited = latched;
    return latched;
  }

  return {
    assess,
    request(message, connection, status) {
      if (!isAircraftPermitRequest(message, policy) || connection.principal) return;
      const now = monotonic();
      const budget = budgets.get(connection);
      const tokens = budget ? Math.min(REQUEST_CAPACITY, budget.tokens + (now - budget.updatedAt) / REFILL_MS) : REQUEST_CAPACITY;
      if (tokens < 1) return;
      budgets.set(connection, { tokens: tokens - 1, updatedAt: now });
      const remaining = !assess(status) && status.lastSnapshotAtMs !== undefined ?
        status.lastSnapshotAtMs + config.maxSnapshotAgeMs - clock() : 0;
      const ttlMs = Math.min(AIRCRAFT_PERMIT_MS, remaining);
      if (ttlMs <= 0 || !signPermit) {
        hardware('deny-permit');
        return AIRCRAFT_PERMIT_REVOKE;
      }
      const permit = signPermit({ policy, challenge: message.challenge, allowed: true, ttlMs });
      hardware('grant-permit');
      return { ...permit };
    },
    setSuspended(suspended, actor, status) {
      const fresh = status.lastSnapshotAtMs !== undefined && clock() < status.lastSnapshotAtMs + config.maxSnapshotAgeMs;
      const accepted = suspended || (!status.inhibited && fresh && !!signPermit);
      audit({ type: 'operator', atMs: clock(), actor, action: suspended ? 'manual-suspend' : 'confirm-resume', accepted });
      if (accepted) latched = manual = suspended;
      assess(status);
    }
  };
}
