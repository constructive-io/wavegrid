import {
  alphaToFade,
  applySocketMessage,
  beginConnection,
  createSocketSnapshot,
  isFeedStale,
  isSyncConfigMessage
} from '../src/lib/socket-state';

describe('socket state snapshots', () => {
  it('keeps only a valid target catalog and clears it on reconnect', () => {
    const initial = createSocketSnapshot();
    const snapshot = applySocketMessage(initial, { type: 'target_catalog', refs: ['tower-east'] });
    expect(snapshot.targetRefs).toEqual(['tower-east']);
    expect(applySocketMessage(snapshot, { type: 'target_catalog', refs: [42] })).toBe(snapshot);
    expect(beginConnection(snapshot).targetRefs).toEqual([]);
  });

  it('drops stale Shelly status on reconnect', () => {
    const payload = {
      type: 'shelly_status', running: null,
      plugs: [{ id: 'a', label: 'First plug', online: true, busy: false, on: true }]
    };
    const snapshot = applySocketMessage(createSocketSnapshot(), payload);
    expect(snapshot.shelly).toEqual(payload);
    expect(beginConnection(snapshot).shelly).toBeUndefined();
  });

  it('tracks aircraft inhibits independently of the grid and clears stale status on reconnect', () => {
    const initial = applySocketMessage(createSocketSnapshot(100), {
      type: 'aircraft_lockout', reason: 'feed-unavailable', inhibited: true, providers: [{ id: 'adsb-lol', health: 'missing-credentials' }]
    }, 105);
    expect(initial.aircraftLockout).toMatchObject({
      reason: 'feed-unavailable', inhibited: true, providers: [{ id: 'adsb-lol', health: 'missing-credentials' }]
    });
    const state = applySocketMessage(initial, {
      type: 'state', grid: [], aircraftLockout: { reason: 'clear', inhibited: false, source: 'readsb', lastSnapshotAtMs: 103 }
    }, 106);
    expect(state.aircraftLockout).toMatchObject({ reason: 'clear', inhibited: false, source: 'readsb', lastSnapshotAtMs: 103 });
    expect(beginConnection(state, 107).aircraftLockout).toBeUndefined();
  });

  it('retains warning identity and acknowledgment without treating it as airspace clearance', () => {
    const snapshot = applySocketMessage(createSocketSnapshot(), {
      type: 'aircraft_lockout', reason: 'aircraft-nearby', inhibited: false, airspace: 'POTENTIAL_HAZARD',
      configuredMode: 'AUTO_OFF_AUTO_ON',
      warning: { id: 'run:2', severity: 'critical', notification: 3, acknowledgementRequired: true, acknowledgedBy: 'operator' }
    });
    expect(snapshot.aircraftLockout).toMatchObject({
      airspace: 'POTENTIAL_HAZARD', inhibited: false, configuredMode: 'AUTO_OFF_AUTO_ON',
      warning: { id: 'run:2', severity: 'critical', notification: 3, acknowledgementRequired: true, acknowledgedBy: 'operator' }
    });
  });

  it('drops the old connection state and applies a complete fresh burst', () => {
    const old = applySocketMessage(
      applySocketMessage(
        applySocketMessage(
          applySocketMessage(createSocketSnapshot(100), { type: 'state', grid: [{ h: 10, s: 20, b: 30 }] }, 110),
          { type: 'settings', alpha: 0.2, attack: 0.4, speed: 2, animation: 'pulse' },
          120
        ),
        { type: 'orientation', rotation: 90, flipH: true, flipV: false },
        130
      ),
      { type: 'playlist_state', active: true, currentStep: 1, playlist: null },
      140
    );
    const fresh = beginConnection(old, 200);
    expect(fresh.epoch).toBe(old.epoch + 1);
    expect(fresh.grid).toEqual([]);
    expect(fresh.settings).toBeNull();
    expect(fresh.playlistState).toBeNull();

    const synced = applySocketMessage(
      applySocketMessage(
        applySocketMessage(
          applySocketMessage(fresh, { type: 'state', grid: [{ h: 1, s: 2, b: 3 }] }, 210),
          { type: 'orientation', rotation: 180, flipH: false, flipV: true },
          211
        ),
        { type: 'settings', alpha: 0.06, attack: 1, speed: 1, animation: null, masterBrightness: 0 },
        212
      ),
      { type: 'playlist_state', active: false, currentStep: 0, playlist: null },
      213
    );
    expect(synced.grid).toEqual([{ h: 1, s: 2, b: 3 }]);
    expect(synced.orientation).toEqual({ rotation: 180, flipH: false, flipV: true });
    expect(synced.settings).toEqual({ alpha: 0.06, attack: 1, speed: 1, animation: null, masterBrightness: 0 });
    expect(synced.playlistState).toEqual({ active: false, currentStep: 0, playlist: null });
  });

  it.each([undefined, 'invalid', Infinity])('defaults missing or invalid master brightness (%s) to full', masterBrightness => {
    const synced = applySocketMessage(createSocketSnapshot(0), { type: 'settings', masterBrightness }, 1);
    expect(synced.settings).toMatchObject({ masterBrightness: 100 });
  });

  it('applies each live brush and master settings snapshot without a reconnect', () => {
    const initial = createSocketSnapshot();
    const starting = applySocketMessage(initial, { type: 'settings' }, 1);
    expect(alphaToFade(starting.settings!.alpha)).toBe(50);
    expect(starting.settings?.speed).toBe(1);

    const brush = { h: 44, s: 70, b: 50, brushSize: 3, softEdge: true, trailFade: true, basicBlack: true };
    const painted = applySocketMessage(starting, { type: 'paint_brush', brush }, 2);
    expect(painted.paintBrush).toEqual(brush);
    const tuned = applySocketMessage(painted, { type: 'settings', alpha: 0.2, speed: 2, attack: 0.7, masterBrightness: 80 }, 3);
    expect(tuned.settings).toMatchObject({ alpha: 0.2, speed: 2, attack: 0.7, masterBrightness: 80 });
    expect(tuned.paintBrush).toEqual(brush);

    const updatedBrush = { ...brush, brushSize: 2, b: 0, basicBlack: false };
    const updated = applySocketMessage(tuned, { type: 'paint_brush', brush: updatedBrush }, 4);
    expect(updated.paintBrush).toEqual(updatedBrush);
    expect(updated.settings).toBe(tuned.settings);
    expect(updated.epoch).toBe(initial.epoch);
    expect(beginConnection(updated).paintBrush).toEqual(initial.paintBrush);
  });

  it('signals sync messages and detects a silent feed', () => {
    const snapshot = beginConnection(createSocketSnapshot(0), 1);
    expect(isSyncConfigMessage({ type: 'sync_update' })).toBe(true);
    expect(isSyncConfigMessage({ type: 'sync_state' })).toBe(true);
    expect(isSyncConfigMessage({ type: 'state' })).toBe(false);
    expect(isSyncConfigMessage(null)).toBe(false);
    expect(isSyncConfigMessage('sync_state')).toBe(false);

    const updated = applySocketMessage(snapshot, { type: 'sync_state', revision: 1, entries: {} }, 10);

    expect(updated.lastMessageAt).toBe(10);
    expect(applySocketMessage(updated, { type: 'sync_update' }, 20).lastMessageAt).toBe(20);
    expect(isFeedStale(updated, 8_011)).toBe(true);
    expect(isFeedStale(updated, 8_009)).toBe(false);
  });
});

describe('pattern_state', () => {
  it('records the running pattern and clears it when the brain stops it', () => {
    const running = applySocketMessage(
      createSocketSnapshot(0),
      { type: 'pattern_state', active: true, code: '({ render() {} })', params: { anim: 'collapse' } },
      10
    );
    expect(running.pattern).toEqual({ active: true, code: '({ render() {} })', params: { anim: 'collapse' } });
    const stopped = applySocketMessage(running, { type: 'pattern_state', active: false, code: null, params: {} }, 20);
    expect(stopped.pattern).toEqual({ active: false, code: null, params: {} });
    expect(beginConnection(stopped, 30).pattern).toBeNull();
  });
});
