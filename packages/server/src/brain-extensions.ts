import { aircraftExtension } from '@wavegrid/aircraft-lockout';
import { type BrainExtensionContext, createBrainExtensionHost } from '@wavegrid/extensions';
import { type ResolvedConfig, resolveLayout } from '@wavegrid/layout';
import { AIRCRAFT_PRIVATE_KEY_FILE, loadPermitSigner } from '@wavegrid/lockout-permits';
import { openStore } from '@wavegrid/settings';
import { stationExtension } from '@wavegrid/stations';
import type { WebSocket } from 'ws';

import { appendAircraftAudit } from './aircraft-audit';
import { createAircraftInterlock } from './aircraft-interlock';
import { aircraftSecrets } from './aircraft-secrets';

export function loadBrainExtensions(resolved: ResolvedConfig, ctx: BrainExtensionContext<ReturnType<typeof openStore>>) {
  const policy = resolved.config.aircraftLockout;
  return createBrainExtensionHost<WebSocket, ReturnType<typeof openStore>>([
    stationExtension(resolved.config.stations, resolved.layout, resolveLayout),
    aircraftExtension(policy, status => {
      const target = ctx.getProject();
      console.log(`  ◈ ${new Date().toISOString()} Aircraft safety [${target?.project ?? 'local'}]: ${status.airspace}` +
        (status.source ? ` (${status.source}, snapshot ${status.lastSnapshotAtMs ?? 'unknown'})` : '') +
        (status.configurationError ? ` · ${status.configurationError}` : '') +
        (status.configuredMode && status.configuredMode !== status.mode ? ` · ${status.configuredMode} is simulation only` : '') +
        (status.auditUnavailable ? ' · Audit write failed; check logs directory' : ''));
    }, {
      createInterlock: (id, config, audit) => {
        let signPermit;
        try {
          signPermit = loadPermitSigner(process.env[AIRCRAFT_PRIVATE_KEY_FILE] ?? '');
        } catch {
          console.warn(`  ⚠ Aircraft permits unavailable: configure an Ed25519 private key via ${AIRCRAFT_PRIVATE_KEY_FILE}`);
        }
        return createAircraftInterlock(id, config, audit, packet => ctx.publish('receiver', packet), signPermit);
      },
      audit: event => {
        const target = ctx.getProject();
        appendAircraftAudit(target?.store ?? openStore(), target?.project, event);
      },
      readSecrets: () => {
        const target = ctx.getProject();
        return aircraftSecrets(target?.store, target?.project).secrets;
      }
    })
  ], ctx);
}
