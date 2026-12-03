import { loadWavegridConfig } from '@wavegrid/layout';
import { openStore } from '@wavegrid/settings';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { loadBrainExtensions } from '../src/brain-extensions';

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
