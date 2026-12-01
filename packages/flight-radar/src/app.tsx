import { Badge } from '@constructive-io/ui/badge';
import { Button } from '@constructive-io/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle
} from '@constructive-io/ui/card';
import {
  Activity,
  ArrowUpRight,
  CirclePause,
  KeyRound,
  Plane,
  Radio,
  Settings2,
  Shield,
  ShieldOff
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { FlightMap } from './map';
import type { RadarState, Scenario } from './model';
import { Settings } from './settings';

const reasons: Record<string, string> = {
  'aircraft-nearby': 'Aircraft in critical zone',
  holding: 'Waiting for continuous clear feed',
  'feed-unavailable': 'Feed unavailable',
  manual: 'Manual blackout',
  clear: 'No current zone detection'
};
const duration = (ms: number) =>
  `${Math.floor(Math.ceil(ms / 1000) / 60)}:${String(Math.ceil(ms / 1000) % 60).padStart(2, '0')}`;

export function App() {
  const [state, setState] = useState<RadarState>();
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const [pending, setPending] = useState(false);
  const [selected, setSelected] = useState<string>();
  const onSelect = useCallback((id: string) => setSelected(id), []);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    const read = async () => {
      try {
        const response = await fetch('/api/radar', {
          signal: controller.signal,
          cache: 'no-store'
        });
        if (!response.ok) throw new Error('Local radar server unavailable');
        const data = await response.json();
        if (active) {
          setState(data);
          setOffline(false);
        }
      } catch {
        if (active) setOffline(true);
      } finally {
        if (active) timer = setTimeout(read, 1000);
      }
    };
    void read();
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, []);

  const control = async (body: object) => {
    setPending(true);
    setError('');
    try {
      const response = await fetch('/api/radar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const value = await response.json();
      if (!response.ok) throw new Error(value.error ?? 'Request failed');
      setState(value);
      setOffline(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Local server unavailable');
    } finally {
      setPending(false);
    }
  };

  if (!state)
    return (
      <main className="loading">
        <Radio size={32} />
        <h1>Flight radar</h1>
        <p>
          {offline
            ? 'Local server unavailable. Start pnpm dev:radar.'
            : 'Connecting to local radar…'}
        </p>
      </main>
    );
  const inhibited = offline || state.status.inhibited;
  const reason = offline ? 'feed-unavailable' : state.status.reason;
  const count = state.tracks.filter((t) => t.inZone).length;
  const ageSeconds = state.snapshotAtMs
    ? Math.max(0, Math.round((Date.now() - state.snapshotAtMs) / 1000))
    : undefined;

  return (
    <div className="app-shell">
      <aside className="rail">
        <div className="brand-mark">
          <Activity />
        </div>
        <span className="rail-rule" />
        <Radio className="rail-active" />
        <Plane />
        <Shield />
        <div className="rail-bottom">WG</div>
      </aside>
      <main>
        <header className="page-header">
          <div>
            <div className="eyebrow breadcrumb">
              WAVEGRID <span>/</span> LOCAL LAB
            </div>
            <h1>
              Flight radar<span className="title-dot">.</span>
            </h1>
            <p>
              Air traffic around Civic Center. Blackout behavior, without the
              hardware.
            </p>
          </div>
          <Badge variant="outline" className="lab-badge">
            <span className="dot amber" />
            Simulation only
          </Badge>
        </header>
        <section className="toolbar" aria-label="Feed controls">
          <div className="feed-label">
            <Radio size={18} />
            <strong>
              {state.mode === 'demo' ? 'Demo feed' : 'adsb.lol live feed'}
            </strong>
            <Badge variant="secondary">
              {state.mode === 'demo' ? 'MOCK DATA' : 'LOCAL ONLY'}
            </Badge>
          </div>
          <div className="toolbar-actions">
            <span className="key-state">
              <KeyRound size={14} />
              {state.keyConfigured ? 'Local key ready' : 'Local key not set'}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={pending || state.mode === 'demo'}
              onClick={() => void control({ mode: 'demo' })}
            >
              <CirclePause />
              Use demo
            </Button>
            <Button
              size="sm"
              disabled={
                pending ||
                !state.keyConfigured ||
                !state.liveAllowed ||
                state.mode === 'live'
              }
              onClick={() => void control({ mode: 'live' })}
            >
              <Radio />
              {pending ? 'Working…' : 'Connect live'}
            </Button>
          </div>
        </section>
        {(error || offline || state.error) && (
          <div className="error-banner" role="alert">
            {error ||
              (offline
                ? 'Local connection lost. Blackout preview is inhibited; displayed positions may be stale.'
                : state.error)}
          </div>
        )}
        <div className="workspace">
          <section className="map-column">
            <FlightMap
              state={
                offline
                  ? {
                    ...state,
                    tracks: state.tracks.map((t) => ({
                      ...t,
                      stale: true,
                      inZone: false
                    }))
                  }
                  : state
              }
              selected={selected}
              onSelect={onSelect}
            />
            <div className="map-footer">
              <span>
                <i
                  className={`dot ${state.mode === 'demo' ? 'amber' : 'mint'}`}
                />
                {state.mode === 'demo'
                  ? 'Synthetic aircraft · no provider calls'
                  : `Snapshot ${ageSeconds ?? '—'}s ago · ${state.liveRequests} API calls this session`}
              </span>
              <span>Search area: {state.config.searchRadiusNm} NM</span>
            </div>
            <Card className="tracks-card">
              <CardHeader className="section-heading">
                <CardTitle>
                  <Plane size={17} />
                  Nearby aircraft{' '}
                  <span className="count">{state.tracks.length}</span>
                </CardTitle>
                <span>Nearest to site first</span>
              </CardHeader>
              <CardContent className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Aircraft / hex</th>
                      <th>Distance</th>
                      <th>Altitude (baro)</th>
                      <th>Speed</th>
                      <th>Zone</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.tracks.map((track) => (
                      <tr
                        key={track.id}
                        className={selected === track.id ? 'selected-row' : ''}
                        onClick={() => onSelect(track.id)}
                      >
                        <td>
                          <button
                            className="track-link"
                            onClick={() => onSelect(track.id)}
                          >
                            {track.id}
                            <ArrowUpRight size={12} />
                          </button>
                        </td>
                        <td>
                          {track.distanceYards < 1000
                            ? `${Math.round(track.distanceYards)} yd`
                            : `${(track.distanceYards / 2025.372).toFixed(2)} NM`}
                        </td>
                        <td>
                          {track.barometricFt === undefined
                            ? 'Unknown'
                            : `${track.barometricFt.toLocaleString()} ft`}
                        </td>
                        <td>
                          {track.groundSpeedKt === undefined
                            ? '—'
                            : `${Math.round(track.groundSpeedKt)} kt`}
                        </td>
                        <td>
                          <span
                            className={
                              track.stale || offline
                                ? 'text-muted'
                                : track.inZone
                                  ? 'text-danger'
                                  : 'text-mint'
                            }
                          >
                            {track.stale || offline
                              ? 'Stale'
                              : track.inZone
                                ? 'Inside'
                                : 'Outside'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!state.tracks.length && (
                  <div className="empty-state">
                    {reason === 'feed-unavailable'
                      ? 'No usable feed. Blackout remains inhibited.'
                      : 'No positioned aircraft in this feed snapshot.'}
                  </div>
                )}
              </CardContent>
            </Card>
          </section>
          <aside className="monitor-column">
            <Card
              className={`status-card ${inhibited ? 'inhibited' : 'monitoring'}`}
            >
              <CardHeader>
                <div className="eyebrow">BLACKOUT PREVIEW</div>
                <CardTitle>
                  {inhibited ? <ShieldOff /> : <Shield />}
                  {inhibited ? 'Blackout' : 'Monitoring'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="status-reason" role="status">
                  {reasons[reason] ?? reason}
                </p>
                <div className="zone-number">
                  {offline ? '—' : count}
                  <span>aircraft in critical zone</span>
                </div>
                <div className="status-detail">
                  <span>Critical radius</span>
                  <strong>
                    {state.config.radiusYards} yd{' '}
                    <small>
                      / {(state.config.radiusYards * 0.9144).toFixed(2)} m
                    </small>
                  </strong>
                </div>
                <div className="status-detail">
                  <span>Release policy</span>
                  <strong>
                    {state.config.release === 'after-hold'
                      ? `${state.config.holdMinutes} min clear`
                      : 'On fresh clear feed'}
                  </strong>
                </div>
                {reason === 'holding' && (
                  <div className="hold-countdown">
                    {duration(state.holdRemainingMs)}
                    <span>clear hold remaining · requires fresh feed</span>
                  </div>
                )}
                <Button
                  variant="outline"
                  className="manual-button"
                  disabled={pending || offline}
                  onClick={() =>
                    void control({ manual: state.status.reason !== 'manual' })
                  }
                >
                  {state.status.reason === 'manual'
                    ? 'Release manual blackout'
                    : 'Test manual blackout'}
                </Button>
                <p className="hint">
                  Preview only. No commands are sent to laser space cannons. No
                  detection does not establish clear airspace.
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>
                  <Activity size={17} />
                  Test a scenario
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="hint scenario-hint">
                  Mocked inputs use the same lockout engine as WaveGrid.
                </p>
                <div className="scenario-buttons">
                  {(
                    [
                      ['inside', 'Aircraft enters zone'],
                      ['clear', 'Aircraft leaves zone'],
                      ['outage', 'Feed outage']
                    ] as [Scenario, string][]
                  ).map(([scenario, label]) => (
                    <Button
                      key={scenario}
                      size="sm"
                      variant={
                        state.scenario === scenario && state.mode === 'demo'
                          ? 'secondary'
                          : 'outline'
                      }
                      disabled={pending || state.mode !== 'demo'}
                      onClick={() => void control({ scenario })}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </CardContent>
            </Card>
            <Card className="activity-card">
              <CardHeader>
                <CardTitle>Recent transitions</CardTitle>
              </CardHeader>
              <CardContent>
                <ol className="event-list">
                  {state.events.slice(0, 4).map((event, i) => (
                    <li key={`${event.atMs}-${i}`}>
                      <i className="dot amber" />
                      <span>
                        {reasons[event.reason] ?? event.reason}
                        <small>
                          {new Date(event.atMs).toLocaleTimeString()}
                        </small>
                      </span>
                    </li>
                  ))}
                </ol>
              </CardContent>
            </Card>
          </aside>
        </div>
        <Card className="settings-card">
          <CardHeader>
            <CardTitle>
              <Settings2 size={17} />
              Site & blackout settings
            </CardTitle>
            <span>Independent of your show configuration</span>
          </CardHeader>
          <CardContent>
            <Settings
              key={JSON.stringify(state.config)}
              config={state.config}
              disabled={pending || offline}
              onSave={(cfg) => control({ config: cfg })}
            />
          </CardContent>
        </Card>
        <footer className="page-footer">
          <span>
            WAVEGRID <span>/</span> FLIGHT RADAR LAB
          </span>
          <span>
            Data:{' '}
            <a
              href="https://www.adsb.lol/docs/open-data/api/"
              target="_blank"
              rel="noreferrer"
            >
              adsb.lol · ODbL 1.0
            </a>{' '}
            ·{' '}
            {state.mode === 'demo'
              ? 'demo positions are synthetic'
              : 'live positions are best effort'}
          </span>
        </footer>
        {!state.keyConfigured && (
          <p className="setup-note">
            For live testing, set <code>ADSB_LOL_API_KEY</code> in the local
            server environment or this package’s <code>.env.local</code>, then
            restart. Never use a <code>VITE_</code> prefix. CI stays mocked.
          </p>
        )}
      </main>
    </div>
  );
}
