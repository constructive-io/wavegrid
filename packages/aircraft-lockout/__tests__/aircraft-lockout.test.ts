import { AircraftLockout, aircraftExtension, aircraftMode, AircraftMonitor, createProvider, distanceNm, normalizeOpenSky, normalizeReadsb, ProviderRateLimit, validateAircraftLockout } from '../src';
import type { AircraftSnapshot, AircraftTrack } from '../src';

const config = validateAircraftLockout({
  enabled: true, site: { lat: 0, lon: 0 }, radiusNm: 2, altitudeCeilingFt: 1000, altitudeReference: 'barometric',
  pollIntervalMs: 1000, maxSnapshotAgeMs: 3000, maxPositionAgeMs: 2000, clearHoldMs: 1000,
  providers: [{ id: 'readsb', path: '/run/readsb/aircraft.json' }, { id: 'adsb-fi' }]
});
const epoch = 1_800_000_000_000;
const snapshot = (time: number, tracks: AircraftTrack[] = []): AircraftSnapshot => ({ generatedAtMs: time, tracks });
const track = (time: number, patch: Partial<AircraftTrack> = {}): AircraftTrack =>
  ({ id: 'abc123', lat: 0, lon: 0, positionAtMs: time, ...patch });

it('validates provider count, local endpoints, altitude reference and site bounds', () => {
  expect(validateAircraftLockout({ ...config, providers: [] }).providers).toEqual([]);
  expect(() => validateAircraftLockout({ ...config, site: { lat: 91, lon: 0 } })).toThrow('latitude');
  expect(() => validateAircraftLockout({ ...config, altitudeReference: undefined })).toThrow('explicit');
  expect(() => validateAircraftLockout({ ...config, providers: [{ id: 'readsb', url: 'https://localhost@example.com/a' }] })).toThrow('loopback');
  expect(validateAircraftLockout({ ...config, providers: [...config.providers].reverse() }).providers).toEqual([...config.providers].reverse());
  expect(() => validateAircraftLockout({ ...config, maxSnapshotAgeMs: config.pollIntervalMs })).toThrow('maxSnapshotAgeMs');
  expect(() => validateAircraftLockout({ ...config, maxSnapshotAgeMs: 2 * config.pollIntervalMs - 1 })).toThrow('maxSnapshotAgeMs');
  expect(validateAircraftLockout({ ...config, maxSnapshotAgeMs: 2 * config.pollIntervalMs }).maxSnapshotAgeMs).toBe(2 * config.pollIntervalMs);
});

it('defaults a site-and-radius policy to monitoring and rejects invalid mode and warning limits', () => {
  const input = { site: config.site, radiusNm: 2 };
  const defaults = validateAircraftLockout(input);
  expect(defaults).toMatchObject({ enabled: true, autoOff: false, autoOn: false, warningRadiusNm: 3 });
  expect(aircraftMode(defaults)).toBe('WARNING_ONLY');
  expect(() => validateAircraftLockout({ ...input, autoOn: true })).toThrow('autoOn requires autoOff');
  expect(() => validateAircraftLockout({ ...input, warningRadiusNm: 1 })).toThrow('warningRadiusNm');
  expect(() => validateAircraftLockout({ ...input, notificationIntervalMs: 0 })).toThrow('notificationIntervalMs');
});

it('waits for new clear observations, honors an inside track with unknown altitude, and fails on stale or unhealthy data', () => {
  let now = epoch;
  const lock = new AircraftLockout(config, () => now);
  expect(lock.status()).toMatchObject({ reason: 'feed-unavailable', inhibited: true, providers: [
    { id: 'readsb', health: 'starting' }, { id: 'adsb-fi', health: 'starting' }
  ] });
  expect(lock.update('readsb', snapshot(now)).reason).toBe('holding');
  now += 1000;
  expect(lock.update('readsb', snapshot(epoch)).reason).toBe('holding');
  expect(lock.update('readsb', snapshot(now)).reason).toBe('clear');
  expect(lock.update('adsb-fi', snapshot(now, [track(now)])).reason).toBe('aircraft-nearby');
  now += 1000;
  lock.update('adsb-fi', snapshot(now));
  expect(lock.update('readsb', snapshot(now))).toMatchObject({ airspace: 'UNKNOWN', missingTrackIds: ['abc123'] });
  now += 500;
  expect(lock.update('readsb', snapshot(now, [track(now, { lon: 0.1 })]))).toMatchObject({
    reason: 'holding', airspace: 'AIRCRAFT_DEPARTED'
  });
  now += 1000;
  expect(lock.update('readsb', snapshot(now, [track(now, { barometricFt: 1001 })])).reason).toBe('clear');
  lock.update('adsb-fi', snapshot(now, [track(now, { barometricFt: 1001 })]));
  expect(lock.update('readsb', null)).toMatchObject({ reason: 'holding', source: 'adsb-fi' });
  now += 1000;
  expect(lock.update('readsb', snapshot(now)).reason).toBe('holding');
  now += 3000;
  expect(lock.status().reason).toBe('feed-unavailable');
});

it.each([0, 2000])('requires fresh observations after both the trigger minimum and the %i ms clear hold', clearHoldMs => {
  let now = epoch;
  const lock = new AircraftLockout({ ...config, clearHoldMs, minLockoutMs: 2500 }, () => now);
  expect(lock.update('readsb', snapshot(now, [track(now)])).reason).toBe('aircraft-nearby');
  now += 1000;
  expect(lock.update('readsb', snapshot(now, [track(now)])).reason).toBe('aircraft-nearby');
  now += 1000;
  const outward = () => snapshot(now, [track(now, { lon: 0.1 })]);
  expect(lock.update('readsb', outward()).reason).toBe('holding');
  now = epoch + Math.max(2500, 2000 + clearHoldMs);
  expect(lock.status().inhibited).toBe(true);
  expect(lock.update('readsb', outward()).reason).toBe('clear');
});

it('starts a new minimum when another aircraft becomes hazardous during a lockout', () => {
  let now = epoch;
  const lock = new AircraftLockout({ ...config, clearHoldMs: 0, minLockoutMs: 2500 }, () => now);
  const aircraft = (lon = 0) => [track(now, { lon }), track(now, { id: 'def456', lon })];
  expect(lock.update('readsb', snapshot(now, [track(now)])).reason).toBe('aircraft-nearby');
  now += 1500;
  expect(lock.update('readsb', snapshot(now, aircraft())).reason).toBe('aircraft-nearby');
  now += 1000;
  expect(lock.update('readsb', snapshot(now, aircraft(0.1))).reason).toBe('holding');
  now += 1500;
  expect(lock.update('readsb', snapshot(now, aircraft(0.1))).reason).toBe('clear');
});

it('allows zero hold without allowing a disappeared track or unavailable feed to clear', () => {
  let now = epoch;
  const lock = new AircraftLockout({ ...config, clearHoldMs: 0 }, () => now);
  expect(lock.status().inhibited).toBe(true);
  expect(lock.update('readsb', snapshot(now, [track(now, { lon: 0.04 })]))).toMatchObject({
    airspace: 'AIRCRAFT_DETECTED', inhibited: false
  });
  expect(lock.update('readsb', snapshot(++now, [track(now)]))).toMatchObject({ inhibited: true });
  expect(lock.update('readsb', snapshot(++now))).toMatchObject({ reason: 'feed-unavailable' });
  expect(lock.update('readsb', snapshot(++now, [track(now, { lon: 0.1 })]))).toMatchObject({
    airspace: 'AIRCRAFT_DEPARTED', inhibited: false
  });
});

it('does not use an already cached outward report to clear a hazard when the inside position expires', () => {
  let now = epoch;
  const lock = new AircraftLockout({ ...config, clearHoldMs: 0, maxSnapshotAgeMs: 10_000 }, () => now);
  const outward = () => snapshot(now, [track(now, { lon: 0.1 })]);
  lock.update('readsb', outward());
  expect(lock.update('adsb-fi', snapshot(now, [track(now - 1500)]))).toMatchObject({ reason: 'aircraft-nearby' });
  now += 600;
  expect(lock.status()).toMatchObject({ reason: 'feed-unavailable', inhibited: true, missingTrackIds: ['abc123'] });
  expect(lock.update('readsb', outward())).toMatchObject({ reason: 'clear', inhibited: false });
});

it('validates optional timing and a slow, bounded warning flash', () => {
  expect(validateAircraftLockout({ ...config, clearHoldMs: 0, warningFlash: {} })).toMatchObject({
    clearHoldMs: 0, minLockoutMs: 0, resumeRampMs: 0,
    vanishedTrackMs: 150_000, vanishedTrackHealthyPolls: 3, maxFutureSkewMs: 2_000,
    warningFlash: { enabled: true, color: '#fbbf24', periodMs: 1600, opacity: 0.35, count: 2 }
  });
  expect(() => validateAircraftLockout({ ...config, warningFlash: { periodMs: 99 } })).toThrow('warningFlash');
  expect(() => validateAircraftLockout({ ...config, resumeRampMs: -1 })).toThrow('resumeRampMs');
  expect(() => validateAircraftLockout({ ...config, minLockoutMs: -1 })).toThrow('minLockoutMs');
  expect(() => validateAircraftLockout({ ...config, vanishedTrackMs: 1_000 })).toThrow('vanishedTrackMs');
  expect(() => validateAircraftLockout({ ...config, vanishedTrackHealthyPolls: 1.5 })).toThrow('vanishedTrackHealthyPolls');
  expect(() => validateAircraftLockout({ ...config, maxFutureSkewMs: 6_000 })).toThrow('maxFutureSkewMs');
});

it('retires a vanished track after the configured healthy window, then still applies the clear hold', () => {
  let now = epoch;
  const lock = new AircraftLockout({
    ...config, clearHoldMs: 1000, vanishedTrackMs: 2_000, vanishedTrackHealthyPolls: 3, maxSnapshotAgeMs: 60_000
  }, () => now);
  expect(lock.update('readsb', snapshot(now, [track(now)])).reason).toBe('aircraft-nearby');
  now += 1000;
  expect(lock.update('readsb', snapshot(now))).toMatchObject({
    reason: 'feed-unavailable', airspace: 'UNKNOWN', missingTrackIds: ['abc123'], inhibited: true
  });
  now += 1000;
  expect(lock.update('readsb', snapshot(now))).toMatchObject({ missingTrackIds: ['abc123'], inhibited: true });
  now += 1000;
  // Third consecutive healthy empty poll and 2s elapsed → retire, then clear hold starts.
  const retired = lock.update('readsb', snapshot(now));
  expect(retired).toMatchObject({ reason: 'holding', inhibited: true });
  expect(retired.missingTrackIds).toBeUndefined();
  now += 1000;
  expect(lock.update('readsb', snapshot(now))).toMatchObject({ reason: 'clear', inhibited: false });
});

it('resets vanished-track recovery on feed failure and does not retire early', () => {
  let now = epoch;
  const lock = new AircraftLockout({
    ...config, clearHoldMs: 0, vanishedTrackMs: 2_000, vanishedTrackHealthyPolls: 3, maxSnapshotAgeMs: 60_000
  }, () => now);
  lock.update('readsb', snapshot(now, [track(now)]));
  now += 1000;
  lock.update('readsb', snapshot(now)); // missing poll 1
  now += 1000;
  lock.update('readsb', snapshot(now)); // missing poll 2
  now += 1000;
  expect(lock.update('readsb', null)).toMatchObject({ reason: 'feed-unavailable', missingTrackIds: ['abc123'] });
  now += 1000;
  // Recovery restarted after failure — three more healthy polls required.
  expect(lock.update('readsb', snapshot(now))).toMatchObject({ missingTrackIds: ['abc123'] });
  now += 1000;
  expect(lock.update('readsb', snapshot(now))).toMatchObject({ missingTrackIds: ['abc123'] });
  now += 1000;
  expect(lock.update('readsb', snapshot(now))).toMatchObject({ reason: 'clear', inhibited: false });
});

it('accepts snapshots slightly ahead of the local clock and rejects far-future ones', () => {
  let now = epoch;
  const lock = new AircraftLockout({
    ...config, clearHoldMs: 0, maxFutureSkewMs: 2_000, maxSnapshotAgeMs: 60_000
  }, () => now);
  expect(lock.update('readsb', snapshot(now + 192))).toMatchObject({ reason: 'clear', inhibited: false });
  now += 1000;
  expect(lock.update('readsb', snapshot(now + 2_000))).toMatchObject({ reason: 'clear', source: 'readsb' });
  now += 1000;
  // 2001 ms ahead exceeds the skew budget → treated as unavailable for this provider.
  expect(lock.update('readsb', snapshot(now + 2_001))).toMatchObject({
    reason: 'feed-unavailable', providers: expect.arrayContaining([{ id: 'readsb', health: 'unavailable' }])
  });
});

it('treats a position within the skew budget as usable and marks zero-skew future positions stale', () => {
  let now = epoch;
  const skewed = new AircraftLockout({
    ...config, clearHoldMs: 0, maxFutureSkewMs: 2_000, maxSnapshotAgeMs: 60_000
  }, () => now);
  // Millisecond NTP jitter ahead of the laptop clock must not discard a hazard.
  expect(skewed.update('readsb', snapshot(now, [track(now + 192)]))).toMatchObject({
    reason: 'aircraft-nearby', inhibited: true
  });
  expect(skewed.update('readsb', snapshot(now + 1, [track(now + 2_001)]))).toMatchObject({
    reason: 'feed-unavailable', providers: expect.arrayContaining([{ id: 'readsb', health: 'stale' }])
  });
  const strict = new AircraftLockout({
    ...config, clearHoldMs: 0, maxFutureSkewMs: 0, maxSnapshotAgeMs: 60_000
  }, () => now);
  expect(strict.update('readsb', snapshot(now, [track(now + 1)]))).toMatchObject({
    reason: 'feed-unavailable', providers: expect.arrayContaining([{ id: 'readsb', health: 'stale' }])
  });
  now += 1;
  expect(strict.update('readsb', snapshot(now, [track(now)]))).toMatchObject({
    reason: 'aircraft-nearby', inhibited: true
  });
});

it('suppresses optional warning-zone notifications without suppressing protected-zone or unknown warnings', () => {
  let now = epoch;
  const monitor = new AircraftMonitor({ ...config, clearHoldMs: 0, proximitySeverity: 'none' }, () => now, jest.fn(), 'test');
  expect(monitor.observe('readsb', snapshot(now, [track(now, { lon: 0.04 })]))).toMatchObject({
    airspace: 'AIRCRAFT_DETECTED', inhibited: false, warning: undefined
  });
  expect(monitor.observe('readsb', snapshot(++now, [track(now)]))).toMatchObject({
    airspace: 'POTENTIAL_HAZARD', inhibited: true, warning: { severity: 'critical' }
  });
  expect(monitor.observe('readsb', null)).toMatchObject({
    airspace: 'UNKNOWN', inhibited: true, warning: { severity: 'warning' }
  });
});

it('requires fresh observations from the fallback and then again on primary recovery', () => {
  let now = epoch;
  const lock = new AircraftLockout(config, () => now);
  lock.update('readsb', snapshot(now));
  lock.update('adsb-fi', snapshot(now));
  now += 1000;
  expect(lock.update('readsb', snapshot(now))).toMatchObject({ reason: 'clear', source: 'readsb' });
  lock.update('adsb-fi', snapshot(now));
  now += 1000;
  expect(lock.update('readsb', null)).toMatchObject({ reason: 'holding', source: 'adsb-fi', providers: [
    { id: 'readsb', health: 'unavailable' }, { id: 'adsb-fi', health: 'healthy' }
  ] });
  expect(lock.update('adsb-fi', snapshot(now - 1000)).inhibited).toBe(true);
  now += 1000;
  expect(lock.update('adsb-fi', snapshot(now))).toMatchObject({ reason: 'clear', source: 'adsb-fi' });
  expect(lock.update('readsb', snapshot(now))).toMatchObject({ reason: 'holding', source: 'readsb' });
  now += 1000;
  expect(lock.update('readsb', snapshot(now))).toMatchObject({ reason: 'clear', source: 'readsb' });
  now += 3000;
  expect(lock.status()).toMatchObject({ reason: 'feed-unavailable', inhibited: true, providers: [
    { id: 'readsb', health: 'stale' }, { id: 'adsb-fi', health: 'stale' }
  ] });
});

it('inhibits at the inclusive radius and ceiling and does not use a stale inside track as an exit', () => {
  let now = epoch;
  const point = track(epoch, { lon: 0.01, barometricFt: 1000 });
  const lock = new AircraftLockout({ ...config, radiusNm: distanceNm(config.site, point) }, () => now);
  expect(lock.update('readsb', snapshot(now, [point]))).toMatchObject({ reason: 'aircraft-nearby', insideProtectedRadius: true });
  now += 2100;
  expect(lock.update('readsb', snapshot(now, [point])).reason).toBe('feed-unavailable');
  expect(lock.setManual(true).reason).toBe('manual');
  expect(lock.setManual(false).inhibited).toBe(true);
});

it('predicts an approaching course that enters and exits the radius before the horizon', () => {
  const lock = new AircraftLockout({ ...config, lookaheadSec: 100 }, () => epoch);
  const crossing = track(epoch, { lon: -0.05, groundSpeedKt: 250, trackDeg: 90 });
  expect(lock.update('readsb', snapshot(epoch, [crossing]))).toMatchObject({ reason: 'aircraft-nearby', insideProtectedRadius: false });
});

it('normalizes readsb seconds, remote milliseconds and OpenSky meter fields', () => {
  const row = { hex: 'a', lat: 1, lon: 2, seen_pos: 1, alt_baro: 'ground', alt_geom: 675, gs: 100, track: 90 };
  for (const now of [epoch, epoch / 1000]) {
    expect(normalizeReadsb({ now, aircraft: [row] })).toEqual(snapshot(epoch, [
      { id: 'a', lat: 1, lon: 2, positionAtMs: epoch - 1000, geometricFt: 675, groundSpeedKt: 100, trackDeg: 90 }
    ]));
  }
  const state = ['abc', null, null, epoch / 1000 - 1, epoch / 1000, 2, 1, 304.8, false, 18.52, 90, null, null, 609.6];
  expect(normalizeOpenSky({ time: epoch / 1000, states: [state] }).tracks[0]).toMatchObject({
    lat: 1, lon: 2, positionAtMs: epoch - 1000, barometricFt: expect.closeTo(1000),
    geometricFt: expect.closeTo(2000), groundSpeedKt: expect.closeTo(36)
  });
  expect(() => normalizeReadsb({ now: epoch, ac: [], resultCount: 1 })).toThrow('Incomplete');
  expect(() => normalizeReadsb({ now: epoch, aircraft: [{ hex: 'x', lat: 1, lon: 2 }] })).toThrow('Invalid aircraft position');
});

it('skips key-requiring adapters without credentials and passes through retry hints', async () => {
  expect(createProvider({ id: 'adsb-lol' })).toBeUndefined();
  expect(createProvider({ id: 'opensky' }, { openSkyClientId: 'fixture' })).toBeUndefined();
  const fetcher = jest.fn(async () => new Response(null, { status: 429, headers: { 'Retry-After': '10' } }));
  const get = createProvider({ id: 'adsb-lol' }, { adsbLolApiKey: 'fixture' }, fetcher, () => epoch)!;
  await expect(get(config.site, 2, new AbortController().signal)).rejects.toBeInstanceOf(ProviderRateLimit);
  await expect(get(config.site, 2, new AbortController().signal)).rejects.toMatchObject({ retryAtMs: epoch + 10_000, httpStatus: 429 });
  expect(fetcher).toHaveBeenCalledWith('https://api.adsb.lol/v2/point/0/0/2',
    expect.objectContaining({ headers: { 'x-api-key': 'fixture' }, redirect: 'error' }));
});

it.each([undefined, { ...config, enabled: false, providers: [{ id: 'adsb-fi' }] }])(
  'does not poll with an absent or disabled policy', value => {
    const readSecrets = jest.fn();
    const fetch = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Unexpected poll'));
    const hooks = aircraftExtension(value, jest.fn(), { readSecrets }).extension.setup({ publish: jest.fn() } as never);
    try {
      hooks.start?.();
      expect(readSecrets).not.toHaveBeenCalled();
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      hooks.stop?.();
      fetch.mockRestore();
    }
  }
);

it('publishes unavailable without a provider key, never broadcasts permits, and disposes heartbeat', () => {
  jest.useFakeTimers();
  try {
    const publish = jest.fn();
    const extension = aircraftExtension({
      ...config, providers: [{ id: 'adsb-lol' }], implicitFallback: false
    }, jest.fn());
    const hooks = extension.extension.setup({ getProject: (): null => null, publish });
    hooks.start?.();
    expect(publish).toHaveBeenCalledWith('operator', expect.objectContaining({
      reason: 'feed-unavailable', airspace: 'UNKNOWN', inhibited: false, mode: 'WARNING_ONLY',
      providers: [{ id: 'adsb-lol', health: 'missing-credentials' }]
    }));
    expect(publish).not.toHaveBeenCalledWith('receiver', expect.objectContaining({ action: 'aircraftPermit' }));
    hooks.stop?.();
    publish.mockClear();
    jest.advanceTimersByTime(2000);
    expect(publish).not.toHaveBeenCalled();
  } finally {
    jest.useRealTimers();
  }
});

it('raises a new unknown-airspace warning after resuming with no fresh data', () => {
  const audit = jest.fn();
  const monitor = new AircraftMonitor({ ...config, providers: [], acknowledgementRequired: true }, () => epoch, audit, 'test');
  const first = monitor.assess().warning!;
  expect(monitor.act('operator', { type: 'acknowledge', warningId: first.id })).toBe(true);
  expect(monitor.assess().warning?.acknowledgedBy).toBe('operator');

  monitor.resetFeedObservations();

  const resumed = monitor.assess().warning!;
  expect(resumed.id).not.toBe(first.id);
  expect(resumed.acknowledgedBy).toBeUndefined();
  expect(audit).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'warning', warning: resumed }));
});

it('keeps a paused live interlock inhibited and reports unknown rather than disabled', () => {
  const publish = jest.fn();
  const interlock = { assess: jest.fn(status => status.inhibited), request: jest.fn(), setSuspended: jest.fn() };
  const registration = aircraftExtension({ ...config, liveAutomation: true, autoOff: true, providers: [] }, jest.fn(), {
    createInterlock: () => interlock
  });
  const hooks = registration.extension.setup({ publish, getProject: (): null => null });
  try {
    hooks.start?.();
    registration.setMonitoring(false);
    expect(hooks.inhibitOutput?.()).toBe(true);
    expect(interlock.assess).toHaveBeenLastCalledWith(expect.objectContaining({ inhibited: true }));
    expect(publish).toHaveBeenLastCalledWith('operator', expect.objectContaining({
      reason: 'monitoring-paused', airspace: 'UNKNOWN', inhibited: true
    }));
    registration.setMonitoring(true);
    expect(publish).toHaveBeenLastCalledWith('operator', expect.objectContaining({
      reason: 'feed-unavailable', inhibited: true
    }));
  } finally {
    hooks.stop?.();
  }
});

it('aborts in-flight polling and restarts immediately without reviving the old poll loop', async () => {
  jest.useFakeTimers();
  const signals: AbortSignal[] = [];
  const responses: Array<(response: Response) => void> = [];
  const fetch = jest.spyOn(globalThis, 'fetch').mockImplementation((_url, init) => {
    signals.push(init!.signal!);
    return new Promise(resolve => responses.push(resolve));
  });
  const publish = jest.fn();
  const registration = aircraftExtension({
    ...config, enabled: false, providers: [{ id: 'adsb-fi' }]
  }, jest.fn(), { random: () => 0.5 });
  const hooks = registration.extension.setup({ publish } as never);
  try {
    hooks.start?.();
    expect(fetch).not.toHaveBeenCalled();
    registration.setMonitoring(true);
    expect(fetch).toHaveBeenCalledTimes(1);
    registration.setMonitoring(false);
    expect(signals[0].aborted).toBe(true);
    expect(publish).toHaveBeenLastCalledWith('operator', expect.objectContaining({ airspace: 'DISABLED' }));
    await jest.advanceTimersByTimeAsync(4000);
    expect(fetch).toHaveBeenCalledTimes(1);
    registration.setMonitoring(true);
    expect(fetch).toHaveBeenCalledTimes(2);
    const clearResponse = () => new Response(JSON.stringify({ ac: [], now: Date.now() }));
    responses[0](clearResponse());
    responses[1](clearResponse());
    // Jitter is pinned at 1.0 via random: () => 0.5; advance a full poll interval.
    await jest.advanceTimersByTimeAsync(config.pollIntervalMs);
    expect(fetch).toHaveBeenCalledTimes(3);
    responses[2](clearResponse());
    await jest.advanceTimersByTimeAsync(0);
    registration.setMonitoring(false);
    await jest.advanceTimersByTimeAsync(4000);
    expect(fetch).toHaveBeenCalledTimes(3);
  } finally {
    hooks.stop?.();
    fetch.mockRestore();
    jest.useRealTimers();
  }
});
