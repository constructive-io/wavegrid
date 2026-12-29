import { aircraftExtension, liveAircraftPolicyId } from '@wavegrid/aircraft-lockout';
import { type BrainExtensionContext, createBrainExtensionHost } from '@wavegrid/extensions';
import type { BindingIndex } from '@wavegrid/fixture-bindings';
import { jetstreamExtension, parseJetstreamConfig } from '@wavegrid/jetstream';
import { type JetstreamConfig, type ResolvedConfig, resolveLayout, type ShellyConfig } from '@wavegrid/layout';
import { AIRCRAFT_PRIVATE_KEY_FILE, ensurePermitKeys, loadPermitSigner } from '@wavegrid/lockout-permits';
import { openStore } from '@wavegrid/settings';
import { parseShellyConfig, shellyExtension } from '@wavegrid/shelly';
import { stationExtension } from '@wavegrid/stations';
import type { WebSocket } from 'ws';

import { appendAircraftAudit } from './aircraft-audit';
import { createAircraftInterlock } from './aircraft-interlock';
import { aircraftSecrets } from './aircraft-secrets';

export function resolveShellyConfig(value: unknown): ShellyConfig {
  try {
    return parseShellyConfig(value);
  } catch {
    console.warn('  ⚠ Shelly control disabled: invalid shelly configuration');
    return { plugs: [] };
  }
}

export function resolveJetstreamConfig(value: unknown): JetstreamConfig {
  try {
    return parseJetstreamConfig(value);
  } catch {
    console.warn('  ⚠ Jetstream control disabled: invalid jetstream configuration');
    return { plugs: [] };
  }
}

export function loadBrainExtensions(
  resolved: ResolvedConfig,
  ctx: BrainExtensionContext<ReturnType<typeof openStore>>,
  shelly = resolveShellyConfig(resolved.config.shelly),
  bindings?: BindingIndex,
  jetstream = resolveJetstreamConfig(resolved.config.jetstream)
) {
  const policy = resolved.config.aircraftLockout;
  const startupLivePolicy = liveAircraftPolicyId(policy);
  const aircraftProject = ctx.getProject();
  const aircraftStateDir = process.env.WG_STATE_DIR ??
    (aircraftProject?.project ? aircraftProject.store.stateDir(aircraftProject.project) : undefined);
  const aircraft = aircraftExtension<ReturnType<typeof openStore>>(policy, status => {
    const usage = status.feedUsage?.find(entry => entry.active) ?? status.feedUsage?.[0];
    console.log(`  ◈ ${new Date().toISOString()} Aircraft safety [${aircraftProject?.project ?? 'local'}]: ${status.airspace}` +
        (status.feedPaused ? ' · feed paused' : '') +
        (status.feedNotice ? ` · ${status.feedNotice}` : status.source ? ` (${status.source}, snapshot ${status.lastSnapshotAtMs ?? 'unknown'})` : '') +
        (usage?.remaining !== undefined && usage.dailyLimit !== undefined
          ? ` · ${usage.id} ${usage.remaining}/${usage.dailyLimit} left` : '') +
        (status.configurationError ? ` · ${status.configurationError}` : '') +
        (status.configuredMode && status.configuredMode !== status.mode ? ` · ${status.configuredMode} is replay only` : '') +
        (status.auditUnavailable ? ' · Audit write failed; check logs directory' : ''));
  }, {
    createInterlock: (id, config, audit) => {
      let signPermit;
      try {
        // A configured key file wins; otherwise the brain keeps its own pair beside its state.
        signPermit = loadPermitSigner(process.env[AIRCRAFT_PRIVATE_KEY_FILE] ??
            (aircraftStateDir ? ensurePermitKeys(aircraftStateDir).privateKey : ''));
      } catch {
        console.warn(`  ⚠ Aircraft permits unavailable: configure an Ed25519 private key via ${AIRCRAFT_PRIVATE_KEY_FILE}`);
      }
      return createAircraftInterlock(id, config, audit, packet => ctx.publish('receiver', packet), signPermit);
    },
    audit: event => appendAircraftAudit(aircraftProject?.store ?? openStore(), aircraftProject?.project, event),
    readSecrets: () => aircraftSecrets(aircraftProject?.store, aircraftProject?.project).secrets,
    stateDir: aircraftStateDir
  });
  const host = createBrainExtensionHost<WebSocket, ReturnType<typeof openStore>>([
    stationExtension(resolved.config.stations, resolved.layout, resolveLayout, bindings),
    shellyExtension(shelly),
    jetstreamExtension(jetstream),
    aircraft
  ], ctx);
  return {
    ...host,
    setAircraftMonitoring(project: string, enabled: boolean, config: unknown) {
      if (aircraftProject?.project !== project) return { monitoringApplied: false };
      aircraft.setMonitoring(enabled, config);
      const requestedLivePolicy = enabled ? liveAircraftPolicyId(config) : undefined;
      return { monitoringApplied: true,
        liveOutputRestartRequired: requestedLivePolicy !== undefined && requestedLivePolicy !== startupLivePolicy };
    }
  };
}
