import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { openStore } from '@wavegrid/settings';

import { aircraftAdmin, saveAircraftAdmin } from '../src/main/aircraft';
import { quotaWindowStart, summarizeAircraftAudit } from '../src/main/aircraft-activity';
import { ADSB_LOL_FREE, freshnessFor, pollBudget, pollSecondsFor, requestsLeft } from '../src/renderer/lib/aircraft-budget';
import { draftFrom, liveLaserResponse, moveProvider, policyFrom, pollDisplay, pollSeconds, toggleProvider, withDefaults } from '../src/renderer/lib/aircraft-form';
import { altitudeColour, bearingDeg, closest, compass, distanceNm, project } from '../src/renderer/lib/aircraft-geo';
import { timing, warningRadiusFor } from '../src/renderer/lib/aircraft-timing';

const POLICY = { enabled: true, site: { lat: 37.7793, lon: -122.4193 }, radiusNm: 2.123456, providers: [{ id: 'adsb-lol' as const }] };

describe('aircraft form', () => {
  it('preserves legacy modes until the live checkbox is changed, then sets shutoff and resume together', () => {
    const legacy = { ...POLICY, autoOff: true, autoOn: false, liveAutomation: true };
    const draft = draftFrom(legacy);
    expect(policyFrom(draft, legacy).policy).toMatchObject({ autoOff: true, autoOn: false, liveAutomation: true });
    for (const checked of [false, true]) {
      expect(policyFrom({ ...draft, ...liveLaserResponse(checked) }, legacy).policy)
        .toMatchObject({ autoOff: checked, autoOn: checked, liveAutomation: checked });
    }
  });

  it('round trips the warning radius losslessly, and uses the same radius when the two inputs are set equal', () => {
    const saved = { ...POLICY, warningRadiusNm: 4.123456 };
    const draft = draftFrom(saved);
    expect(policyFrom(draft, saved).policy?.warningRadiusNm).toBe(saved.warningRadiusNm);
    expect(policyFrom({ ...draft, warningRadiusMi: draft.radiusMi }, saved).policy?.warningRadiusNm).toBe(POLICY.radiusNm);
    expect(policyFrom({ ...draft, warningRadiusMi: '1' }, saved).error).toMatch(/warningRadiusNm/);
  });

  it('accepts setting the protected radius to the saved warning radius rounded up in miles', () => {
    const saved = { ...POLICY, warningRadiusNm: 3 };
    const draft = draftFrom(saved);
    expect(draft.warningRadiusMi).toBe('3.452');
    expect(policyFrom({ ...draft, radiusMi: draft.warningRadiusMi }, saved).policy)
      .toMatchObject({ radiusNm: 3, warningRadiusNm: 3 });
  });
  it.each([
    ['seconds', '30'], ['hourly', '120'], ['daily', '2880']
  ] as const)('edits %s without storing a display-unit setting', (unit, value) => {
    expect(pollDisplay('30', unit)).toBe(value);
    expect(pollDisplay('', unit)).toBe('');
    const { policy } = policyFrom({ ...draftFrom(POLICY), pollSec: pollSeconds(value, unit) }, POLICY);
    expect(policy).toMatchObject({ pollIntervalMs: 30_000 });
  });

  it('preserves the exact stored interval across display-only changes and saves zero hold, minimum and ramp', () => {
    const saved = { ...POLICY, pollIntervalMs: 3333.345, warningFlash: { enabled: true } };
    const draft = { ...draftFrom(saved), clearHoldSec: '0', minLockoutSec: '120', resumeRampSec: '2.5' };
    expect(pollDisplay(draft.pollSec, 'hourly')).not.toBe(pollDisplay(draft.pollSec, 'daily'));
    const { policy } = policyFrom(draft, saved);
    expect(policy).toMatchObject({
      pollIntervalMs: saved.pollIntervalMs, clearHoldMs: 0, minLockoutMs: 120_000, resumeRampMs: 2500,
      warningFlash: saved.warningFlash
    });
    expect(policyFrom({ ...draft, pollSec: pollSeconds('0', 'daily') }, saved).error).toMatch(/pollIntervalMs/);
  });
  it('round-trips a stored policy without drifting the radius through miles', () => {
    const { policy, error } = policyFrom(draftFrom(POLICY), POLICY);
    expect(error).toBeUndefined();
    expect(policy).toMatchObject(POLICY);
  });

  it('converts an edited radius from miles and seconds to milliseconds', () => {
    const draft = { ...draftFrom(POLICY), radiusMi: '4', pollSec: '30', feedAgeSec: '90', positionAgeSec: '45' };
    const { policy } = policyFrom(draft, POLICY);
    expect(policy!.radiusNm * 1852 / 1609.344).toBeCloseTo(4);
    expect(policy).toMatchObject({ pollIntervalMs: 30_000, maxSnapshotAgeMs: 90_000, maxPositionAgeMs: 45_000 });
  });

  it('fills blank optional fields with the defaults and starts a new policy switched off', () => {
    const fresh = draftFrom();
    expect(fresh.enabled).toBe(false);
    expect(fresh.providers).toEqual(['adsb-fi']);
    const { policy } = policyFrom({ ...fresh, lat: '10', lon: '20', radiusMi: '2' });
    expect(policy).toMatchObject({ enabled: false, site: { lat: 10, lon: 20 } });
    expect(policy).toMatchObject({ pollIntervalMs: 5000, maxPositionAgeMs: 15_000 });
  });

  it('reports the brain\'s own validation message without its prefix', () => {
    expect(policyFrom({ ...draftFrom(POLICY), lat: '' }, POLICY).error).toMatch(/latitude and longitude/);
    const tooTight = policyFrom({ ...draftFrom(POLICY), pollSec: '30', feedAgeSec: '30' }, POLICY).error;
    expect(tooTight).toMatch(/maxSnapshotAgeMs/);
    expect(tooTight).not.toMatch(/^aircraftLockout:/);
  });

  it('reads a receiver location as a URL or a file path', () => {
    const base = { ...draftFrom(POLICY), providers: ['readsb' as const] };
    expect(policyFrom({ ...base, readsb: 'http://127.0.0.1:8080/data/aircraft.json' }).policy!.providers)
      .toEqual([{ id: 'readsb', url: 'http://127.0.0.1:8080/data/aircraft.json' }]);
    expect(policyFrom({ ...base, readsb: '/run/readsb/aircraft.json' }).policy!.providers)
      .toEqual([{ id: 'readsb', path: '/run/readsb/aircraft.json' }]);
  });

  it('resets optional settings to the defaults but keeps the site, radius and feeds', () => {
    const tuned = draftFrom({ ...POLICY, pollIntervalMs: 30_000, maxSnapshotAgeMs: 90_000, maxPositionAgeMs: 45_000,
      warningRadiusNm: 5, unknownSeverity: 'critical', acknowledgementRequired: false });
    const reset = withDefaults(tuned);
    expect(reset).toMatchObject({
      enabled: true, lat: '37.7793', lon: '-122.4193', radiusMi: tuned.radiusMi, providers: ['adsb-lol'],
      pollSec: '', feedAgeSec: '', positionAgeSec: '', warningRadiusMi: '', unknownSeverity: 'warning', acknowledgementRequired: true
    });
    expect(policyFrom(reset, POLICY).policy).toMatchObject({
      radiusNm: POLICY.radiusNm, pollIntervalMs: 5000, maxSnapshotAgeMs: 15_000, maxPositionAgeMs: 15_000
    });
  });

  it('saves live output control only alongside a switch-off response', () => {
    const live = { ...draftFrom(POLICY), autoOff: true, liveAutomation: true };
    expect(policyFrom(live, POLICY).policy).toMatchObject({ autoOff: true, autoOn: false, liveAutomation: true });
    expect(policyFrom({ ...live, autoOff: false }, POLICY).policy).toMatchObject({ autoOff: false, liveAutomation: false });
    expect(draftFrom(POLICY).liveAutomation).toBe(false);
    expect(withDefaults(live).liveAutomation).toBe(false);
  });

  it('adds a feed in the conventional order and reorders by priority', () => {
    expect(toggleProvider(['adsb-fi'], 'readsb', true)).toEqual(['readsb', 'adsb-fi']);
    expect(toggleProvider(['readsb', 'adsb-fi'], 'readsb', false)).toEqual(['adsb-fi']);
    expect(moveProvider(['readsb', 'adsb-lol'], 0, 1)).toEqual(['adsb-lol', 'readsb']);
    expect(moveProvider(['readsb', 'adsb-lol'], 0, -1)).toEqual(['readsb', 'adsb-lol']);
  });
});

describe('aircraft request budget', () => {
  it('shows a 5 s poll blowing the hourly cap after 25 minutes', () => {
    const budget = pollBudget(5000, ADSB_LOL_FREE);
    expect(budget).toMatchObject({ requestsPerHour: 720, overHourlyCap: true });
    expect(budget.minutesPerHour).toBeCloseTo(25);
    expect(budget.hoursOfCoverage).toBeCloseTo(1000 / 300);
  });

  it('shows a 30 s poll lasting 8 h 20 min of a day\'s allowance', () => {
    const budget = pollBudget(30_000, ADSB_LOL_FREE);
    expect(budget).toMatchObject({ requestsPerHour: 120, overHourlyCap: false });
    expect(budget.hoursOfCoverage).toBeCloseTo(1000 / 120);
  });

  it('never runs out once a full day fits in the allowance', () => {
    expect(pollBudget(120_000, ADSB_LOL_FREE).hoursOfCoverage).toBe(Infinity);
  });

  it('suggests the fastest poll that lasts the hours asked for, inside the hourly cap', () => {
    expect(pollSecondsFor(1000, 6, ADSB_LOL_FREE)).toBe(22);
    expect(pollSecondsFor(1000, 1, ADSB_LOL_FREE)).toBe(12);
    expect(pollSecondsFor(340, 5, ADSB_LOL_FREE)).toBe(53);
    expect(requestsLeft(ADSB_LOL_FREE, 660)).toBe(340);
    expect(requestsLeft(ADSB_LOL_FREE, 5000)).toBe(0);
  });

  it('widens freshness for a slow poll so one missed poll is not an outage', () => {
    expect(freshnessFor(30_000)).toEqual({ maxSnapshotAgeMs: 90_000, maxPositionAgeMs: 45_000 });
    expect(freshnessFor(5000)).toEqual({ maxSnapshotAgeMs: 15_000, maxPositionAgeMs: 15_000 });
  });
});

describe('aircraft feed activity', () => {
  const now = Date.UTC(2026, 11, 11, 3, 0, 0);
  const reset = quotaWindowStart(now);
  const line = (event: object) => JSON.stringify(event);

  it('counts successful remote requests since the 00:00 UTC reset only', () => {
    const text = [
      '{"type":"detection","atMs":1,"sou', // torn first line of a tail read
      line({ type: 'detection', atMs: reset - 1000, source: 'adsb-lol', snapshot: { tracks: [] } }),
      line({ type: 'detection', atMs: reset + 1000, source: 'adsb-lol', snapshot: { tracks: [{}, {}] } }),
      line({ type: 'detection', atMs: reset + 2000, source: 'readsb', snapshot: { tracks: [] } }),
      line({ type: 'detection', atMs: reset + 3000, source: 'adsb-lol', snapshot: { tracks: [
        { id: 'a6594f', lat: 37.68, lon: -122.41, positionAtMs: 1, barometricFt: 5875, groundSpeedKt: 219.2, trackDeg: 188 },
        { id: 'no-position' }
      ] } }),
      line({ type: 'airspace', atMs: reset + 3000, airspace: 'CLEAR', reason: 'clear' }),
      line({ type: 'warning', atMs: reset + 3500, warning: { kind: 'UNKNOWN' } }),
      line({ type: 'detection', atMs: reset + 4000, source: 'adsb-lol', snapshot: null, diagnostic: 'rate-limited' })
    ].join('\n');
    expect(summarizeAircraftAudit(text, now)).toEqual({
      windowStartMs: reset,
      requestsToday: { 'adsb-lol': 2 },
      attemptsToday: 3,
      rateLimitedToday: 1,
      airspace: 'CLEAR',
      reason: 'clear',
      airspaceAtMs: reset + 3000,
      lastPoll: { atMs: reset + 4000, source: 'adsb-lol', ok: false, diagnostic: 'rate-limited' },
      tracksAtMs: reset + 3000,
      tracks: [{ id: 'a6594f', lat: 37.68, lon: -122.41, altitudeFt: 5875, speedKt: 219.2, headingDeg: 188 }]
    });
  });

  it('is empty for a brain that has never polled', () => {
    expect(summarizeAircraftAudit('', now)).toEqual({ windowStartMs: reset, requestsToday: {}, rateLimitedToday: 0 });
  });

  it('counts remote attempts in the current UTC hour separately from the day', () => {
    const text = [now - 1000, now].map(atMs => line({ type: 'detection', atMs, source: 'adsb-lol', snapshot: null })).join('\n');
    expect(summarizeAircraftAudit(text, now)).toMatchObject({ attemptsToday: 2, attemptsThisHour: 1 });
  });
});

describe('aircraft flight paths', () => {
  const now = Date.UTC(2026, 11, 11, 3, 0, 0);
  const snapshot = (atMs: number, tracks: object[]) => JSON.stringify({ type: 'detection', atMs, source: 'adsb-lol', snapshot: { tracks } });

  it('draws each aircraft\'s earlier positions from the last ten minutes, oldest first', () => {
    const text = [
      snapshot(now - 11 * 60_000, [{ id: 'a1', lat: 1, lon: 1 }]),
      snapshot(now - 60_000, [{ id: 'a1', lat: 2, lon: 2 }, { id: 'gone', lat: 9, lon: 9 }]),
      snapshot(now - 30_000, [{ id: 'a1', lat: 3, lon: 3 }, { id: 'parked', lat: 5, lon: 5 }]),
      snapshot(now, [{ id: 'a1', lat: 4, lon: 4 }, { id: 'parked', lat: 5, lon: 5 }, { id: 'new', lat: 7, lon: 7 }])
    ].join('\n');
    expect(summarizeAircraftAudit(text, now).tracks).toEqual([
      { id: 'a1', lat: 4, lon: 4, trail: [[2, 2], [3, 3]] },
      { id: 'parked', lat: 5, lon: 5, trail: [[5, 5]] },
      { id: 'new', lat: 7, lon: 7 }
    ]);
  });
});

describe('aircraft map geometry', () => {
  const site = { lat: 37.7793, lon: -122.4193 };

  it('measures a minute of latitude as one nautical mile', () => {
    expect(distanceNm(site, { lat: site.lat + 2 / 60, lon: site.lon })).toBeCloseTo(2, 2);
    expect(distanceNm(site, site)).toBe(0);
  });

  it('gives a bearing and its compass point', () => {
    expect(bearingDeg(site, { lat: site.lat + 0.1, lon: site.lon })).toBeCloseTo(0);
    expect(compass(bearingDeg(site, { lat: site.lat, lon: site.lon + 0.1 }))).toBe('E');
    expect(compass(350)).toBe('N');
    expect(compass(225)).toBe('SW');
  });

  it('projects an aircraft along its heading at its speed', () => {
    const [lat, lon] = project(site, 0, 360, 30);
    expect(distanceNm(site, { lat, lon })).toBeCloseTo(3, 2);
    expect(lon).toBeCloseTo(site.lon);
    expect(lat).toBeGreaterThan(site.lat);
  });

  it('finds the closest aircraft and bands altitude by colour', () => {
    const near = { id: 'near', lat: site.lat + 0.01, lon: site.lon };
    const found = closest(site, [{ id: 'far', lat: site.lat + 1, lon: site.lon }, near]);
    expect(found?.track).toBe(near);
    expect(found?.distanceNm).toBeCloseTo(0.6, 1);
    expect(closest(site, [])).toBeUndefined();
    expect(altitudeColour(500)).not.toBe(altitudeColour(5875));
    expect(altitudeColour(45_000)).toBe(altitudeColour(31_000));
    expect(altitudeColour(undefined)).not.toBe(altitudeColour(500));
  });
});

describe('aircraft warning time', () => {
  const base = { protectedNm: 2, warningNm: 3, lookaheadSec: 30 };

  it('gives a jet no guaranteed notice at a 30 s poll', () => {
    const jet = timing({ ...base, pollSec: 30, speedKt: 250 });
    expect(jet.nmPerPoll).toBeCloseTo(2.083, 3);
    expect(jet.alertAtNm).toBeCloseTo(4.083, 3); // the look-ahead reaches further than the warning ring
    expect(jet.worstNoticeSec).toBeCloseTo(0);
  });

  it('gives the same jet 25 s at a 5 s poll, and a helicopter 31 s', () => {
    expect(timing({ ...base, pollSec: 5, speedKt: 250 }).worstNoticeSec).toBeCloseTo(25);
    const helicopter = timing({ ...base, pollSec: 5, speedKt: 100 });
    expect(helicopter.alertAtNm).toBe(3); // slow enough that the warning ring is the first alert
    expect(helicopter.worstNoticeSec).toBeCloseTo(31);
  });

  it('sizes the warning radius for the notice asked for', () => {
    const needed = warningRadiusFor({ protectedNm: 2, pollSec: 30, lookaheadSec: 30, speedKt: 250 }, 30);
    expect(needed).toBe(6.2);
    expect(timing({ ...base, warningNm: needed, pollSec: 30, speedKt: 250 }).worstNoticeSec).toBeGreaterThanOrEqual(30);
    expect(warningRadiusFor({ protectedNm: 2, pollSec: 30, lookaheadSec: 30, speedKt: 120 }, 30)).toBe(4);
  });

  it('uses only the protected look-ahead when warning-zone notices are disabled', () => {
    const input = { protectedNm: 2, lookaheadSec: 30, pollSec: 5, speedKt: 100 };
    expect(timing({ ...input, warningNm: 3 }).worstNoticeSec).toBeCloseTo(31);
    expect(timing(input).worstNoticeSec).toBeCloseTo(25);
  });
});

describe('aircraft admin on a local brain', () => {
  const PROJECT = 'air-admin';

  beforeAll(() => {
    const store = openStore();
    store.createProject(PROJECT, { preset: 'ring-6' });
    store.generateSecrets(PROJECT);
  });

  it('is unconfigured and shown to operators by default', async () => {
    expect(await aircraftAdmin('missing')).toBeNull();
    expect(await aircraftAdmin(PROJECT)).toMatchObject({
      location: 'local', configured: false, showInOperatorUi: true, secrets: { adsbLolApiKey: { set: false } }
    });
  });

  it('saves a policy, audits it, and leaves the rest of the project alone', async () => {
    const before = openStore().getProjectConfig(PROJECT);
    const view = await saveAircraftAdmin(PROJECT, { config: { ...POLICY, pollIntervalMs: 30_000, maxSnapshotAgeMs: 90_000 } });
    expect(view).toMatchObject({ configured: true, config: { pollIntervalMs: 30_000, providers: [{ id: 'adsb-lol' }] } });
    const stored = openStore().getProjectConfig(PROJECT);
    expect(stored?.layout).toEqual(before?.layout);
    expect(stored?.aircraftLockout).toMatchObject({ radiusNm: POLICY.radiusNm });
  });

  it('rejects an invalid policy and keeps the saved one', async () => {
    await expect(saveAircraftAdmin(PROJECT, { config: { ...POLICY, radiusNm: 0 } })).rejects.toThrow(/radiusNm/);
    expect((await aircraftAdmin(PROJECT))?.config?.radiusNm).toBe(POLICY.radiusNm);
  });

  it('applies a local switch through the running brain only after persisting it', async () => {
    const apply = jest.fn((project: string, enabled: boolean) => {
      expect(openStore().getProjectConfig(project)?.aircraftLockout?.enabled).toBe(enabled);
      return { monitoringApplied: true, liveOutputRestartRequired: enabled };
    });
    for (const enabled of [false, true]) {
      expect(await saveAircraftAdmin(PROJECT, { enabled }, apply)).toMatchObject({
        monitoringApplied: true, liveOutputRestartRequired: enabled
      });
      expect(apply).toHaveBeenLastCalledWith(PROJECT, enabled, expect.objectContaining({ enabled }));
    }
  });

  it('stores a key without ever returning it', async () => {
    const view = await saveAircraftAdmin(PROJECT, { secrets: { adsbLolApiKey: '  sk-test-abcd1234  ' } });
    expect(view?.secrets.adsbLolApiKey).toEqual({ set: true, last4: '1234', environment: false });
    expect(JSON.stringify(view)).not.toContain('sk-test');
    expect(openStore().getIntegrationSecret(PROJECT, 'adsbLolApiKey')).toBe('sk-test-abcd1234');
    await expect(saveAircraftAdmin(PROJECT, { secrets: { notAKey: 'x' } })).rejects.toThrow(/Invalid integration credential/);
    expect((await saveAircraftAdmin(PROJECT, { secrets: { adsbLolApiKey: null } }))?.secrets.adsbLolApiKey.set).toBe(false);
  });

  it('hides and re-shows the operator button without touching the policy', async () => {
    expect((await saveAircraftAdmin(PROJECT, { showInOperatorUi: false }))?.showInOperatorUi).toBe(false);
    expect(openStore().getProjectConfig(PROJECT)?.ui?.features).toEqual({ aircraft: false });
    const shown = await saveAircraftAdmin(PROJECT, { showInOperatorUi: true });
    expect(shown).toMatchObject({ showInOperatorUi: true, config: { radiusNm: POLICY.radiusNm } });
    expect(openStore().getProjectConfig(PROJECT)?.ui?.features).toBeUndefined();
  });

  it('reads today\'s request count from the brain\'s audit log', async () => {
    const store = openStore();
    const directory = store.logsDir(PROJECT);
    mkdirSync(directory, { recursive: true });
    appendFileSync(join(directory, 'aircraft-safety.jsonl'),
      JSON.stringify({ type: 'detection', atMs: Date.now(), source: 'adsb-lol', snapshot: { tracks: [{}] } }) + '\n');
    const view = await aircraftAdmin(PROJECT);
    expect(view?.activity?.requestsToday).toEqual({ 'adsb-lol': 1 });
    expect(view?.activity?.lastPoll).toMatchObject({ ok: true, tracks: 1 });
    expect(view?.activity?.tracks).toEqual([]);
  });
});

describe('aircraft admin on a joined brain', () => {
  const PROJECT = 'air-remote';

  beforeAll(() => {
    const store = openStore();
    store.createProject(PROJECT, { preset: 'ring-6' });
    store.generateSecrets(PROJECT);
    store.saveProjectConfig(PROJECT, { ...store.getProjectConfig(PROJECT), receiver: { server: 'ws://127.0.0.1:9' } });
  });

  it('asks for an admin account before it can manage the brain', async () => {
    expect(await aircraftAdmin(PROJECT)).toMatchObject({ location: 'remote', brainUrl: 'http://127.0.0.1:9', error: expect.stringMatching(/admin account/) });
  });

  it('reports an unreachable brain instead of editing the local copy', async () => {
    openStore().addUser(PROJECT, 'dan', 'hunter2', 'admin');
    const view = await saveAircraftAdmin(PROJECT, { config: POLICY });
    expect(view).toMatchObject({ location: 'remote', error: 'Could not reach the brain at http://127.0.0.1:9.' });
    expect(openStore().getProjectConfig(PROJECT)?.aircraftLockout).toBeUndefined();
  });
});
