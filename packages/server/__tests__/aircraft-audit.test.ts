import type { AircraftLockoutSettings } from '@wavegrid/aircraft-lockout';
import { loadWavegridConfig } from '@wavegrid/layout';
import { openStore } from '@wavegrid/settings';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { loadBrainExtensions } from '../src/brain-extensions';

it('keeps live shutoff armed across a feed pause so a restart while paused cannot free the lasers', () => {
  const root = mkdtempSync(join(tmpdir(), 'wg-aircraft-restart-'));
  const saved = process.env.APPSTASH_BASE_DIR;
  process.env.APPSTASH_BASE_DIR = root;
  const policy: AircraftLockoutSettings = {
    enabled: false, liveAutomation: true, autoOff: true,
    site: { lat: 0, lon: 0 }, radiusNm: 2, providers: []
  };
  const publish = jest.fn();
  const extensions = loadBrainExtensions(loadWavegridConfig({ overrides: { aircraftLockout: policy } }), {
    getProject: () => ({ store: openStore(), project: 'test' }),
    publish
  });
  try {
    extensions.start();
    // Live automation stays armed while the feed is paused; resuming does not need a restart.
    expect(extensions.setAircraftMonitoring('test', true, { ...policy, enabled: true })).toEqual({
      monitoringApplied: true, liveOutputRestartRequired: false
    });
    expect(publish).toHaveBeenLastCalledWith('operator', expect.objectContaining({
      airspace: 'UNKNOWN', inhibited: true
    }));
  } finally {
    extensions.stop();
    if (saved === undefined) delete process.env.APPSTASH_BASE_DIR;
    else process.env.APPSTASH_BASE_DIR = saved;
    rmSync(root, { recursive: true, force: true });
  }
});

it('continues auditing the startup aircraft policy in its original project after a switch', () => {
  const env = { ...process.env };
  const root = mkdtempSync(join(tmpdir(), 'wg-aircraft-audit-'));
  jest.useFakeTimers();
  try {
    process.env.APPSTASH_BASE_DIR = root;
    process.env.WG_STATE_DIR = root;
    delete process.env.WAVEGRID_PROJECT;
    const store = openStore();
    store.createProject('original', { aircraftLockout: {
      site: { lat: 0, lon: 0 }, radiusNm: 2, providers: [], notificationIntervalMs: 5000
    } });
    store.createProject('other', {});
    store.setActiveProject('original');
    const extensions = loadBrainExtensions(loadWavegridConfig(), {
      getProject: () => ({ store, project: store.getActiveProject()! }),
      publish: jest.fn()
    });
    try {
      extensions.start();
      store.setActiveProject('other');
      jest.advanceTimersByTime(6000);

      expect(existsSync(join(store.logsDir('other'), 'aircraft-safety.jsonl'))).toBe(false);
      const events = readFileSync(join(store.logsDir('original'), 'aircraft-safety.jsonl'), 'utf8')
        .trim().split('\n').map(line => JSON.parse(line));
      expect(events.filter(event => event.type === 'warning')).toHaveLength(2);
    } finally {
      extensions.stop();
    }
  } finally {
    jest.useRealTimers();
    process.env = env;
    rmSync(root, { recursive: true, force: true });
  }
});
