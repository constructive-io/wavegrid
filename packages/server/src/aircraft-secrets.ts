import { AIRCRAFT_SECRET_ENV, type AircraftSecrets } from '@wavegrid/aircraft-lockout';
import { INTEGRATION_SECRET_NAMES, type openStore } from '@wavegrid/settings';

export function aircraftSecrets(store?: ReturnType<typeof openStore>, project?: string) {
  const secrets: AircraftSecrets = {};
  const status: Partial<Record<keyof AircraftSecrets, { set: boolean; last4?: string; environment: boolean }>> = {};
  for (const name of INTEGRATION_SECRET_NAMES) {
    const env = process.env[AIRCRAFT_SECRET_ENV[name]]?.trim();
    const value = env || (store && project ? store.getIntegrationSecret(project, name) : undefined);
    if (value) secrets[name] = value;
    status[name] = { set: !!value, last4: value && value.length > 4 ? value.slice(-4) : undefined, environment: !!env };
  }
  return { secrets, status };
}
