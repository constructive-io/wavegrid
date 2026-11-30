import type { WavegridConfig } from '@wavegrid/layout';
import { type FormEvent, useEffect, useState } from 'react';

import { IntegrationSecret, type IntegrationSecretStatus } from '@/components/integration-secret';
import type { AircraftStatus } from '@/lib/socket-state';

type Policy = NonNullable<WavegridConfig['aircraftLockout']>;
type Provider = Policy['providers'][number];

const LABELS: Record<string, string> = {
  disabled: 'Disabled',
  'feed-unavailable': 'Inhibited — feed unavailable',
  'aircraft-nearby': 'Inhibited — aircraft nearby',
  holding: 'Inhibited — waiting for fresh clear observations',
  clear: 'No track detected',
  manual: 'Inhibited — manual blackout'
};
const PROVIDERS = ['readsb', 'adsb-lol', 'adsb-fi', 'opensky'] as const;
const CREDENTIALS = [
  { name: 'adsbLolApiKey', label: 'adsb.lol API key', url: 'https://www.adsb.lol/request' },
  { name: 'openSkyClientId', label: 'OpenSky client ID', url: 'https://opensky-network.org/my-opensky/account' },
  { name: 'openSkyClientSecret', label: 'OpenSky client secret', url: 'https://opensky-network.org/my-opensky/account' }
] as const;

interface AircraftSettingsData {
  config?: Policy;
  secrets: Record<string, IntegrationSecretStatus>;
}

function AircraftSettings({ token }: { token: string }) {
  const [data, setData] = useState<AircraftSettingsData>();
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('');
  const [version, setVersion] = useState(0);
  const [enabled, setEnabled] = useState(false);
  const [selected, setSelected] = useState<Provider['id'][]>([]);

  useEffect(() => {
    const request = new AbortController();
    fetch('/api/admin/aircraft-lockout', {
      signal: request.signal, headers: { Authorization: `Bearer ${token}` }
    }).then(async response => {
      if (!response.ok) throw new Error('Could not load aircraft settings.');
      const result: AircraftSettingsData = await response.json();
      if (request.signal.aborted) return;
      setData(result);
      setEnabled(result.config?.enabled ?? false);
      setSelected(result.config?.providers.map(p => p.id) ?? []);
    }).catch(() => {
      if (!request.signal.aborted) setMessage('Could not load aircraft settings.');
    }).finally(() => {
      if (!request.signal.aborted) setBusy(false);
    });
    return () => request.abort();
  }, [token]);

  async function save(patch: object, policy: boolean): Promise<boolean> {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/admin/aircraft-lockout', {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(patch)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not save settings.');
      setData(result);
      if (policy) setVersion(v => v + 1);
      setMessage('Saved for next start. Restart the brain and all receivers to apply.');
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save settings.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  const config = data?.config;
  const readsb = config?.providers.find(p => p.id === 'readsb');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const string = (key: string) => String(fields.get(key) ?? '').trim();
    const number = (key: string) => Number(string(key));
    const optional = (key: string) => string(key) ? number(key) : undefined;
    const providers = selected.map(id => ({
      id,
      ...(id === 'readsb' ? (/^https?:/i.test(string('readsb')) ? { url: string('readsb') } : { path: string('readsb') }) : {})
    }));
    void save({ config: {
      enabled, site: { lat: number('lat'), lon: number('lon') }, radiusNm: number('radiusNm'),
      altitudeCeilingFt: optional('altitudeCeilingFt'), altitudeReference: string('altitudeReference') || undefined,
      pollIntervalMs: number('pollIntervalMs'), maxSnapshotAgeMs: number('maxSnapshotAgeMs'),
      maxPositionAgeMs: number('maxPositionAgeMs'), clearHoldMs: number('clearHoldMs'), lookaheadSec: optional('lookaheadSec'),
      providers
    } }, true);
  }

  function selectProvider(id: Provider['id'], checked: boolean) {
    setSelected(previous => {
      if (!checked) return previous.filter(provider => provider !== id);
      const index = previous.findIndex(provider => PROVIDERS.indexOf(provider) > PROVIDERS.indexOf(id));
      return index === -1 ? [...previous, id] : [...previous.slice(0, index), id, ...previous.slice(index)];
    });
  }

  function moveProvider(index: number, offset: number) {
    setSelected(previous => {
      const next = [...previous];
      [next[index], next[index + offset]] = [next[index + offset], next[index]];
      return next;
    });
  }

  function field(name: string, label: string, value?: number, required = true) {
    return <label className="flex flex-col gap-1">{label}
      <input className="w-28 rounded border border-white/30 px-1" type="number" name={name} step="any" defaultValue={value} required={required} />
    </label>;
  }

  return (
    <section className="max-h-[65dvh] overflow-auto rounded border border-white/30 bg-[#111118] p-3 text-sm">
      <h2 className="font-semibold">Aircraft lockout settings</h2>
      <p>Supplemental blackout only. Keep approved site controls in place. Settings take effect after restarting the brain and all receivers.</p>
      {data && <>
        <form key={version} className="my-3 space-y-3" onSubmit={submit}>
          <fieldset disabled={busy} className="space-y-3">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} />
              Enable on next start
            </label>
            <div className="flex flex-wrap gap-3">
              {field('lat', 'Latitude', config?.site.lat)}
              {field('lon', 'Longitude', config?.site.lon)}
              {field('radiusNm', 'Radius (NM)', config?.radiusNm)}
              {field('altitudeCeilingFt', 'Ceiling (ft, optional)', config?.altitudeCeilingFt, false)}
              <label className="flex flex-col gap-1">Altitude reference
                <select className="rounded border border-white/30 bg-[#111118]" name="altitudeReference" defaultValue={config?.altitudeReference ?? ''}>
                  <option value="">None</option><option value="barometric">Barometric</option><option value="geometric">WGS84 ellipsoid</option>
                </select>
              </label>
              {field('pollIntervalMs', 'Poll (ms)', config?.pollIntervalMs)}
              {field('maxSnapshotAgeMs', 'Max feed age (ms)', config?.maxSnapshotAgeMs)}
              {field('maxPositionAgeMs', 'Max position age (ms)', config?.maxPositionAgeMs)}
              {field('clearHoldMs', 'Clear hold (ms)', config?.clearHoldMs)}
              {field('lookaheadSec', 'Lookahead (s, optional)', config?.lookaheadSec, false)}
            </div>
            <div className="flex flex-wrap gap-3">
              {PROVIDERS.map(id => <label className="flex items-center gap-1" key={id}>
                <input type="checkbox" checked={selected.includes(id)} onChange={event => selectProvider(id, event.target.checked)} />{id}
              </label>)}
            </div>
            {!!selected.length && <div>
              <p>Provider priority (first healthy feed controls the clear hold)</p>
              <ol className="list-decimal pl-5">
                {selected.map((id, index) => <li key={id}>
                  {id}{' '}
                  <button type="button" className="underline disabled:opacity-40" aria-label={`Move ${id} up`} disabled={!index} onClick={() => moveProvider(index, -1)}>Up</button>{' '}
                  <button type="button" className="underline disabled:opacity-40" aria-label={`Move ${id} down`} disabled={index === selected.length - 1} onClick={() => moveProvider(index, 1)}>Down</button>
                </li>)}
              </ol>
            </div>}
            {selected.includes('readsb') && <label className="flex flex-wrap gap-2">readsb file path or loopback URL
              <input className="rounded border border-white/30 px-1" name="readsb" defaultValue={readsb?.path ?? readsb?.url} required />
            </label>}
            <button className="rounded border border-white/30 px-2 py-1" type="submit">Save aircraft policy</button>
          </fieldset>
        </form>
        <h3 className="font-semibold">Integration API credentials</h3>
        <p>adsb.lol and OpenSky are inactive without their credentials. Any fresh nearby aircraft detection can inhibit output.</p>
        <div className="mt-2 space-y-2">
          {CREDENTIALS.map(({ name, label, url }) => <IntegrationSecret key={name} label={label} url={url} status={data.secrets[name]} busy={busy}
            save={value => save({ secrets: { [name]: value } }, false)} />)}
        </div>
      </>}
      <p className="mt-2" role="status">{message || (busy ? 'Loading…' : '')}</p>
    </section>
  );
}

export function AircraftLockoutControl({ status, connected, adminToken, send }: {
  status?: AircraftStatus;
  connected: boolean;
  adminToken: string | null;
  send(message: Record<string, unknown>): void;
}) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const reason = connected ? status?.reason : undefined;
  return (
    <div className="relative px-3 py-1 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className={status?.inhibited || !reason ? 'text-amber-200' : 'text-slate-300'}>
          Aircraft lockout: {reason ? LABELS[reason] ?? 'Status unknown' : 'Status unknown'}
          {reason && status?.source ? ` · Active feed: ${status.source}` : ''}
          {reason === 'feed-unavailable' && status?.providers?.length === 0 ? ' · No feed configured' : ''}
        </span>
        {reason && status?.lastSnapshotAtMs !== undefined &&
          <span title={new Date(status.lastSnapshotAtMs).toISOString()}>
            · Last data {Math.max(0, Math.floor((Date.now() - status.lastSnapshotAtMs) / 1000))} s ago
          </span>}
        {connected && reason && reason !== 'disabled' &&
          <button type="button" className="underline" onClick={() => send({ type: 'aircraft_manual_blackout', inhibited: reason !== 'manual' })}>
            {reason === 'manual' ? 'Release manual blackout' : 'Force blackout'}
          </button>}
        {adminToken && <button type="button" aria-expanded={settingsOpen} className="underline" onClick={() => setSettingsOpen(!settingsOpen)}>
          {settingsOpen ? 'Close aircraft settings' : 'Aircraft settings'}
        </button>}
      </div>
      {reason && !!status?.providers?.length && <p>
        Feeds: {status.providers.map(({ id, health }) => `${id}: ${health.replaceAll('-', ' ')}`).join(' · ')}
      </p>}
      {adminToken && settingsOpen && <div className="absolute z-50 mt-2 w-[min(820px,94vw)] shadow-lg">
        <AircraftSettings key={adminToken} token={adminToken} />
      </div>}
    </div>
  );
}
