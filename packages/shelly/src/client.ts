import type { ShellyGeneration, ShellyPlugConfig } from '@wavegrid/layout';

import { digestAuthorization } from './digest.js';

type Json = Record<string, unknown>;

export interface ShellyDeviceInfo {
  generation: ShellyGeneration;
  model?: string;
}

export interface ShellySwitchStatus {
  on: boolean;
  generation: ShellyGeneration;
}

export interface ShellyClientOptions extends Pick<ShellyPlugConfig, 'host' | 'channel' | 'generation'> {
  readPassword?: () => string | undefined;
  timeoutMs?: number;
}

class HttpError extends Error {
  constructor(readonly status: number) {
    super(`Shelly HTTP ${status}`);
  }
}

export function shellyOrigin(host: string): string {
  if (typeof host !== 'string' || !host || /[/\\?#@%\s]/.test(host)) throw new Error('Expected a Shelly hostname or IP with optional port');
  const url = new URL(`http://${host}`);
  if (!url.hostname || url.username || url.password) throw new Error('Invalid Shelly host');
  return url.origin;
}

export class ShellyClient {
  private readonly origin: string;
  private info?: Promise<ShellyDeviceInfo>;

  constructor(private readonly options: ShellyClientOptions) {
    this.origin = shellyOrigin(options.host);
    if (!Number.isSafeInteger(options.channel) || options.channel < 0) throw new Error('Invalid Shelly channel');
  }

  private async request(path: string, onIssued?: () => void): Promise<Json> {
    const signal = AbortSignal.timeout(this.options.timeoutMs ?? 2500);
    const fetchDevice = (authorization?: string) => fetch(this.origin + path, {
      redirect: 'error', signal, headers: authorization ? { Authorization: authorization } : undefined
    });
    const knownPassword = onIssued && this.options.readPassword?.();
    const pending = fetchDevice();
    if (!knownPassword) onIssued?.();
    let response = await pending;
    if (response.status === 401) {
      const challenge = response.headers.get('www-authenticate') ?? '';
      await response.body?.cancel();
      const password = knownPassword || this.options.readPassword?.();
      if (!password) throw new HttpError(401);
      let authorization: string;
      if (/^Digest\s/i.test(challenge) && path.startsWith('/rpc/')) {
        authorization = digestAuthorization(challenge, path, password);
      } else if (/^Basic\s/i.test(challenge) && path.startsWith('/relay/')) {
        authorization = `Basic ${Buffer.from(`admin:${password}`).toString('base64')}`;
      } else {
        throw new HttpError(401);
      }
      const authorized = fetchDevice(authorization);
      if (knownPassword) onIssued?.();
      response = await authorized;
    } else if (knownPassword) onIssued?.();
    if (!response.ok) {
      await response.body?.cancel();
      throw new HttpError(response.status);
    }
    const result: unknown = await response.json();
    if (!result || typeof result !== 'object' || Array.isArray(result)) throw new Error('Invalid Shelly response');
    return result as Json;
  }

  private async probe(): Promise<ShellyDeviceInfo> {
    const configured = this.options.generation;
    if (configured !== 2 && configured !== 3) {
      const info = await this.request('/shelly');
      if (typeof info.type === 'string' && (info.gen === undefined || info.gen === 1)) return { generation: 1, model: info.type };
      if (configured === 1 || (info.gen !== 2 && info.gen !== 3)) throw new Error('Unsupported Shelly device');
    }
    const info = await this.request('/rpc/Shelly.GetDeviceInfo');
    const generation = info.gen;
    if (generation !== 2 && generation !== 3) throw new Error('Unsupported Shelly RPC generation');
    if ((configured === 2 || configured === 3) && generation !== configured) throw new Error('Shelly generation does not match configuration');
    return { generation, model: typeof info.model === 'string' ? info.model : undefined };
  }

  getDeviceInfo(): Promise<ShellyDeviceInfo> {
    return this.info ??= this.probe().catch(error => {
      this.info = undefined;
      throw error;
    });
  }

  async getStatus(): Promise<ShellySwitchStatus> {
    const { generation } = await this.getDeviceInfo();
    const id = this.options.channel;
    const result = await this.request(generation === 1 ? `/relay/${id}` : `/rpc/Switch.GetStatus?id=${id}`);
    return this.switchStatus(generation, result);
  }

  async set(on: boolean, toggleAfter?: number, onIssued?: () => void): Promise<ShellySwitchStatus> {
    if (typeof on !== 'boolean') throw new Error('Expected a boolean switch state');
    if (toggleAfter !== undefined && (!Number.isFinite(toggleAfter) || toggleAfter <= 0)) {
      throw new Error('Expected a positive Shelly toggle timer in seconds');
    }
    const { generation } = await this.getDeviceInfo();
    const id = this.options.channel;
    if (generation === 1) {
      const timer = toggleAfter === undefined ? '' : `&timer=${toggleAfter}`;
      return this.switchStatus(generation, await this.request(`/relay/${id}?turn=${on ? 'on' : 'off'}${timer}`, onIssued));
    }
    const timer = toggleAfter === undefined ? '' : `&toggle_after=${toggleAfter}`;
    const result = await this.request(`/rpc/Switch.Set?id=${id}&on=${on}${timer}`, onIssued);
    if (typeof result.was_on !== 'boolean') throw new Error('Invalid Shelly switch response');
    return { on, generation };
  }

  private switchStatus(generation: ShellyGeneration, result: Json): ShellySwitchStatus {
    const on = generation === 1 ? result.ison : result.output;
    if (typeof on !== 'boolean') throw new Error('Invalid Shelly switch status');
    return { on, generation };
  }
}
