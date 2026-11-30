import { aircraftExtension } from '@wavegrid/aircraft-lockout';
import { type BrainExtensionContext, createBrainExtensionHost } from '@wavegrid/extensions';
import { type ResolvedConfig, resolveLayout } from '@wavegrid/layout';
import type { openStore } from '@wavegrid/settings';
import { stationExtension } from '@wavegrid/stations';
import type { WebSocket } from 'ws';

import { aircraftSecrets } from './aircraft-secrets';

export function loadBrainExtensions(resolved: ResolvedConfig, ctx: BrainExtensionContext<ReturnType<typeof openStore>>) {
  return createBrainExtensionHost<WebSocket, ReturnType<typeof openStore>>([
    stationExtension(resolved.config.stations, resolved.layout, resolveLayout),
    aircraftExtension(resolved.config.aircraftLockout, status => {
      const target = ctx.getProject();
      console.log(`  ◈ ${new Date().toISOString()} Aircraft lockout [${target?.project ?? 'local'}]: ${status.reason}` +
        (status.source ? ` (${status.source}, snapshot ${status.lastSnapshotAtMs ?? 'unknown'})` : ''));
    }, () => {
      const target = ctx.getProject();
      return aircraftSecrets(target?.store, target?.project).secrets;
    })
  ], ctx);
}
