import type { WavegridConfig } from '@wavegrid/layout';
import { type FormEvent, useEffect, useRef, useState } from 'react';

import { IntegrationSecret, type IntegrationSecretStatus } from '@/components/integration-secret';
import type { AircraftStatus } from '@/lib/socket-state';

type Policy = NonNullable<WavegridConfig['aircraftLockout']>;
type Provider = NonNullable<Policy['providers']>[number];

const LABELS: Record<string, string> = {
  DISABLED: 'Monitoring off',
  UNKNOWN: 'Airspace status unknown',
  AIRCRAFT_DETECTED: 'Aircraft detected nearby',
  POTENTIAL_HAZARD: 'Potential aircraft hazard',
  AIRCRAFT_DEPARTED: 'Aircraft departure reported',
  CLEAR: 'No nearby tracks reported'
};
const WARNINGS_ONLY = 'Warnings only';
const MILES_PER_NM = 1852 / 1609.344;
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
  const simpleForm = useRef<HTMLFormElement>(null);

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
      setSelected(result.config?.providers?.map(p => p.id) ?? ['adsb-fi']);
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
      setMessage('Saved. Restart the brain to apply.');
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save settings.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  const config = data?.config;
  const readsb = config?.providers?.find(p => p.id === 'readsb');
  const radiusMi = config && Number((config.radiusNm * MILES_PER_NM).toFixed(3));
  function readBasics(form: HTMLFormElement) {
    const fields = new FormData(form);
    const miles = Number(fields.get('radiusMi'));
    return {
      enabled,
      site: { lat: Number(fields.get('lat')), lon: Number(fields.get('lon')) },
      radiusNm: config && miles === radiusMi ? config.radiusNm : miles / MILES_PER_NM
    };
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!simpleForm.current?.reportValidity()) return;
    const fields = new FormData(event.currentTarget);
    const string = (key: string) => String(fields.get(key) ?? '').trim();
    const number = (key: string) => string(key) ? Number(string(key)) : NaN;
    const optional = (key: string) => string(key) ? number(key) : undefined;
    const providers = selected.map(id => ({
      id,
      ...(id === 'readsb' ? (/^https?:/i.test(string('readsb')) ? { url: string('readsb') } : { path: string('readsb') }) : {})
    }));
    void save({ config: {
      ...config,
      ...readBasics(simpleForm.current),
      autoOff: fields.get('autoOff') === 'on', autoOn: fields.get('autoOn') === 'on',
      warningRadiusNm: optional('warningRadiusNm'),
      altitudeCeilingFt: optional('altitudeCeilingFt'), altitudeReference: string('altitudeReference') || undefined,
      pollIntervalMs: optional('pollIntervalMs'), maxSnapshotAgeMs: optional('maxSnapshotAgeMs'),
      maxPositionAgeMs: optional('maxPositionAgeMs'), clearHoldMs: optional('clearHoldMs'), lookaheadSec: optional('lookaheadSec'),
      notificationIntervalMs: optional('notificationIntervalMs'),
      proximitySeverity: string('proximitySeverity'),
      unknownSeverity: string('unknownSeverity'),
      acknowledgementRequired: fields.get('acknowledgementRequired') === 'on',
      falsePositiveReporting: fields.get('falsePositiveReporting') === 'on',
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

  function field(name: string, label: string, value?: number, required = false) {
    return <label className="flex flex-col gap-1">{label}
      <input className="w-28 rounded border border-white/30 px-1" type="number" name={name} step="any" defaultValue={value} required={required} />
    </label>;
  }

  return (
    <section className="max-h-[65dvh] overflow-auto rounded border border-white/30 bg-[#111118] p-3 text-sm">
      <h2 className="font-semibold">Aircraft safety settings</h2>
      <p className="text-slate-300">Live mode: {WARNINGS_ONLY}. Keep approved site controls and observers in place.</p>
      {data && <>
        <form key={version} ref={simpleForm} className="my-3 space-y-3" onSubmit={event => {
          event.preventDefault();
          void save({ basics: readBasics(event.currentTarget) }, true);
        }}>
          <fieldset disabled={busy} className="space-y-3">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} />
              Monitor aircraft
            </label>
            <div className="flex flex-wrap gap-3">
              {field('lat', 'Latitude', config?.site.lat, true)}
              {field('lon', 'Longitude', config?.site.lon, true)}
              {field('radiusMi', 'Protected radius (mi)', radiusMi, true)}
            </div>
            <button className="rounded border border-white/30 px-2 py-1" type="submit">Save aircraft settings</button>
          </fieldset>
        </form>
        <details className="space-y-3 rounded border border-white/15 p-2">
          <summary className="cursor-pointer">Advanced</summary>
          <form key={version} onSubmit={submit}>
            <fieldset disabled={busy} className="space-y-3">
              <div className="flex flex-wrap gap-3">
                <label className="flex items-center gap-2"><input type="checkbox" name="autoOff" defaultChecked={config?.autoOff} /> Simulate auto-off</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="autoOn" defaultChecked={config?.autoOn} /> Simulate auto-on</label>
              </div>
              <p className="text-slate-400">Auto-on requires auto-off. Neither setting controls live lasers.</p>
              <div className="flex flex-wrap gap-3">
                {field('warningRadiusNm', 'Proximity warning (NM)', config?.warningRadiusNm)}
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
                {field('notificationIntervalMs', 'Reminder interval (ms)', config?.notificationIntervalMs)}
                <label className="flex flex-col gap-1">Nearby track priority
                  <select className="rounded border border-white/30 bg-[#111118]" name="proximitySeverity" defaultValue={config?.proximitySeverity ?? 'advisory'}>
                    <option value="advisory">Advisory</option><option value="warning">Warning</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">Unknown airspace priority
                  <select className="rounded border border-white/30 bg-[#111118]" name="unknownSeverity" defaultValue={config?.unknownSeverity ?? 'warning'}>
                    <option value="warning">Warning</option><option value="critical">Critical</option>
                  </select>
                </label>
                <label className="flex items-center gap-2"><input type="checkbox" name="acknowledgementRequired" defaultChecked={config?.acknowledgementRequired ?? true} /> Require acknowledgment</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="falsePositiveReporting" defaultChecked={config?.falsePositiveReporting ?? true} /> Allow false-positive reports</label>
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
          <p>adsb.lol and OpenSky are inactive without their credentials.</p>
          <div className="mt-2 space-y-2">
            {CREDENTIALS.map(({ name, label, url }) => <IntegrationSecret key={name} label={label} url={url} status={data.secrets[name]} busy={busy}
              save={value => save({ secrets: { [name]: value } }, false)} />)}
          </div>
        </details>
      </>}
      <p className="mt-2" role="status">{message || (busy ? 'Loading…' : '')}</p>
    </section>
  );
}

export function useAircraftSound(warning: AircraftStatus['warning'], active: boolean) {
  const [enabled, setEnabled] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const played = useRef<string | undefined>(undefined);
  const soundId = warning && !warning.acknowledgedBy ? `${warning.id}:${warning.notification}` : undefined;
  const severity = warning?.severity;
  useEffect(() => {
    if (!active) {
      setEnabled(false);
      setUnavailable(false);
      return;
    }
    return () => {
      void audio.current?.close().catch(() => undefined);
      audio.current = null;
      played.current = undefined;
    };
  }, [active]);
  useEffect(() => {
    const context = audio.current;
    if (!enabled || !soundId || played.current === soundId || !context || context.state !== 'running') return;
    played.current = soundId;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = severity === 'critical' ? 880 : 550;
    gain.gain.setValueAtTime(0.12, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.3);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.3);
  }, [enabled, soundId, severity]);

  async function toggle() {
    if (enabled) { setEnabled(false); return; }
    try {
      const context = audio.current ??= new AudioContext();
      await context.resume();
      if (audio.current !== context) return;
      setEnabled(context.state === 'running');
      setUnavailable(context.state !== 'running');
    } catch {
      setUnavailable(true);
    }
  }

  return { enabled, unavailable, toggle };
}

export function AircraftLockoutControl({ status, connected, adminToken, send, sound }: {
  status?: AircraftStatus;
  connected: boolean;
  adminToken: string | null;
  send(message: Record<string, unknown>): void;
  sound: ReturnType<typeof useAircraftSound>;
}) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [report, setReport] = useState<{ warningId: string; note: string }>();
  const airspace = connected ? status?.airspace ?? 'UNKNOWN' : 'UNKNOWN';
  const mode = connected ? status?.mode : undefined;
  const modeLabel = mode === 'WARNING_ONLY' ? WARNINGS_ONLY
    : mode === 'AUTO_OFF_MANUAL_ON' ? 'Auto-off, manual resume' : 'Mode unknown';
  const warning = connected ? status?.warning : undefined;
  const radius = connected && status?.radiusNm ? `${Number((status.radiusNm * MILES_PER_NM).toFixed(3))} mi` : undefined;
  const summary = airspace === 'CLEAR' ? (radius ? `Clear (no aircraft reported within ${radius})` : 'Clear (no nearby aircraft reported)')
    : airspace === 'POTENTIAL_HAZARD' || airspace === 'AIRCRAFT_DETECTED'
      ? radius && status?.insideProtectedRadius ? `Aircraft within ${radius}`
        : radius ? (airspace === 'POTENTIAL_HAZARD' ? `Possible aircraft entry into ${radius} zone` : `Aircraft near ${radius} zone`)
          : LABELS[airspace]
      : airspace === 'UNKNOWN' || !LABELS[airspace] ? 'No aircraft data — status unknown' : LABELS[airspace];

  return (
    <div className="relative px-3 py-1 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span role="status" className={airspace === 'POTENTIAL_HAZARD' ? 'font-semibold text-red-300'
          : airspace === 'UNKNOWN' || warning ? 'text-amber-200' : 'text-slate-300'}>
          {summary}
        </span>
        <span className="rounded border border-white/20 px-1 text-slate-300">{modeLabel}</span>
        {airspace !== 'DISABLED' && <button type="button" aria-pressed={sound.enabled} className="underline" onClick={() => void sound.toggle()}>
          {sound.enabled ? 'Mute aircraft alerts' : 'Enable aircraft sound'}
        </button>}
        {warning && !warning.acknowledgedBy && <button type="button" className="underline"
          onClick={() => send({ type: 'aircraft_acknowledge', warningId: warning.id })}>
          {warning.acknowledgementRequired ? 'Acknowledge warning' : 'Acknowledge'}
        </button>}
        {warning?.acknowledgedBy && <span>Acknowledged by {warning.acknowledgedBy}</span>}
        {warning && status?.falsePositiveReporting && <button type="button" className="underline"
          onClick={() => setReport({ warningId: warning.id, note: '' })}>Report false positive</button>}
        {connected && status?.mode === 'AUTO_OFF_MANUAL_ON' && <button type="button" className="underline"
          onClick={() => send({ type: 'aircraft_manual_blackout', inhibited: !status.inhibited })}>
          {status.inhibited ? 'Confirm resume' : 'Suspend output'}
        </button>}
        {adminToken && <button type="button" aria-expanded={settingsOpen} className="underline" onClick={() => setSettingsOpen(!settingsOpen)}>
          {settingsOpen ? 'Close aircraft settings' : 'Aircraft settings'}
        </button>}
        <button type="button" aria-expanded={detailsOpen} className="underline" onClick={() => setDetailsOpen(!detailsOpen)}>
          Aircraft details
        </button>
      </div>
      {warning && report?.warningId === warning.id && <form className="mt-1 flex gap-2" onSubmit={event => {
        event.preventDefault();
        if (!report.note.trim()) return;
        send({ type: 'aircraft_false_positive', warningId: warning.id, note: report.note });
        setReport(undefined);
      }}>
        <input aria-label="False-positive report note" placeholder="Describe what you observed" className="rounded border px-1"
          required maxLength={500} value={report.note} onChange={event => setReport({ ...report, note: event.target.value })} />
        <button type="submit" className="underline">Send report</button>
        <button type="button" className="underline" onClick={() => setReport(undefined)}>Cancel</button>
      </form>}
      {sound.unavailable && <p role="alert">Aircraft sound unavailable in this browser. Keep visual monitoring active.</p>}
      {connected && status?.configurationError && <p role="alert">{status.configurationError}</p>}
      {connected && status?.auditUnavailable && <p role="alert">Aircraft audit write failed. Check the brain logs directory.</p>}
      <div hidden={!detailsOpen} className="mt-1">
        <p>
          {LABELS[airspace] ?? LABELS.UNKNOWN}
          {!connected ? ' · Disconnected' : status?.source ? ` · Source: ${status.source}` : ''}
          {warning ? ` · Priority: ${warning.severity}` : ''}
          {connected && airspace === 'UNKNOWN' && status?.providers?.length === 0 ? ' · No feed configured' : ''}
          {connected && status?.lastSnapshotAtMs !== undefined &&
            <span title={new Date(status.lastSnapshotAtMs).toISOString()}>
              {' · '}Last data {Math.max(0, Math.floor((Date.now() - status.lastSnapshotAtMs) / 1000))} s ago
            </span>}
        </p>
        {mode === 'WARNING_ONLY' && status?.configuredMode && status.configuredMode !== 'WARNING_ONLY' && <p>
          {status.configuredMode} is simulation only
        </p>}
        {connected && !!status?.missingTrackIds?.length && <p>Position no longer reported for {status.missingTrackIds.length} nearby track(s).</p>}
        {connected && !!status?.providers?.length && <p>
          Feeds: {status.providers.map(({ id, health }) => `${id}: ${health.replaceAll('-', ' ')}`).join(' · ')}
        </p>}
      </div>
      {adminToken && settingsOpen && <div className="absolute z-50 mt-2 w-[min(820px,94vw)] shadow-lg">
        <AircraftSettings key={adminToken} token={adminToken} />
      </div>}
    </div>
  );
}
