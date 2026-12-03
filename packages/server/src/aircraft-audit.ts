import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

import type { AircraftAuditEvent } from '@wavegrid/aircraft-lockout';
import type { openStore } from '@wavegrid/settings';

export function appendAircraftAudit(store: ReturnType<typeof openStore>, project: string | undefined, event: AircraftAuditEvent): void {
  const directory = project ? store.logsDir(project) : store.paths.logs;
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  appendFileSync(join(directory, 'aircraft-safety.jsonl'), JSON.stringify(event) + '\n', { mode: 0o600 });
}
