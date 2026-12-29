import { ArrowDown, ArrowUp, Plane, RefreshCw, RotateCcw, Save } from 'lucide-react';
import * as React from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  ADSB_LOL_APPROACH, ADSB_LOL_TOWER, freshnessFor, pollBudget, pollSecondsFor, REMOTE_PROVIDERS,
  type RequestLimits, requestsLeft
} from '@/renderer/lib/aircraft-budget';
import {
  type AircraftDraft, draftFrom, FIELD_DEFAULTS, liveLaserResponse, miles, moveProvider,
  policyFrom, POLL_UNITS, pollDisplay, pollSeconds, type PollUnit, PROVIDER_IDS, PROVIDER_INFO, radiusInNm, toggleProvider,
  WARNING_FLASH_DEFAULTS, withDefaults
} from '@/renderer/lib/aircraft-form';
import { PLANNING_SPEEDS, timing, warningRadiusFor } from '@/renderer/lib/aircraft-timing';
import type { AircraftAdminPatch, AircraftAdminView, AircraftFeedActivity } from '@/types/ipc';

import { AircraftBasicsFields, AircraftMonitoringSwitch } from '../../../../ui/src/components/aircraft-basics';
import { AircraftMap } from './aircraft-map';
import { AircraftRadius } from './aircraft-radius';

const CREDENTIALS = [
  { name: 'adsbLolApiKey', label: 'adsb.lol API key', provider: 'adsb-lol' },
  { name: 'openSkyClientId', label: 'OpenSky client ID', provider: 'opensky' },
  { name: 'openSkyClientSecret', label: 'OpenSky client secret', provider: 'opensky' }
] as const;
const LIMITS_KEY = 'wavegrid-aircraft-limits';
/** How often the feed activity and map re-read the brain's log. No provider request is made. */
const ACTIVITY_REFRESH_MS = 15_000;
const CARD = 'max-w-3xl space-y-4 rounded-lg border px-4 py-4';
const SELECT = 'border-input min-h-11 rounded-md border bg-transparent px-2 text-sm';
const POLL_PRESETS = [5, 15, 30, 60, 120];
const HOLD_PRESETS = [{ seconds: 0, label: 'On exit' }, { seconds: 10, label: '10 s' },
  { seconds: 120, label: '2 min' }, { seconds: 300, label: '5 min' }];

function ago(atMs: number, nowMs: number): string {
  const seconds = Math.max(0, Math.round((nowMs - atMs) / 1000));
  if (seconds < 90) return `${seconds}s ago`;
  if (seconds < 5400) return `${Math.round(seconds / 60)} min ago`;
  return `${Math.round(seconds / 3600)} h ago`;
}

function hours(value: number): string {
  if (!Number.isFinite(value)) return 'all day';
  const minutes = Math.round(value * 60);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

function readLimits(): RequestLimits {
  try {
    const stored = JSON.parse(localStorage.getItem(LIMITS_KEY) ?? 'null') as Partial<RequestLimits> | null;
    if (stored && Number(stored.perDay) > 0 && Number(stored.perHour) >= 0) {
      return { perDay: Number(stored.perDay), perHour: Number(stored.perHour) };
    }
  } catch { /* Fall through to the tower sponsor default. */ }
  return ADSB_LOL_TOWER;
}

/** Electron prefixes a rejected invoke with the channel; show only the reason. */
function reason(error: unknown): string {
  const message = error instanceof Error ? error.message : 'Could not save aircraft settings.';
  return message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '').replace(/^aircraftLockout:\s*/, '');
}

function NumberField({ id, label, hint, value, onChange, placeholder }: {
  id: string; label: string; hint?: string; value: string; onChange(value: string): void; placeholder?: string;
}) {
  return (
    <div className='flex flex-col gap-1.5'>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type='number' step='any' className='h-11 w-36' value={value} placeholder={placeholder}
        onChange={event => onChange(event.target.value)} />
      {hint && <span className='text-muted-foreground text-xs'>{hint}</span>}
    </div>
  );
}

function Check({ id, label, checked, onChange, disabled }: {
  id: string; label: React.ReactNode; checked: boolean; onChange(checked: boolean): void; disabled?: boolean;
}) {
  return (
    <label htmlFor={id} className='flex min-h-9 cursor-pointer items-start gap-2 text-sm'>
      <input id={id} type='checkbox' className='mt-0.5 size-4 accent-sky-400' checked={checked} disabled={disabled}
        onChange={event => onChange(event.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

function Activity({ activity, nowMs, running, pollMs }: {
  activity?: AircraftFeedActivity; nowMs: number; running: boolean; pollMs: number;
}) {
  const poll = activity?.lastPoll;
  const next = poll && Math.ceil((poll.atMs + pollMs - nowMs) / 1000);
  return (
    <dl className='grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm'>
      <dt className='text-muted-foreground'>Last poll</dt>
      <dd>{poll
        ? `${poll.source} · ${poll.ok ? `${poll.tracks ?? 0} aircraft in the feed area` : poll.diagnostic ?? 'failed'} · ${ago(poll.atMs, nowMs)}`
        : activity ? 'No polls logged yet' : 'Unavailable'}</dd>
      <dt className='text-muted-foreground'>Next poll (estimate)</dt>
      <dd>{!activity ? 'Unavailable' : !running ? '—' : next === undefined ? 'Waiting for a recorded poll'
        : next <= 0 ? 'Due or backing off' : `In ~${next} s`}</dd>
      <dt className='text-muted-foreground'>API polls logged</dt>
      <dd>{activity ? `${activity.attemptsThisHour ?? 0} this hour · ${activity.attemptsToday ?? 0} today (UTC)` : 'Unavailable'}</dd>
    </dl>
  );
}

function SecretRow({ label, status, busy, onSave }: {
  label: string; status?: AircraftAdminView['secrets'][string]; busy: boolean; onSave(value: string | null): Promise<boolean>;
}) {
  const [value, setValue] = React.useState('');
  const id = React.useId();
  const locked = busy || !!status?.environment;
  return (
    <div className='flex flex-wrap items-end gap-2'>
      <div className='flex flex-col gap-1.5'>
        <Label htmlFor={id}>{label}</Label>
        <Input id={id} type='password' autoComplete='new-password' className='w-64' value={value} disabled={locked}
          placeholder={status?.set ? `Set${status.last4 ? ` (ends ${status.last4})` : ''}` : 'Not set'}
          onChange={event => setValue(event.target.value)} />
      </div>
      <Button size='sm' variant='outline' disabled={locked || !value.trim()}
        onClick={() => void onSave(value).then(saved => { if (saved) setValue(''); })}>Save key</Button>
      <Button size='sm' variant='ghost' disabled={locked || !status?.set} onClick={() => void onSave(null)}>Clear</Button>
      {status?.environment && <span className='text-muted-foreground pb-2 text-xs'>Set by an environment variable on the brain.</span>}
    </div>
  );
}

interface AircraftRouteProps {
  project: string | null;
  /** This laptop is running the brain for `project` right now. */
  brainLive: boolean;
  onRestartBrain(): Promise<void>;
}

/**
 * Aircraft — everything an admin sets up for aircraft monitoring: where the
 * site is, which feeds to trust and their keys, how often to ask them, and how
 * that spends a provider's request allowance. The show the brain serves keeps
 * only the operator's status button and warning card.
 */
export function AircraftRoute({ project, brainLive, onRestartBrain }: AircraftRouteProps) {
  const [view, setView] = React.useState<AircraftAdminView | null>(null);
  const [draft, setDraft] = React.useState<AircraftDraft>(() => draftFrom());
  const [pollUnit, setPollUnit] = React.useState<PollUnit>('seconds');
  const [pollEdit, setPollEdit] = React.useState<{ value: string; seconds: string }>();
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState('');
  const [needsRestart, setNeedsRestart] = React.useState(false);
  const [liveOutputRestartRequired, setLiveOutputRestartRequired] = React.useState(false);
  const [limits, setLimits] = React.useState<RequestLimits>(readLimits);
  const [coverHours, setCoverHours] = React.useState('6');
  const [nowMs, setNowMs] = React.useState(() => Date.now());

  const adopt = React.useCallback((next: AircraftAdminView | null) => {
    setView(next);
    setDraft(draftFrom(next?.config));
    setPollEdit(undefined);
    setNowMs(Date.now());
  }, []);

  const load = React.useCallback(async () => {
    if (!project) return adopt(null);
    setBusy(true);
    try {
      adopt(await window.wavegrid.aircraft.get(project));
    } finally {
      setBusy(false);
    }
  }, [project, adopt]);

  React.useEffect(() => {
    setMessage('');
    setNeedsRestart(false);
    setLiveOutputRestartRequired(false);
    void load();
  }, [load]);

  // Keep activity and the map current without touching what is being edited.
  const local = view?.location === 'local';
  React.useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  React.useEffect(() => {
    if (!project || !local) return;
    const timer = setInterval(() => {
      void window.wavegrid.aircraft.get(project).then(next => {
        if (!next?.activity) return;
        setView(previous => previous && previous.project === next.project ? { ...previous, activity: next.activity } : previous);
        setNowMs(Date.now());
      }).catch(() => undefined);
    }, ACTIVITY_REFRESH_MS);
    return () => clearInterval(timer);
  }, [project, local]);

  if (!project) {
    return (
      <Empty className='m-4'>
        <EmptyHeader>
          <EmptyMedia variant='icon'><Plane /></EmptyMedia>
          <EmptyTitle>No project selected</EmptyTitle>
          <EmptyDescription>Choose a project to set up aircraft monitoring.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const saved = view?.config;
  const savedOn = saved?.enabled === true;
  const { policy, error } = policyFrom(draft, saved);
  const dirty = JSON.stringify(draft) !== JSON.stringify(draftFrom(saved));
  const set = (patch: Partial<AircraftDraft>) => { setDraft(previous => ({ ...previous, ...patch })); setMessage(''); };
  const remote = view?.location === 'remote';
  const unreachable = remote && !!view?.error && !view.configured && !Object.keys(view.secrets).length;

  async function send(patch: AircraftAdminPatch, done: string, restart: boolean): Promise<boolean> {
    if (!project) return false;
    setBusy(true);
    setMessage('');
    try {
      const next = await window.wavegrid.aircraft.save(project, patch);
      if (next?.error) {
        setMessage(next.error);
        return false;
      }
      // A key or switch saved on its own must not discard unsaved policy edits.
      if (patch.config !== undefined) adopt(next);
      else {
        setView(next);
        const enabled = patch.enabled;
        if (enabled !== undefined) setDraft(previous => ({ ...previous, enabled }));
      }
      if (patch.enabled !== undefined) setLiveOutputRestartRequired(next?.liveOutputRestartRequired === true);
      setMessage(next?.liveOutputRestartRequired ? 'Monitoring is on. Restart the brain to apply live shutoff.' :
        patch.enabled !== undefined && !next?.monitoringApplied
          ? 'Monitoring setting saved. It applies when the brain starts or restarts.' : done);
      if (restart && (patch.enabled === undefined || !next?.monitoringApplied)) setNeedsRestart(true);
      return true;
    } catch (failure) {
      setMessage(reason(failure));
      return false;
    } finally {
      setBusy(false);
    }
  }

  function setMonitoring(enabled: boolean) {
    if (!saved) {
      set({ enabled });
      if (enabled) setMessage('Set a site and protected radius, then save to enable polling.');
      return;
    }
    void send({ enabled }, enabled ? 'Monitoring enabled.' : 'Monitoring disabled.', true);
  }

  const pollMs = Number(draft.pollSec || '5') * 1000;
  const budget = pollBudget(pollMs > 0 ? pollMs : 5000, limits);
  const used = view?.activity?.requestsToday['adsb-lol'];
  const left = requestsLeft(limits, used ?? 0);
  const suggested = pollSecondsFor(left, Number(coverHours) || 0, limits);
  const fresh = freshnessFor(pollMs);
  const staleBetweenPolls = draft.providers.some(id => REMOTE_PROVIDERS.includes(id)) &&
    ((draft.positionAgeSec !== '' && Number(draft.positionAgeSec) * 1000 < pollMs) ||
      (draft.positionAgeSec === '' && pollMs > 15_000));
  const applyPoll = (seconds: number) => {
    const next = freshnessFor(seconds * 1000);
    setPollEdit(undefined);
    set({
      pollSec: String(seconds),
      feedAgeSec: String(Math.max(Number(draft.feedAgeSec) || 0, next.maxSnapshotAgeMs / 1000)),
      positionAgeSec: String(Math.max(Number(draft.positionAgeSec) || 0, next.maxPositionAgeMs / 1000))
    });
  };
  const number = (value: string) => value.trim() === '' ? undefined : Number(value);
  const mapRadiusNm = policy?.radiusNm ?? (draft.radiusMi === '' ? undefined : radiusInNm(draft.radiusMi, saved?.radiusNm));
  const defaultWarningNm = mapRadiusNm === undefined ? undefined : Math.min(200, mapRadiusNm * 1.5);
  const mapWarningNm = policy?.warningRadiusNm ?? (draft.warningRadiusMi === '' ? defaultWarningNm : radiusInNm(draft.warningRadiusMi, saved?.warningRadiusNm));
  const radiusMax = Math.min(Number(miles(200)),
    Math.max(25, Math.ceil(Number(draft.radiusMi)), Math.ceil(Number(draft.warningRadiusMi || miles(defaultWarningNm)))));
  const setProtectedRadius = (radiusMi: string) => {
    set({ radiusMi, ...(draft.warningRadiusMi !== '' && Number(draft.warningRadiusMi) < Number(radiusMi)
      ? { warningRadiusMi: radiusMi } : {}) });
  };
  const liveLasers = draft.liveAutomation && draft.autoOff;
  const warningAction = draft.proximitySeverity === 'none' ? 'none' : draft.warningFlash && draft.warningFlash.enabled !== false ? 'flash' : 'warn';
  const updateFlash = (change: NonNullable<AircraftDraft['warningFlash']>) => set({ warningFlash: { ...draft.warningFlash, ...change } });
  const [noticeSec, setNoticeSec] = React.useState('30');
  const lookahead = number(draft.lookaheadSec) ?? 30;
  const canTime = mapRadiusNm !== undefined && mapRadiusNm > 0 && mapWarningNm !== undefined && pollMs > 0;
  const saveLimits = (next: RequestLimits) => {
    setLimits(next);
    localStorage.setItem(LIMITS_KEY, JSON.stringify(next));
  };

  return (
    <div className='flex flex-col gap-4 p-4'>
      <section className={CARD}>
        <AircraftMonitoringSwitch checked={draft.enabled} disabled={busy || unreachable || !view} onChange={setMonitoring} />
        <div className='flex flex-wrap items-center gap-2 text-sm'>
          <span className='font-medium'>Polling</span>
          <Badge variant={savedOn && !needsRestart && brainLive ? 'default' : 'outline'}>
            {needsRestart && (remote || brainLive) ? 'Restart required' : !savedOn ? 'Off'
              : remote ? 'Configured on' : brainLive ? 'On' : 'Brain stopped'}
          </Badge>
        </div>
        <Activity activity={view?.activity}
          running={savedOn && brainLive && !needsRestart} nowMs={nowMs} pollMs={saved?.pollIntervalMs ?? 5000} />
      </section>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div className='flex flex-wrap items-center gap-2'>
          <Plane className='size-4' />
          <span className='font-medium'>Aircraft monitoring</span>
          <Badge variant='outline'>{liveOutputRestartRequired ? 'Live shutoff pending restart'
            : saved?.liveAutomation ? 'Live output automation' : 'Warnings only'}</Badge>
        </div>
        <div className='flex items-center gap-2'>
          <Button variant='ghost' size='sm' disabled={busy} onClick={() => void load()}><RefreshCw />Refresh</Button>
          <Button variant='ghost' size='sm' disabled={busy || unreachable} onClick={() => {
            setDraft(withDefaults(draft));
            setMessage('Optional settings are back to their defaults. Site, radius and feeds are unchanged. Review, then Save.');
          }}>Reset to defaults</Button>
          {dirty && <Button variant='ghost' size='sm' disabled={busy} onClick={() => setDraft(draftFrom(saved))}><RotateCcw />Revert</Button>}
          <Button size='sm' className='min-h-11 px-4' disabled={busy || unreachable || !dirty || !policy}
            onClick={() => void send({ config: policy }, 'Saved.', true)}><Save />Save</Button>
        </div>
      </div>

      <p className='text-muted-foreground max-w-3xl text-sm'>
        {remote ? 'Restart the remote brain after saving to apply changes.' : 'Saved changes apply the next time the brain starts.'}
      </p>

      {(message || error || needsRestart || liveOutputRestartRequired) && (
        <div role='status' className='flex max-w-3xl flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-sm'>
          <span className={dirty && error && !message ? 'text-destructive' : ''}>{message || (dirty ? error : '') || 'Saved.'}</span>
          {(needsRestart || liveOutputRestartRequired) && !remote && brainLive && (
            <Button size='sm' variant='outline' disabled={busy} onClick={() => {
              setBusy(true);
              void onRestartBrain().then(() => {
                setNeedsRestart(false);
                setLiveOutputRestartRequired(false);
                setMessage('Brain restarted. New settings are live.');
              })
                .catch(() => setMessage('Could not restart the brain.')).finally(() => { setBusy(false); void load(); });
            }}>Restart brain now</Button>
          )}
          {(needsRestart || liveOutputRestartRequired) && (remote || !brainLive) && (
            <span className='text-muted-foreground'>{remote ? 'Takes effect when that brain restarts.' : 'Takes effect the next time the brain starts.'}</span>
          )}
        </div>
      )}

      {unreachable ? (
        <section className={CARD}><p className='text-destructive text-sm'>{view?.error}</p></section>
      ) : <>
        <section className={CARD}>
          <h2 className='font-medium'>Aircraft feed</h2>
          <p className='text-muted-foreground text-sm'>Sources: {draft.providers.map(id => PROVIDER_INFO[id].label).join(', ') || 'None'}</p>
          <details className='space-y-2'>
            <summary className='min-h-11 cursor-pointer pt-2 text-sm font-medium'>Configure sources and API keys</summary>
            <p className='text-muted-foreground text-xs'>The first healthy source is primary. Any source can report a hazard.</p>
            {PROVIDER_IDS.map(id => {
              const index = draft.providers.indexOf(id);
              return (
                <div key={id} className='flex flex-wrap items-start justify-between gap-2'>
                  <Check id={`air-provider-${id}`} checked={index !== -1} onChange={on => set({ providers: toggleProvider(draft.providers, id, on) })}
                    label={<><span className='font-medium'>{PROVIDER_INFO[id].label}</span>
                      <span className='text-muted-foreground block text-xs'>{PROVIDER_INFO[id].note}</span></>} />
                  {index !== -1 && (
                    <span className='flex items-center gap-1 text-xs'>
                      <span className='text-muted-foreground'>Priority {index + 1}</span>
                      <Button size='icon' variant='ghost' aria-label={`Move ${id} up`} disabled={index === 0}
                        onClick={() => set({ providers: moveProvider(draft.providers, index, -1) })}><ArrowUp /></Button>
                      <Button size='icon' variant='ghost' aria-label={`Move ${id} down`} disabled={index === draft.providers.length - 1}
                        onClick={() => set({ providers: moveProvider(draft.providers, index, 1) })}><ArrowDown /></Button>
                    </span>
                  )}
                </div>
              );
            })}
            {draft.providers.includes('readsb') && (
              <div className='flex flex-col gap-1.5'>
                <Label htmlFor='air-readsb'>Receiver file path or loopback URL</Label>
                <Input id='air-readsb' value={draft.readsb} placeholder='/run/readsb/aircraft.json' onChange={event => set({ readsb: event.target.value })} />
              </div>
            )}
            <div className='space-y-3 border-t pt-4'>
              <h3 className='text-sm font-medium'>Keys</h3>
              {CREDENTIALS.map(({ name, label, provider }) => (
                <SecretRow key={name} label={label} busy={busy} status={view?.secrets[name]}
                  onSave={value => send({ secrets: { [name]: value } }, value === null ? `${label} cleared.` : `${label} saved.`,
                    draft.providers.includes(provider))} />
              ))}
            </div>
          </details>
          <h3 className='text-sm font-medium'>Poll rate</h3>
          <div className='flex flex-wrap gap-4'>
            <NumberField id='air-poll' label={POLL_UNITS[pollUnit]}
              value={pollEdit?.seconds === draft.pollSec ? pollEdit.value : pollDisplay(draft.pollSec, pollUnit)}
              placeholder={pollDisplay('5', pollUnit)} hint={`Default ${FIELD_DEFAULTS.pollSec} between polls`} onChange={value => {
                const pollSec = pollSeconds(value, pollUnit);
                setPollEdit({ value, seconds: pollSec });
                set({ pollSec });
              }} />
            <div className='flex flex-col gap-1.5'>
              <Label htmlFor='air-poll-unit'>Rate unit</Label>
              <select id='air-poll-unit' className={SELECT} value={pollUnit} onChange={event => {
                setPollUnit(event.target.value as PollUnit);
                setPollEdit(undefined);
              }}>
                {Object.entries(POLL_UNITS).map(([unit, label]) => <option key={unit} value={unit}>{label}</option>)}
              </select>
            </div>
          </div>
          <div className='flex flex-wrap gap-2' role='group' aria-label='Poll rate presets'>
            {POLL_PRESETS.map(seconds => (
              <Button key={seconds} variant='outline' className='min-h-11' aria-pressed={pollMs === seconds * 1000}
                onClick={() => applyPoll(seconds)}>
                {pollDisplay(String(seconds), pollUnit)} {pollUnit === 'seconds' ? 's' : pollUnit === 'hourly' ? '/ hr' : '/ day'}
              </Button>
            ))}
          </div>
          <details className='space-y-2'>
            <summary className='min-h-11 cursor-pointer pt-2 text-sm font-medium'>Feed freshness</summary>
            <div className='flex flex-wrap gap-4'>
              <NumberField id='air-feed-age' label='Feed is fresh for (s)' value={draft.feedAgeSec} placeholder='2 × poll' hint={`Default ${FIELD_DEFAULTS.feedAgeSec}`} onChange={feedAgeSec => set({ feedAgeSec })} />
              <NumberField id='air-position-age' label='Position is fresh for (s)' value={draft.positionAgeSec} placeholder='15' hint={`Default ${FIELD_DEFAULTS.positionAgeSec}`} onChange={positionAgeSec => set({ positionAgeSec })} />
            </div>
            {staleBetweenPolls && (
              <p className='text-sm'>
              Positions go stale before the next poll arrives, so the status will drop to unknown between polls.{' '}
                <Button size='sm' variant='outline' onClick={() => set({
                  feedAgeSec: String(fresh.maxSnapshotAgeMs / 1000), positionAgeSec: String(fresh.maxPositionAgeMs / 1000)
                })}>Match freshness to the poll</Button>
              </p>
            )}
          </details>

          {draft.providers.includes('adsb-lol') && (
            <details className='space-y-3'>
              <summary className='min-h-11 cursor-pointer pt-2 text-sm font-medium'>Feed usage · adsb.lol</summary>
              <p className='text-muted-foreground text-xs'>
                Commercial shows need an adsb.lol sponsor key (tower 7,200/day or approach 18,000/day).
                Free and feeder keys are personal/non-commercial only. Set <span className='font-mono'>dailyRequestLimit</span> in
                policy JSON to cap below the plan, or use these fields for planning. Quota reset follows the provider&apos;s
                Retry-After / reset headers (epoch-aligned 24h bucket), not local midnight.
              </p>
              <div className='flex flex-wrap gap-2'>
                <Button size='sm' variant='outline' onClick={() => saveLimits(ADSB_LOL_TOWER)}>Tower 7,200/day</Button>
                <Button size='sm' variant='outline' onClick={() => saveLimits(ADSB_LOL_APPROACH)}>Approach 18,000/day</Button>
              </div>
              <div className='flex flex-wrap gap-4'>
                <NumberField id='air-limit-day' label='Daily request limit' value={String(limits.perDay)}
                  onChange={value => Number(value) > 0 && saveLimits({ ...limits, perDay: Number(value) })} />
                <NumberField id='air-limit-hour' label='Requests per hour' value={String(limits.perHour)} hint='0 for no hourly limit'
                  onChange={value => Number(value) >= 0 && saveLimits({ ...limits, perHour: Number(value) })} />
              </div>
              <p className='text-sm'>
                Asking every {draft.pollSec || '5'} s is {Math.round(budget.requestsPerHour)} requests an hour
                (~{Math.round(budget.requestsPerHour * 24).toLocaleString('en-US')}/day).{' '}
                {budget.overHourlyCap
                  ? <span className='text-destructive'>That is over the hourly limit: the feed will answer for about {Math.round(budget.minutesPerHour)} minutes of each hour and be blind for the rest.</span>
                  : Number.isFinite(budget.hoursOfCoverage)
                    ? `A full day's allowance lasts ${hours(budget.hoursOfCoverage)}, then the feed fails over or waits for the provider reset.`
                    : 'That fits inside a full day\'s allowance.'}
              </p>
              {used !== undefined && (
                <p className='text-sm'>Used this quota window: <span className='font-mono'>{used}</span> of {limits.perDay}, leaving <span className='font-mono'>{left}</span>.
                  {view?.activity?.rateLimitedToday ? ` The provider refused requests ${view.activity.rateLimitedToday} time(s) today.` : ''}</p>
              )}
              <div className='flex flex-wrap items-end gap-3'>
                <NumberField id='air-cover' label='Make it last (hours)' value={coverHours} onChange={setCoverHours} />
                <Button size='sm' variant='outline' disabled={!(Number(coverHours) > 0)} onClick={() => applyPoll(suggested)}>
                  Ask every {suggested} s
                </Button>
              </div>
              <p className='text-muted-foreground text-xs'>
                Slower polling means less warning before a plane arrives. Pause the feed on idle laptops so they do not burn quota.
                When only adsb.lol is configured, WaveGrid adds adsb.fi as an emergency failover (non-commercial license) unless
                you set <span className='font-mono'>implicitFallback: false</span>.
              </p>
            </details>
          )}
          {draft.providers.includes('adsb-fi') && (
            <p className='text-muted-foreground text-xs'>
              adsb.fi is labeled as an emergency fallback only — its public API is personal/non-commercial.
              Prefer a licensed backup (readsb on site, OpenSky with a written license, or another paid feed) for commercial shows.
            </p>
          )}
        </section>

        <section className={CARD}>
          <Tabs defaultValue='warning' className='gap-3'>
            <TabsList aria-label='Aircraft zones' className='h-auto'>
              <TabsTrigger value='warning' className='min-h-11 text-amber-400 data-[active]:text-amber-400'>Warning zone</TabsTrigger>
              <TabsTrigger value='protected' className='min-h-11 text-red-400 data-[active]:text-red-400'>Protected zone</TabsTrigger>
            </TabsList>
            <TabsContent value='warning' className='space-y-4'>
              <AircraftRadius zone='warning' value={draft.warningRadiusMi} fallback={miles(defaultWarningNm)} max={radiusMax}
                min={Number(draft.radiusMi) > 0 ? Math.min(radiusMax, Number(draft.radiusMi)) : undefined}
                disabled={busy} onChange={warningRadiusMi => set({ warningRadiusMi })} />
              <label className='flex flex-col gap-1.5 font-medium text-amber-400'>
                When in the warning zone
                <select className={`${SELECT} text-foreground min-h-11 w-fit max-w-full`}
                  value={warningAction}
                  disabled={busy}
                  onChange={event => {
                    const action = event.target.value;
                    set({
                      proximitySeverity: action === 'none' ? 'none' : draft.proximitySeverity === 'warning' ? 'warning' : 'advisory',
                      warningFlash: draft.warningFlash || action === 'flash' ? { ...draft.warningFlash, enabled: action === 'flash' } : undefined
                    });
                  }}>
                  <option value='none'>Nothing</option>
                  <option value='warn'>Show warning</option>
                  <option value='flash'>Show warning + flash screen</option>
                </select>
              </label>
              {warningAction !== 'none' && <div className='flex flex-wrap gap-4'>
                <div className='flex flex-col gap-1.5'>
                  <Label htmlFor='air-proximity'>Warning priority</Label>
                  <select id='air-proximity' className={SELECT} value={draft.proximitySeverity}
                    onChange={event => set({ proximitySeverity: event.target.value as AircraftDraft['proximitySeverity'] })}>
                    <option value='advisory'>Advisory</option><option value='warning'>Warning</option>
                  </select>
                </div>
                {warningAction === 'flash' && <>
                  <div className='flex flex-col gap-1.5'>
                    <Label htmlFor='air-flash-color'>Flash color</Label>
                    <Input id='air-flash-color' type='color' className='w-20' value={draft.warningFlash?.color ?? WARNING_FLASH_DEFAULTS.color}
                      onChange={event => updateFlash({ color: event.target.value })} />
                  </div>
                  <NumberField id='air-flash-period' label='Flash period (ms)' value={String(draft.warningFlash?.periodMs ?? '')}
                    placeholder={String(WARNING_FLASH_DEFAULTS.periodMs)} onChange={value => updateFlash({ periodMs: number(value) })} />
                  <NumberField id='air-flash-opacity' label='Flash opacity' value={String(draft.warningFlash?.opacity ?? '')}
                    placeholder={String(WARNING_FLASH_DEFAULTS.opacity)} onChange={value => updateFlash({ opacity: number(value) })} />
                  <NumberField id='air-flash-count' label='Number of pulses' value={String(draft.warningFlash?.count ?? '')}
                    placeholder={String(WARNING_FLASH_DEFAULTS.count)} onChange={value => updateFlash({ count: number(value) })} />
                </>}
              </div>}
            </TabsContent>
            <TabsContent value='protected' className='space-y-4'>
              <AircraftRadius zone='protected' value={draft.radiusMi} max={radiusMax} disabled={busy} onChange={setProtectedRadius} />
              <p className='text-sm font-medium text-red-400'>When in the protected (red) zone</p>
              <p className='text-muted-foreground text-xs'>A protected-zone hazard always warns the operators.</p>
              <Check id='air-live' label='Apply to live lasers' checked={liveLasers} disabled={busy}
                onChange={checked => set(liveLaserResponse(checked))} />
              {liveLasers ? <>
                <div className='border-destructive/50 text-destructive space-y-1 rounded-lg border px-3 py-2 text-xs'>
                  <p className='font-medium'>Output goes dark whenever the sky is not known to be clear.</p>
                  <p>That includes an aircraft inside the protected ring, a feed that is stale, rate-limited or out of quota, and a brain that is
                    starting up{draft.autoOn ? '' : ' or waiting for an operator to press Confirm resume in the Show UI'}.
                    Receivers on other computers also go dark when they lose the brain, once they hold the same saved policy and the brain&apos;s
                    public permit key; until then only the brain blanks the frames it sends.</p>
                </div>
                <p className='text-muted-foreground text-xs'>{draft.autoOn ? 'Output resumes automatically after clearance and the configured hold.'
                  : 'This saved policy requires manual confirmation before resuming. To use automatic resume, turn this setting off and back on.'}</p>
                <div className='space-y-2'>
                  <NumberField id='air-hold' label='Clear hold (s)' value={draft.clearHoldSec} placeholder='10'
                    hint='After a fresh clear observation. Default 10 s.' onChange={clearHoldSec => set({ clearHoldSec })} />
                  <div className='flex flex-wrap gap-2' role='group' aria-label='Clear hold presets'>
                    {HOLD_PRESETS.map(({ seconds, label }) => (
                      <Button key={seconds} variant='outline' className='min-h-11' aria-pressed={Number(draft.clearHoldSec || '10') === seconds}
                        onClick={() => set({ clearHoldSec: String(seconds) })}>{label}</Button>
                    ))}
                  </div>
                </div>
                <div className='flex flex-wrap gap-4'>
                  <NumberField id='air-min-lockout' label='Minimum lockout (s)' value={draft.minLockoutSec} placeholder='0'
                    hint='From the start of a hazard, even if it leaves sooner.' onChange={minLockoutSec => set({ minLockoutSec })} />
                  <NumberField id='air-resume-ramp' label='Resume ramp (s)' value={draft.resumeRampSec} placeholder='0'
                    hint='Live output fades up once permitted; 0 resumes immediately.' onChange={resumeRampSec => set({ resumeRampSec })} />
                </div>
              </> : draft.autoOff && <p className='text-muted-foreground text-xs'>This saved policy still simulates shutoff in offline replays.</p>}
              <p className='text-muted-foreground text-xs'>
                ADS-B does not see every aircraft. Keep observers, the site&apos;s procedures and a physical stop in place either way.
              </p>
            </TabsContent>
          </Tabs>
        </section>

        <details className={CARD}>
          <summary className='min-h-11 cursor-pointer pt-2 font-medium'>Warning time estimate</summary>
          <NumberField id='air-lookahead' label='Look ahead (s)' value={draft.lookaheadSec} placeholder='30' hint={`Default ${FIELD_DEFAULTS.lookaheadSec}`} onChange={lookaheadSec => set({ lookaheadSec })} />
          {canTime ? <>
            <p className='text-muted-foreground text-sm'>
              The brain sees the sky once every {draft.pollSec || '5'} s. This is the worst case for an aircraft flying straight at the site:
              it is just outside the alert distance at one poll and is not seen again until the next.
            </p>
            {warningAction !== 'none' ? <div className='flex flex-wrap items-end gap-3'>
              <NumberField id='air-notice' label='Notice wanted (s)' value={noticeSec} onChange={setNoticeSec} />
            </div> : <p className='text-muted-foreground text-sm'>Warning-zone alerts are off. The estimate uses only the protected zone and look-ahead.</p>}
            <table className='w-full text-sm tabular-nums'>
              <thead className='text-muted-foreground text-left text-xs'>
                <tr><th className='py-1 font-normal'>Aircraft</th><th className='font-normal'>Moves between polls</th>
                  <th className='font-normal'>Worst-case notice</th>
                  {warningAction !== 'none' && <><th className='font-normal'>Warning radius needed</th><th /></>}</tr>
              </thead>
              <tbody>
                {PLANNING_SPEEDS.map(({ label, speedKt }) => {
                  const base = { protectedNm: mapRadiusNm as number, pollSec: pollMs / 1000, lookaheadSec: lookahead, speedKt };
                  const t = timing({ ...base, warningNm: warningAction === 'none' ? undefined : mapWarningNm });
                  const want = Number(noticeSec) > 0 ? Number(noticeSec) : 0;
                  const needed = warningRadiusFor(base, want);
                  const enough = t.worstNoticeSec >= want && t.worstNoticeSec > 0;
                  return (
                    <tr key={label} className='border-t'>
                      <td className='py-1.5'>{label} <span className='text-muted-foreground'>· {speedKt} kt</span></td>
                      <td>{t.nmPerPoll.toFixed(1)} NM</td>
                      <td className={enough ? '' : 'text-destructive font-medium'}>
                        {t.worstNoticeSec > 0 ? `${Math.round(t.worstNoticeSec)} s` : 'None: can be inside first'}
                      </td>
                      {warningAction !== 'none' && <><td>{needed.toFixed(1)} NM</td>
                        <td className='text-right'>
                          {!enough && <Button size='sm' variant='outline' onClick={() => set({ warningRadiusMi: miles(needed) })}>Use {needed.toFixed(1)} NM</Button>}
                        </td></>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className='text-muted-foreground text-xs'>
              Notice is the time from the first alert until the aircraft reaches the protected ring. A faster poll, a wider warning radius
              or a longer look-ahead all add notice. Feed delay is not included, so real notice is shorter, and an aircraft with no
              transponder is never seen at all.
            </p>
          </> : <p className='text-muted-foreground text-sm'>Set the site and a protected radius to see how much notice the settings give.</p>}
        </details>

        <details className={CARD}>
          <summary className='min-h-11 cursor-pointer pt-2 font-medium'>Site and map</summary>
          <AircraftMap lat={number(draft.lat)} lon={number(draft.lon)} radiusNm={mapRadiusNm} warningRadiusNm={mapWarningNm} lookaheadSec={number(draft.lookaheadSec) ?? 30}
            tracks={view?.activity?.tracks} onPick={(lat, lon) => set({ lat: String(lat), lon: String(lon) })}
            onRadius={nm => setProtectedRadius(miles(Math.min(200, nm)))}
            onWarningRadius={nm => set({ warningRadiusMi: miles(Math.min(200, Math.max(mapRadiusNm ?? 0, nm))) })} />
          {view?.activity?.tracksAtMs !== undefined && (
            <p className='text-muted-foreground text-xs'>Aircraft positions are from the brain&apos;s feed snapshot {ago(view.activity.tracksAtMs, nowMs)}.</p>
          )}
          <AircraftBasicsFields value={draft} onChange={set} disabled={busy} siteOnly />
        </details>

        <details className={CARD}>
          <summary className='min-h-11 cursor-pointer pt-2 font-medium'>Operator notifications</summary>
          <div className='flex flex-wrap gap-4'>
            <div className='flex flex-col gap-1.5'>
              <Label htmlFor='air-unknown'>Unknown airspace</Label>
              <select id='air-unknown' className={SELECT} value={draft.unknownSeverity}
                onChange={event => set({ unknownSeverity: event.target.value as AircraftDraft['unknownSeverity'] })}>
                <option value='warning'>Warning</option><option value='critical'>Critical</option>
              </select>
            </div>
            <NumberField id='air-reminder' label='Repeat alert every (s)' value={draft.reminderSec} placeholder='30' hint={`Default ${FIELD_DEFAULTS.reminderSec}`} onChange={reminderSec => set({ reminderSec })} />
          </div>
          <Check id='air-ack' label='Operators must acknowledge a warning' checked={draft.acknowledgementRequired}
            onChange={acknowledgementRequired => set({ acknowledgementRequired })} />
          <Check id='air-false-positive' label='Operators can report a false positive' checked={draft.falsePositiveReporting}
            onChange={falsePositiveReporting => set({ falsePositiveReporting })} />
          {!remote && view && (
            <Check id='air-operator-ui' disabled={busy} checked={view.showInOperatorUi}
              label={<>Show the aircraft button in the Show UI
                <span className='text-muted-foreground block text-xs'>When hidden, monitoring keeps running and a warning still appears.</span></>}
              onChange={showInOperatorUi => void send({ showInOperatorUi }, showInOperatorUi ? 'Aircraft button shown.' : 'Aircraft button hidden.', true)} />
          )}
        </details>

        <details className={CARD}>
          <summary className='cursor-pointer font-medium'>Altitude ceiling</summary>
          <div className='flex flex-wrap gap-4 pt-2'>
            <NumberField id='air-ceiling' label='Ignore above (ft)' value={draft.altitudeCeilingFt} placeholder='No ceiling' hint={`Default ${FIELD_DEFAULTS.altitudeCeilingFt}`}
              onChange={altitudeCeilingFt => set({ altitudeCeilingFt })} />
            <div className='flex flex-col gap-1.5'>
              <Label htmlFor='air-reference'>Altitude reference</Label>
              <select id='air-reference' className={SELECT} value={draft.altitudeReference}
                onChange={event => set({ altitudeReference: event.target.value as AircraftDraft['altitudeReference'] })}>
                <option value=''>None</option><option value='barometric'>Barometric</option><option value='geometric'>WGS84 ellipsoid</option>
              </select>
            </div>
          </div>
          <p className='text-muted-foreground text-xs'>An aircraft with no reported altitude is never ignored.</p>
        </details>
      </>}
    </div>
  );
}
