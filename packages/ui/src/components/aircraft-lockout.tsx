import type { WavegridConfig } from '@wavegrid/layout';
import { type CSSProperties, type FormEvent, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { AircraftBasicsFields } from '@/components/aircraft-basics';
import { AircraftSettingsDialog } from '@/components/aircraft-settings-dialog';
import { AircraftStatusCard } from '@/components/aircraft-status-card';
import {
  AircraftToolbarButton, showAircraftControl, useAircraftDisclosure, warningNeedsAcknowledgement
} from '@/components/aircraft-status-disclosure';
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
const ANNOUNCEMENT_PREFIX = { advisory: 'advisory', warning: 'warning', critical: 'critical warning' };
const MILES_PER_NM = 1852 / 1609.344;
const SECONDARY_ACTION = 'min-h-11 rounded-xl px-2.5 text-sm font-medium text-slate-200 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-sky-300';
const SAVE_ACTION = 'min-h-11 w-full rounded-xl bg-accent px-4 text-base font-semibold text-[#050508] hover:bg-blue-400 focus-visible:ring-2 focus-visible:ring-sky-300';
const ADVANCED_INPUT = 'min-h-11 max-w-full rounded-xl border border-white/15 bg-surface px-3 text-base focus-visible:ring-2 focus-visible:ring-sky-300';
const PROVIDERS = ['readsb', 'adsb-lol', 'adsb-fi', 'opensky'] as const;
const FLASH_DEFAULTS = { color: '#fbbf24', periodMs: 1600, opacity: 0.35, count: 2 };
const CREDENTIALS = [
  { name: 'adsbLolApiKey', label: 'adsb.lol API key', url: 'https://www.adsb.lol/request' },
  { name: 'openSkyClientId', label: 'OpenSky client ID', url: 'https://opensky-network.org/my-opensky/account' },
  { name: 'openSkyClientSecret', label: 'OpenSky client secret', url: 'https://opensky-network.org/my-opensky/account' }
] as const;

interface AircraftSettingsData {
  config?: Policy;
  secrets: Record<string, IntegrationSecretStatus>;
}

export function warningFlashFromFields(fields: FormData, saved: Policy['warningFlash']): Policy['warningFlash'] {
  const optional = (key: string) => {
    const value = String(fields.get(key) ?? '').trim();
    return value ? Number(value) : undefined;
  };
  const flash = {
    enabled: fields.get('flashEnabled') === 'on', color: String(fields.get('flashColor') ?? ''),
    periodMs: optional('flashPeriodMs'), opacity: optional('flashOpacity'), count: optional('flashCount')
  };
  if (!saved && !flash.enabled && flash.color === FLASH_DEFAULTS.color &&
    (flash.periodMs ?? FLASH_DEFAULTS.periodMs) === FLASH_DEFAULTS.periodMs &&
    (flash.opacity ?? FLASH_DEFAULTS.opacity) === FLASH_DEFAULTS.opacity &&
    (flash.count ?? FLASH_DEFAULTS.count) === FLASH_DEFAULTS.count) return undefined;
  return flash;
}

function AircraftSettings({ token }: { token: string }) {
  const [data, setData] = useState<AircraftSettingsData>();
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('');
  const [version, setVersion] = useState(0);
  const [basics, setBasics] = useState({ enabled: false, lat: '', lon: '', radiusMi: '' });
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
      setBasics(settingsBasics(result.config));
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
      if (policy) {
        setBasics(settingsBasics(result.config));
        setVersion(v => v + 1);
      }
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
      enabled: basics.enabled,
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
    const autoOff = fields.get('protectedAction') === 'off';
    const warningAction = string('warningAction');
    fields.set('flashEnabled', warningAction === 'flash' ? 'on' : '');
    const providers = selected.map(id => ({
      id,
      ...(id === 'readsb' ? (/^https?:/i.test(string('readsb')) ? { url: string('readsb') } : { path: string('readsb') }) : {})
    }));
    void save({ config: {
      ...config,
      ...readBasics(simpleForm.current),
      autoOff, autoOn: autoOff && fields.get('autoOn') === 'on',
      liveAutomation: autoOff && (config?.liveAutomation ?? false),
      warningRadiusNm: optional('warningRadiusNm'),
      altitudeCeilingFt: optional('altitudeCeilingFt'), altitudeReference: string('altitudeReference') || undefined,
      pollIntervalMs: optional('pollIntervalMs'), maxSnapshotAgeMs: optional('maxSnapshotAgeMs'),
      maxPositionAgeMs: optional('maxPositionAgeMs'), clearHoldMs: optional('clearHoldMs'), lookaheadSec: optional('lookaheadSec'),
      minLockoutMs: optional('minLockoutMs'), resumeRampMs: optional('resumeRampMs'),
      vanishedTrackMs: optional('vanishedTrackMs'), vanishedTrackHealthyPolls: optional('vanishedTrackHealthyPolls'),
      maxFutureSkewMs: optional('maxFutureSkewMs'),
      warningFlash: warningFlashFromFields(fields, config?.warningFlash),
      notificationIntervalMs: optional('notificationIntervalMs'),
      proximitySeverity: warningAction === 'none' ? 'none' : string('proximitySeverity'),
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

  function field(name: string, label: string, value?: number) {
    return <label className="flex flex-col gap-1">{label}
      <input className={`${ADVANCED_INPUT} w-32`} type="number" name={name} step="any" defaultValue={value} />
    </label>;
  }

  return (
    <section className="space-y-4 px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-base sm:p-6">
      <p className="text-sm text-slate-300"><strong className="font-semibold text-white">{WARNINGS_ONLY}.</strong> Keep approved site controls and observers in place.</p>
      {data && <>
        <form key={version} ref={simpleForm} className="my-3 space-y-3" onSubmit={event => {
          event.preventDefault();
          void save({ basics: readBasics(event.currentTarget) }, true);
        }}>
          <AircraftBasicsFields value={basics} onChange={change => setBasics(previous => ({ ...previous, ...change }))} required disabled={busy} />
          <button className={SAVE_ACTION} disabled={busy} type="submit">Save aircraft settings</button>
        </form>
        <details className="rounded-2xl border border-white/10 bg-white/[0.035] px-3 sm:px-4">
          <summary className="min-h-11 cursor-pointer rounded-xl py-3 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-sky-300">Advanced</summary>
          <form key={version} onSubmit={submit} className="pb-3 text-sm">
            <fieldset disabled={busy} className="space-y-3">
              <div className="flex flex-wrap gap-3">
                <label className="flex flex-col gap-1 font-medium text-amber-300">When in the warning zone
                  <select className={`${ADVANCED_INPUT} text-slate-100`} name="warningAction"
                    defaultValue={config?.proximitySeverity === 'none' ? 'none' : config?.warningFlash?.enabled ? 'flash' : 'warn'}>
                    <option value="none">Nothing</option><option value="warn">Show warning</option>
                    <option value="flash">Show warning + flash screen</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1 font-medium text-red-300">When in the protected (red) zone
                  <select className={`${ADVANCED_INPUT} text-slate-100`} name="protectedAction" defaultValue={config?.autoOff ? 'off' : 'warn'}>
                    <option value="warn">Warn only</option><option value="off">Shut off output</option>
                  </select>
                </label>
                <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="autoOn" defaultChecked={config?.autoOn} /> Automatically resume after the clear hold</label>
              </div>
              <p className="text-slate-400">{config?.liveAutomation ? 'Live output automation is enabled. Choose Warn only to turn it off.'
                : 'Shutoff is replay only unless live automation is enabled in Desktop.'}</p>
              <div className="flex flex-wrap gap-3">
                {field('warningRadiusNm', 'Proximity warning (NM)', config?.warningRadiusNm)}
                {field('altitudeCeilingFt', 'Ceiling (ft, optional)', config?.altitudeCeilingFt)}
                <label className="flex flex-col gap-1">Altitude reference
                  <select className={ADVANCED_INPUT} name="altitudeReference" defaultValue={config?.altitudeReference ?? ''}>
                    <option value="">None</option><option value="barometric">Barometric</option><option value="geometric">WGS84 ellipsoid</option>
                  </select>
                </label>
                {field('pollIntervalMs', 'Poll (ms)', config?.pollIntervalMs)}
                {field('maxSnapshotAgeMs', 'Max feed age (ms)', config?.maxSnapshotAgeMs)}
                {field('maxPositionAgeMs', 'Max position age (ms)', config?.maxPositionAgeMs)}
                {field('clearHoldMs', 'Clear hold (ms)', config?.clearHoldMs)}
                {field('minLockoutMs', 'Minimum lockout (ms)', config?.minLockoutMs)}
                {field('resumeRampMs', 'Resume ramp (ms)', config?.resumeRampMs)}
                {field('vanishedTrackMs', 'Vanished track retirement (ms)', config?.vanishedTrackMs)}
                {field('vanishedTrackHealthyPolls', 'Vanished track healthy polls', config?.vanishedTrackHealthyPolls)}
                {field('maxFutureSkewMs', 'Future timestamp skew (ms)', config?.maxFutureSkewMs)}
                {field('lookaheadSec', 'Lookahead (s, optional)', config?.lookaheadSec)}
                {field('notificationIntervalMs', 'Reminder interval (ms)', config?.notificationIntervalMs)}
                <label className="flex flex-col gap-1">Nearby track priority
                  <select className={ADVANCED_INPUT} name="proximitySeverity" defaultValue={config?.proximitySeverity === 'warning' ? 'warning' : 'advisory'}>
                    <option value="advisory">Advisory</option><option value="warning">Warning</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">Unknown airspace priority
                  <select className={ADVANCED_INPUT} name="unknownSeverity" defaultValue={config?.unknownSeverity ?? 'warning'}>
                    <option value="warning">Warning</option><option value="critical">Critical</option>
                  </select>
                </label>
                <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="acknowledgementRequired" defaultChecked={config?.acknowledgementRequired ?? true} /> Require acknowledgment</label>
                <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="falsePositiveReporting" defaultChecked={config?.falsePositiveReporting ?? true} /> Allow false-positive reports</label>
              </div>
              <div className="flex flex-wrap gap-3">
                <label className="flex flex-col gap-1">Flash color
                  <input className={ADVANCED_INPUT} name="flashColor" type="color" defaultValue={config?.warningFlash?.color ?? FLASH_DEFAULTS.color} />
                </label>
                {field('flashPeriodMs', 'Flash period (ms)', config?.warningFlash?.periodMs ?? FLASH_DEFAULTS.periodMs)}
                {field('flashOpacity', 'Flash opacity', config?.warningFlash?.opacity ?? FLASH_DEFAULTS.opacity)}
                {field('flashCount', 'Number of pulses', config?.warningFlash?.count ?? FLASH_DEFAULTS.count)}
              </div>
              <div className="flex flex-wrap gap-3">
                {PROVIDERS.map(id => <label className="flex min-h-11 items-center gap-2" key={id}>
                  <input type="checkbox" checked={selected.includes(id)} onChange={event => selectProvider(id, event.target.checked)} />{id}
                </label>)}
              </div>
              {!!selected.length && <div>
                <p>Provider priority (first healthy feed controls the clear hold)</p>
                <ol className="list-decimal pl-5">
                  {selected.map((id, index) => <li key={id}>
                    {id}{' '}
                    <button type="button" className={`${SECONDARY_ACTION} disabled:opacity-40`} aria-label={`Move ${id} up`} disabled={!index} onClick={() => moveProvider(index, -1)}>Up</button>{' '}
                    <button type="button" className={`${SECONDARY_ACTION} disabled:opacity-40`} aria-label={`Move ${id} down`} disabled={index === selected.length - 1} onClick={() => moveProvider(index, 1)}>Down</button>
                  </li>)}
                </ol>
              </div>}
              {selected.includes('readsb') && <label className="flex flex-wrap gap-2">readsb file path or loopback URL
                <input className={`${ADVANCED_INPUT} w-full`} name="readsb" defaultValue={readsb?.path ?? readsb?.url} required />
              </label>}
              <button className={SAVE_ACTION} type="submit">Save aircraft policy</button>
            </fieldset>
          </form>
          <h3 className="font-semibold">Integration API credentials</h3>
          <p>adsb.lol and OpenSky are inactive without their credentials.</p>
          <div className="mt-2 mb-4 space-y-2">
            {CREDENTIALS.map(({ name, label, url }) => <IntegrationSecret key={name} label={label} url={url} status={data.secrets[name]} busy={busy}
              save={value => save({ secrets: { [name]: value } }, false)} />)}
          </div>
        </details>
      </>}
      <p className="mt-2" role="status">{message || (busy ? 'Loading…' : '')}</p>
    </section>
  );
}

function settingsBasics(config?: Policy) {
  return {
    enabled: config?.enabled ?? false,
    lat: String(config?.site.lat ?? ''),
    lon: String(config?.site.lon ?? ''),
    radiusMi: config ? String(Number((config.radiusNm * MILES_PER_NM).toFixed(3))) : ''
  };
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

export function AircraftLockoutControl({ status, connected, adminToken, send, sound, settingsOpen = false, onSettingsOpenChange, toolbarContainer }: {
  status?: AircraftStatus;
  connected: boolean;
  adminToken: string | null;
  send(message: Record<string, unknown>): void;
  sound: ReturnType<typeof useAircraftSound>;
  settingsOpen?: boolean;
  onSettingsOpenChange?(open: boolean): void;
  toolbarContainer?: HTMLElement | null;
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [report, setReport] = useState<{ warningId: string; note: string }>();
  const settingsButton = useRef<HTMLButtonElement>(null);
  const toolbarButton = useRef<HTMLButtonElement>(null);
  const moveDisclosureFocus = useRef(false);
  const focusDisclosureButton = (button: HTMLButtonElement | null) => {
    if (!button || !moveDisclosureFocus.current) return;
    moveDisclosureFocus.current = false;
    button.focus({ preventScroll: true });
  };
  const closeSettings = () => {
    onSettingsOpenChange?.(false);
    settingsButton.current?.focus();
  };
  const airspace = connected && status?.airspace && Object.hasOwn(LABELS, status.airspace) ? status.airspace : 'UNKNOWN';
  const monitoringPaused = connected && (status?.feedPaused === true || status?.reason === 'monitoring-paused');
  const quietWarningZone = airspace === 'AIRCRAFT_DETECTED' && status?.proximityAlertsDisabled === true;
  const displayAirspace = monitoringPaused ? 'CLEAR' : quietWarningZone ? 'CLEAR' : airspace;
  const mode = connected ? status?.mode : undefined;
  const modeLabel = mode === 'WARNING_ONLY' ? WARNINGS_ONLY
    : mode === 'AUTO_OFF_MANUAL_ON' ? 'Auto-off, manual resume'
      : mode === 'AUTO_OFF_AUTO_ON' ? 'Auto-off, auto resume' : 'Mode unknown';
  const controlsOutput = mode === 'AUTO_OFF_MANUAL_ON' || mode === 'AUTO_OFF_AUTO_ON';
  const warning = connected && !monitoringPaused ? status?.warning : undefined;
  const flash = status?.warningFlash;
  const flashWarning = !monitoringPaused && !quietWarningZone && flash?.enabled && warning && !warning.acknowledgedBy &&
    airspace === 'AIRCRAFT_DETECTED' ? warning : undefined;
  const reporting = !!warning && report?.warningId === warning.id;
  const disclosure = useAircraftDisclosure({
    airspace: displayAirspace, warning,
    // Pin while settings/details need space, or while live automation is holding output off
    // (Confirm resume / laser-off status). Do not pin for the whole AUTO_OFF mode — that
    // blocked collapse even after optional-ack warnings and clear airspace.
    pinned: settingsOpen || detailsOpen || reporting || sound.unavailable || monitoringPaused ||
      !!(connected && (status?.configurationError || status?.auditUnavailable ||
        (controlsOutput && status?.inhibited)))
  });
  const radius = connected && status?.radiusNm ? `${Number((status.radiusNm * MILES_PER_NM).toFixed(3))} mi` : undefined;
  const laserOff = controlsOutput && !!status?.inhibited;
  const summary = monitoringPaused ? 'Aircraft feed paused — laser off'
    : status?.feedNotice && (airspace === 'CLEAR' || airspace === 'UNKNOWN' || airspace === 'AIRCRAFT_DETECTED')
      ? status.feedNotice
      : quietWarningZone ? 'Monitoring' : airspace === 'CLEAR' ? (status?.activeProvider ? `Clear · ${status.activeProvider}` : 'Clear')
        : airspace === 'POTENTIAL_HAZARD' || airspace === 'AIRCRAFT_DETECTED'
          ? radius && status?.insideProtectedRadius
            ? `Aircraft within ${radius}${laserOff ? ', laser off' : ''}`
            : radius ? (airspace === 'POTENTIAL_HAZARD' ? `Possible aircraft entry into ${radius} zone` : `Aircraft near ${radius} zone`)
              : LABELS[airspace]
          : airspace === 'UNKNOWN' ? 'No data — status unknown' : LABELS[airspace];
  const tone = monitoringPaused ? 'neutral'
    : airspace === 'CLEAR' && !warning ? 'clear' : airspace === 'POTENTIAL_HAZARD' ? 'danger'
      : warning || airspace === 'UNKNOWN' || (!quietWarningZone && airspace === 'AIRCRAFT_DETECTED') ? 'caution' : 'neutral';
  const statusLabel = monitoringPaused ? summary : airspace === 'CLEAR' && radius ? `Clear · ${radius}` : summary;
  const announcement = warning && !warning.acknowledgedBy ? `${ANNOUNCEMENT_PREFIX[warning.severity]}. ${statusLabel}` : statusLabel;

  if (!showAircraftControl(status, connected) && !(adminToken && settingsOpen)) return null;

  const toolbarTone = monitoringPaused ? 'neutral'
    : airspace === 'UNKNOWN' || (!quietWarningZone && airspace === 'AIRCRAFT_DETECTED') ? 'caution'
      : airspace === 'POTENTIAL_HAZARD' || (!quietWarningZone && connected && status?.insideProtectedRadius) ? 'danger' : 'neutral';
  const toggle = !!status && airspace !== 'DISABLED' && (
    <AircraftToolbarButton label={statusLabel} tone={toolbarTone} buttonRef={toolbarButton}
      expanded={disclosure.expanded} canCollapse={disclosure.canCollapse}
      onToggle={() => {
        if (disclosure.expanded) disclosure.collapse();
        else {
          moveDisclosureFocus.current = true;
          disclosure.expand();
        }
      }} />
  );

  const card = (
    <AircraftStatusCard title={summary} tone={tone} mode={modeLabel} radius={radius}
      actions={<div className="flex flex-wrap items-center gap-0.5 rounded-xl bg-black/20 p-0.5">
        {disclosure.canCollapse && <button type="button" ref={focusDisclosureButton} aria-label="Collapse aircraft status" aria-expanded
          className={SECONDARY_ACTION} onClick={() => {
            disclosure.collapse();
            toolbarButton.current?.focus({ preventScroll: true });
          }}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="m4 10 4-4 4 4" />
          </svg>
        </button>}
        {!settingsOpen && airspace !== 'DISABLED' && <button type="button" aria-pressed={sound.enabled}
          aria-label={sound.enabled ? 'Mute aircraft alerts' : 'Enable aircraft sound'}
          className={SECONDARY_ACTION} onClick={() => void sound.toggle()}>
          {sound.enabled ? 'Mute' : 'Enable sound'}
        </button>}
        {adminToken && <button type="button" ref={settingsButton} aria-label="Aircraft settings" aria-expanded={settingsOpen}
          aria-controls={settingsOpen ? 'aircraft-settings-panel' : undefined} className={SECONDARY_ACTION}
          onClick={() => settingsOpen ? closeSettings() : onSettingsOpenChange?.(true)}>Settings</button>}
        {!settingsOpen && <button type="button" aria-label="Aircraft details" aria-expanded={detailsOpen} className={SECONDARY_ACTION}
          onClick={() => setDetailsOpen(!detailsOpen)}>Details</button>}
        {warning && status?.falsePositiveReporting && <button type="button" aria-label="Report false positive" className={SECONDARY_ACTION}
          onClick={() => setReport({ warningId: warning.id, note: '' })}>Report</button>}
      </div>}
      warningAction={warning && warningNeedsAcknowledgement(warning) && <button type="button"
        className={`mt-2 min-h-11 w-full rounded-xl px-3 text-base font-semibold text-slate-950 focus-visible:ring-2 focus-visible:ring-white ${tone === 'danger' ? 'bg-rose-300 hover:bg-rose-200' : 'bg-amber-200 hover:bg-amber-100'}`}
        onClick={() => send({ type: 'aircraft_acknowledge', warningId: warning.id })}>
        Acknowledge warning
      </button>}>
      {warning?.acknowledgedBy && <p className="mt-2 text-sm text-slate-300">Acknowledged by {warning.acknowledgedBy}</p>}
      {monitoringPaused && adminToken && <button type="button" className={`${SECONDARY_ACTION} mt-2`}
        onClick={() => {
          void fetch('/api/admin/aircraft-lockout', {
            method: 'PATCH',
            headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ enabled: true })
          }).then(response => {
            if (response.ok) send({ type: 'aircraft_feed_pause', paused: false });
          });
        }}>
        Resume feed
      </button>}
      {monitoringPaused && !adminToken && <p className="mt-2 text-sm text-slate-300">
        Open Settings to resume the aircraft feed. Lasers stay off while the feed is paused.
      </p>}
      {connected && status && controlsOutput && !monitoringPaused && <button type="button" className={SECONDARY_ACTION}
        onClick={() => send({ type: 'aircraft_manual_blackout', inhibited: !status.inhibited })}>
        {status.inhibited ? 'Confirm resume' : 'Suspend output'}
      </button>}
      {reporting && <form className="mt-2 flex flex-wrap gap-2" onSubmit={event => {
        event.preventDefault();
        if (!report.note.trim()) return;
        send({ type: 'aircraft_false_positive', warningId: warning.id, note: report.note });
        setReport(undefined);
      }}>
        <input aria-label="False-positive report note" placeholder="Describe what you observed" className={`${ADVANCED_INPUT} min-w-0 flex-1`}
          required maxLength={500} value={report.note} onChange={event => setReport({ ...report, note: event.target.value })} />
        <button type="submit" className={SECONDARY_ACTION}>Send report</button>
        <button type="button" className={SECONDARY_ACTION} onClick={() => setReport(undefined)}>Cancel</button>
      </form>}
      {sound.unavailable && !monitoringPaused && <p role="alert">Aircraft sound unavailable in this browser. Keep visual monitoring active.</p>}
      {connected && status?.configurationError && <p role="alert">{status.configurationError}</p>}
      {connected && status?.auditUnavailable && <p role="alert">Aircraft audit write failed. Check the brain logs directory.</p>}
      {connected && status?.budgetWarning && !monitoringPaused && <p className="mt-2 text-sm text-amber-200/90">{status.budgetWarning}</p>}
      <div hidden={!detailsOpen || settingsOpen} className="mt-2 max-h-[26dvh] space-y-1 overflow-auto rounded-xl border border-white/10 bg-black/20 p-3 text-sm text-slate-300">
        <p>
          {monitoringPaused ? 'Aircraft feed paused — no provider requests until you resume.' : LABELS[airspace] ?? LABELS.UNKNOWN}
          {!connected ? ' · Disconnected' : status?.activeProvider || status?.source ? ` · Active: ${status.activeProvider ?? status.source}` : ''}
          {warning ? ` · Priority: ${warning.severity}` : ''}
          {connected && airspace === 'UNKNOWN' && status?.providers?.length === 0 ? ' · No feed configured' : ''}
          {connected && status?.lastSnapshotAtMs !== undefined &&
            <span title={new Date(status.lastSnapshotAtMs).toISOString()}>
              {' · '}Last data {Math.max(0, Math.floor((Date.now() - status.lastSnapshotAtMs) / 1000))} s ago
            </span>}
        </p>
        {mode === 'WARNING_ONLY' && status?.configuredMode && status.configuredMode !== 'WARNING_ONLY' && <p>
          {status.configuredMode} is replay only
        </p>}
        {connected && !!status?.missingTrackIds?.length && <p>Position no longer reported for {status.missingTrackIds.length} nearby track(s).</p>}
        {connected && !!status?.providers?.length && <p>
          Feeds: {status.providers.map(({ id, health, untilMs }) => {
            const until = untilMs && untilMs > Date.now()
              ? ` until ${new Date(untilMs).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` : '';
            return `${id}: ${health.replaceAll('-', ' ')}${until}`;
          }).join(' · ')}
        </p>}
        {connected && !!status?.feedUsage?.length && <div className="space-y-1 pt-1">
          <p className="font-medium text-slate-200">Feed usage</p>
          {status.feedUsage.map(entry => {
            const reset = entry.resetAtMs
              ? new Date(entry.resetAtMs).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : undefined;
            const poll = entry.pacedPollIntervalMs ?? entry.pollIntervalMs;
            return <p key={entry.id}>
              {entry.id}{entry.active ? ' (active)' : ''}: {entry.requestsToday}
              {entry.dailyLimit !== undefined ? ` / ${entry.dailyLimit}` : ''} today
              {entry.remaining !== undefined ? `, ${entry.remaining} left` : ''}
              {reset ? `, resets ${reset}` : ''}
              {` · poll ${(poll / 1000).toFixed(poll % 1000 ? 1 : 0)}s`}
              {entry.projection ? ` · ${entry.projection}` : ''}
              {entry.budgetWarning ? ` · ${entry.budgetWarning}` : ''}
            </p>;
          })}
        </div>}
      </div>
    </AircraftStatusCard>
  );

  return (
    <div className={settingsOpen ? 'flex min-h-0 flex-1 flex-col' : 'shrink-0'}>
      {flashWarning && flash && <div key={flashWarning.id} aria-hidden="true"
        className="aircraft-warning-flash pointer-events-none fixed inset-0 z-50 border-8 opacity-0"
        style={{ borderColor: flash.color, animationDuration: `${flash.periodMs}ms`, animationIterationCount: flash.count,
          '--aircraft-flash-opacity': flash.opacity } as CSSProperties} />}
      <span className="sr-only" role="status">Aircraft safety: {announcement}</span>
      {toolbarContainer ? createPortal(toggle, toolbarContainer) : toolbarContainer === undefined ? toggle : null}
      {disclosure.expanded && card}
      {adminToken && settingsOpen && <AircraftSettingsDialog close={closeSettings}>
        <AircraftSettings key={adminToken} token={adminToken} />
      </AircraftSettingsDialog>}
    </div>
  );
}
