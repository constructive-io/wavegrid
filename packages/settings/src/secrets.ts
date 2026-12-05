import { randomBytes } from 'crypto';

import {
  projectSecretsFile,
  readJsonFile,
  type StorePaths,
  writeFileAtomic
} from './paths';

/** The secrets every install may need. Generated once, never defaulted at runtime. */
export interface ProjectSecrets {
  /** HMAC secret for signing UI JWTs. */
  jwtSecret: string;
  /** Shared key receivers must present to connect to the server over WebSocket. */
  receiverKey: string;
}

export type SecretName = keyof ProjectSecrets;

export const SECRET_NAMES: SecretName[] = ['jwtSecret', 'receiverKey'];
export const INTEGRATION_SECRET_NAMES = ['adsbLolApiKey', 'openSkyClientId', 'openSkyClientSecret'] as const;
export type IntegrationSecretName = typeof INTEGRATION_SECRET_NAMES[number];
type StoredSecrets = Partial<ProjectSecrets> & {
  integrations?: Partial<Record<IntegrationSecretName, string>>;
  shellyPasswords?: Record<string, string>;
  jetstreamLocalKeys?: Record<string, string>;
};

const FILE_MODE = 0o600;

function generateValue(): string {
  return randomBytes(32).toString('hex');
}

/** Read whatever secrets are stored for a project (may be partial or empty). */
export function readSecrets(paths: StorePaths, project: string): Partial<ProjectSecrets> {
  const { jwtSecret, receiverKey } = readStoredSecrets(paths, project);
  return { ...(jwtSecret && { jwtSecret }), ...(receiverKey && { receiverKey }) };
}

function readStoredSecrets(paths: StorePaths, project: string): StoredSecrets {
  return readJsonFile<StoredSecrets>(projectSecretsFile(paths, project)) ?? {};
}

function writeSecrets(paths: StorePaths, project: string, secrets: StoredSecrets): void {
  writeFileAtomic(projectSecretsFile(paths, project), JSON.stringify(secrets, null, 2) + '\n', FILE_MODE);
}

export interface GenerateResult {
  generated: SecretName[];
  kept: SecretName[];
}

/**
 * Generate any missing secrets for a project — a one-time setup step. Existing
 * secrets are preserved unless `force` is set. This is the ONLY place secrets
 * are created; runtime code must call `requireSecret` and fail if absent.
 */
export function generateSecrets(
  paths: StorePaths,
  project: string,
  opts: { force?: boolean } = {}
): GenerateResult {
  const current = readStoredSecrets(paths, project);
  const next: StoredSecrets = { ...current };
  const generated: SecretName[] = [];
  const kept: SecretName[] = [];
  for (const name of SECRET_NAMES) {
    if (opts.force || !current[name]) {
      next[name] = generateValue();
      generated.push(name);
    } else {
      kept.push(name);
    }
  }
  writeSecrets(paths, project, next);
  return { generated, kept };
}

export function hasSecret(paths: StorePaths, project: string, name: SecretName): boolean {
  return Boolean(readSecrets(paths, project)[name]);
}

export function setSecret(paths: StorePaths, project: string, name: SecretName, value: string): void {
  const trimmed = value.trim();
  if (!trimmed) throw new Error(`Secret "${name}" cannot be empty.`);
  writeSecrets(paths, project, { ...readStoredSecrets(paths, project), [name]: trimmed });
}

export function getIntegrationSecret(paths: StorePaths, project: string, name: IntegrationSecretName): string | undefined {
  return readStoredSecrets(paths, project).integrations?.[name];
}

export function setIntegrationSecrets(paths: StorePaths, project: string, patch: Partial<Record<IntegrationSecretName, string | null>>): void {
  const stored = readStoredSecrets(paths, project);
  const integrations = { ...stored.integrations };
  for (const name of INTEGRATION_SECRET_NAMES) {
    const value = patch[name];
    if (value === null) delete integrations[name];
    else if (value !== undefined) integrations[name] = value;
  }
  writeSecrets(paths, project, { ...stored, integrations });
}

export function getShellyPassword(paths: StorePaths, project: string, plugId: string): string | undefined {
  const passwords = readStoredSecrets(paths, project).shellyPasswords;
  return passwords && Object.hasOwn(passwords, plugId) && typeof passwords[plugId] === 'string' ? passwords[plugId] : undefined;
}

export function setShellyPassword(paths: StorePaths, project: string, plugId: string, password: string): void {
  if (!password) throw new Error('Shelly password cannot be empty');
  const stored = readStoredSecrets(paths, project);
  writeSecrets(paths, project, { ...stored, shellyPasswords: { ...stored.shellyPasswords, [plugId]: password } });
}

export function getJetstreamLocalKey(paths: StorePaths, project: string, plugId: string): string | undefined {
  const keys = readStoredSecrets(paths, project).jetstreamLocalKeys;
  return keys && Object.hasOwn(keys, plugId) && typeof keys[plugId] === 'string' ? keys[plugId] : undefined;
}

export function setJetstreamLocalKey(paths: StorePaths, project: string, plugId: string, key: string): void {
  if (Buffer.byteLength(key) !== 16) throw new Error('Tuya requires a 16-byte local key');
  const stored = readStoredSecrets(paths, project);
  writeSecrets(paths, project, { ...stored, jetstreamLocalKeys: { ...stored.jetstreamLocalKeys, [plugId]: key } });
}

/**
 * Read a secret, throwing an explicit, actionable error when it is missing.
 * No implicit generation, no null return — callers get a value or an error.
 */
export function requireSecret(paths: StorePaths, project: string, name: SecretName): string {
  const value = readSecrets(paths, project)[name];
  if (!value) {
    throw new Error(
      `Missing secret "${name}" for project "${project}". ` +
        `Run \`wavegrid secrets init\` (or \`wavegrid init\`) to generate it.`
    );
  }
  return value;
}
