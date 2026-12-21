/**
 * The Aircraft screen's data — one project's aircraft policy, provider
 * credentials, and recent feed activity.
 *
 * The policy that matters is the one on the machine that runs the brain. When
 * this laptop is the brain that is its own store, and it is read and written
 * directly so the screen works while the brain is stopped. When the project
 * joins someone else's brain, the local copy is not what the monitor reads, so
 * everything goes to that brain's admin endpoint instead.
 */
import { closeSync, existsSync, openSync, readSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { updateAircraftBasics, validateAircraftLockoutSettings } from '@wavegrid/aircraft-lockout';
import { brainHttpOrigin, resolveUiFeatures } from '@wavegrid/layout';
import { aircraftSecrets, appendAircraftAudit, type ServerHandle } from '@wavegrid/server';
import { INTEGRATION_SECRET_NAMES, type IntegrationSecretName, openStore } from '@wavegrid/settings';

import { summarizeAircraftAudit } from '@/main/aircraft-activity';
import { operatorToken } from '@/main/operator-session';
import type { AircraftAdminPatch, AircraftAdminView } from '@/types/ipc';

const ACTOR = 'desktop';
const REMOTE_TIMEOUT_MS = 8000;
/** Enough for well over a day of polling; older lines cannot affect today's count. */
const AUDIT_TAIL_BYTES = 48 * 1024 * 1024;

type Store = ReturnType<typeof openStore>;

function readTail(file: string): string {
  if (!existsSync(file)) return '';
  const size = statSync(file).size;
  const length = Math.min(size, AUDIT_TAIL_BYTES);
  const buffer = Buffer.alloc(length);
  const fd = openSync(file, 'r');
  try {
    readSync(fd, buffer, 0, length, size - length);
  } finally {
    closeSync(fd);
  }
  return buffer.toString('utf8');
}

function localView(store: Store, project: string): AircraftAdminView {
  const config = store.getProjectConfig(project) ?? {};
  let policy: AircraftAdminView['config'];
  try {
    if (config.aircraftLockout !== undefined) policy = validateAircraftLockoutSettings(config.aircraftLockout);
  } catch { /* An invalid stored policy is shown as unconfigured, never passed on. */ }
  return {
    project,
    location: 'local',
    config: policy,
    configured: config.aircraftLockout !== undefined,
    secrets: aircraftSecrets(store, project).status,
    showInOperatorUi: resolveUiFeatures(config.ui?.features).features.aircraft,
    activity: summarizeAircraftAudit(readTail(join(store.logsDir(project), 'aircraft-safety.jsonl')), Date.now())
  };
}

function secretPatch(secrets: unknown): Partial<Record<IntegrationSecretName, string | null>> {
  if (!secrets || typeof secrets !== 'object' || Array.isArray(secrets)) throw new Error('Expected a credentials object');
  const patch: Partial<Record<IntegrationSecretName, string | null>> = {};
  for (const [name, raw] of Object.entries(secrets)) {
    if (!INTEGRATION_SECRET_NAMES.includes(name as IntegrationSecretName) ||
      (raw !== null && (typeof raw !== 'string' || !raw.trim() || raw.length > 4096))) {
      throw new Error('Invalid integration credential');
    }
    patch[name as IntegrationSecretName] = typeof raw === 'string' ? raw.trim() : null;
  }
  return patch;
}

function saveLocal(store: Store, project: string, patch: AircraftAdminPatch): AircraftAdminView {
  const config = store.getProjectConfig(project) ?? {};
  const next = patch.config !== undefined ? validateAircraftLockoutSettings(patch.config)
    : patch.enabled !== undefined ? validateAircraftLockoutSettings({ ...config.aircraftLockout, enabled: patch.enabled })
      : patch.basics !== undefined ? updateAircraftBasics(config.aircraftLockout, patch.basics) : undefined;
  if (patch.secrets !== undefined) {
    const secrets = secretPatch(patch.secrets);
    appendAircraftAudit(store, project, {
      type: 'configuration', atMs: Date.now(), actor: ACTOR, action: 'credentials-update-requested', names: Object.keys(secrets)
    });
    store.setIntegrationSecrets(project, secrets);
  }
  if (next) {
    appendAircraftAudit(store, project, { type: 'configuration', atMs: Date.now(), actor: ACTOR, action: 'save-requested', config: next });
    config.aircraftLockout = next;
  }
  if (patch.showInOperatorUi !== undefined) {
    // Only a hidden feature is stored; shown is the default and needs no entry.
    const features = { ...config.ui?.features };
    if (patch.showInOperatorUi) delete features.aircraft;
    else features.aircraft = false;
    const ui = { ...config.ui } as NonNullable<typeof config.ui>;
    if (Object.keys(features).length) ui.features = features;
    else delete ui.features;
    config.ui = ui;
  }
  if (next || patch.showInOperatorUi !== undefined) store.saveProjectConfig(project, config);
  return localView(store, project);
}

async function remote(project: string, brain: string, patch?: AircraftAdminPatch): Promise<AircraftAdminView> {
  const brainUrl = brainHttpOrigin(brain);
  const base = { project, location: 'remote' as const, brainUrl, configured: false, secrets: {}, showInOperatorUi: true };
  const token = operatorToken(project);
  if (!token) return { ...base, error: 'Add an admin account under People & Keys to manage this brain.' };
  if (patch?.showInOperatorUi !== undefined) {
    return { ...base, error: 'The operator UI switch is set on the machine that runs the brain.' };
  }
  try {
    const response = await fetch(`${brainUrl}/api/admin/aircraft-lockout`, {
      method: patch ? 'PATCH' : 'GET',
      headers: { Authorization: `Bearer ${token}`, ...(patch ? { 'Content-Type': 'application/json' } : {}) },
      ...(patch ? { body: JSON.stringify(patch) } : {}),
      signal: AbortSignal.timeout(REMOTE_TIMEOUT_MS)
    });
    const body = await response.json().catch(() => ({})) as Partial<AircraftAdminView> & { error?: string };
    if (!response.ok) {
      return { ...base, error: body.error || (response.status === 401 || response.status === 403
        ? 'The brain did not accept this laptop as an admin.' : `The brain answered ${response.status}.`) };
    }
    return { ...base, config: body.config, configured: !!body.configured, secrets: body.secrets ?? {},
      monitoringApplied: body.monitoringApplied === true, liveOutputRestartRequired: body.liveOutputRestartRequired === true };
  } catch {
    return { ...base, error: `Could not reach the brain at ${brainUrl}.` };
  }
}

export async function aircraftAdmin(project: string): Promise<AircraftAdminView | null> {
  const store = openStore();
  if (!store.hasProject(project)) return null;
  const brain = store.getProjectConfig(project)?.receiver?.server;
  return brain ? remote(project, brain) : localView(store, project);
}

/** Throws with a user-facing message when the policy or a credential is invalid. */
export async function saveAircraftAdmin(project: string, patch: AircraftAdminPatch,
  applyMonitoring?: ServerHandle['setAircraftMonitoring']): Promise<AircraftAdminView | null> {
  const store = openStore();
  if (!store.hasProject(project)) return null;
  const brain = store.getProjectConfig(project)?.receiver?.server;
  if (brain) return remote(project, brain, patch);
  const prior = store.getProjectConfig(project)?.aircraftLockout;
  const view = saveLocal(store, project, patch);
  if (view.config && (patch.enabled !== undefined ||
      ((patch.config !== undefined || patch.basics !== undefined) && view.config.enabled !== prior?.enabled))) {
    Object.assign(view, applyMonitoring?.(project, view.config.enabled !== false, view.config));
  }
  return view;
}
