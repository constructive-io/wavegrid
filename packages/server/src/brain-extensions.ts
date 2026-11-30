import { aircraftExtension, aircraftLockoutRequired } from '@wavegrid/aircraft-lockout';
import { type BrainExtensionContext, createBrainExtensionHost } from '@wavegrid/extensions';
import { type ResolvedConfig, resolveLayout } from '@wavegrid/layout';
import { AIRCRAFT_PRIVATE_KEY_FILE, loadPermitSigner } from '@wavegrid/lockout-permits';
import type { openStore } from '@wavegrid/settings';
import { stationExtension } from '@wavegrid/stations';
import type { WebSocket } from 'ws';

import { aircraftSecrets } from './aircraft-secrets';

export function loadBrainExtensions(resolved: ResolvedConfig, ctx: BrainExtensionContext<ReturnType<typeof openStore>>) {
  const policy = resolved.config.aircraftLockout;
  let signPermit;
  if (aircraftLockoutRequired(policy)) {
    try {
      signPermit = loadPermitSigner(process.env[AIRCRAFT_PRIVATE_KEY_FILE] ?? '');
    } catch {
      console.warn(`  ⚠ Aircraft permits unavailable: configure an Ed25519 private key via ${AIRCRAFT_PRIVATE_KEY_FILE}`);
    }
  }
  return createBrainExtensionHost<WebSocket, ReturnType<typeof openStore>>([
    stationExtension(resolved.config.stations, resolved.layout, resolveLayout),
    aircraftExtension(policy, status => {
      const target = ctx.getProject();
      console.log(`  ◈ ${new Date().toISOString()} Aircraft lockout [${target?.project ?? 'local'}]: ${status.reason}` +
        (status.source ? ` (${status.source}, snapshot ${status.lastSnapshotAtMs ?? 'unknown'})` : ''));
    }, {
      signPermit,
      readSecrets: () => {
        const target = ctx.getProject();
        return aircraftSecrets(target?.store, target?.project).secrets;
      }
    })
  ], ctx);
}
