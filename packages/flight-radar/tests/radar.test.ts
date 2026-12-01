// Contract: the local HTTP surface never exposes the key, never polls in CI,
// and uses real adapter normalization + lockout decisions with a mocked feed.
// A misplaced browser credential, missing CI guard, stale-feed clear, or unit
// conversion error must fail here without making any external request.
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { test } from 'node:test';

import { createRadarMiddleware } from '../server/http';
import { RadarService } from '../server/service';
import { DEFAULT_CONFIG } from '../src/model';

test('HTTP demo protects a 100-yard zone, holds after departure, and fails closed on outage', async () => {
  let now = 1_800_000_000_000;
  const service = new RadarService({ clock: () => now, env: {} });
  const server = createServer(createRadarMiddleware(service));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}/api/radar`;
  const state = () => fetch(url).then((r) => r.json());
  const control = (body: object) =>
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  try {
    assert.equal((await state()).config.radiusYards, 100);
    assert.equal((await state()).keyConfigured, false);
    now++;
    await control({ scenario: 'inside' });
    let current = await state();
    assert.equal(current.status.reason, 'aircraft-nearby');
    assert.equal(
      current.tracks.filter((t: { inZone: boolean }) => t.inZone).length,
      1
    );
    now++;
    await control({ scenario: 'clear' });
    assert.equal((await state()).status.reason, 'holding');
    for (let i = 0; i < 19; i++) {
      now += 30_000;
      assert.equal((await state()).status.inhibited, true);
    }
    now += 29_000;
    assert.equal((await state()).status.inhibited, true);
    now += 1_000;
    assert.equal((await state()).status.reason, 'clear');
    await control({ scenario: 'outage' });
    assert.equal((await state()).status.reason, 'feed-unavailable');
    await control({
      config: { ...DEFAULT_CONFIG, release: 'on-exit' },
      scenario: 'inside'
    });
    assert.equal((await state()).status.inhibited, true);
    now++;
    await control({ scenario: 'clear' });
    now += 1_000;
    assert.equal((await state()).status.reason, 'clear');
    const invalid = await control({
      config: { ...DEFAULT_CONFIG, radiusYards: -1 }
    });
    assert.equal(invalid.status, 400);
    const invalidScenario = await control({ scenario: ['inside'] });
    assert.equal(invalidScenario.status, 400);
    assert.equal((await state()).scenario, 'clear');
    const crossOrigin = await fetch(url, {
      method: 'POST',
      headers: {
        Origin: 'https://unrelated.invalid',
        'Content-Type': 'application/json'
      },
      body: '{}'
    });
    assert.equal(crossOrigin.status, 403);
    for (const method of ['GET', 'POST']) {
      const statusCode = await new Promise<number | undefined>((resolve, reject) => {
        const req = request(url, { method, headers: {
          Host: 'attacker.invalid', Origin: 'http://attacker.invalid', 'Content-Type': 'application/json'
        } }, res => { res.resume(); resolve(res.statusCode); });
        req.on('error', reject);
        req.end(method === 'POST' ? '{}' : undefined);
      });
      assert.equal(statusCode, 403);
    }
    current = await state();
    assert.equal(current.config.radiusYards, 100);
  } finally {
    service.dispose();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('demo departure clears even the largest configurable critical zone', async () => {
  let now = 1_800_000_000_000;
  const service = new RadarService({ clock: () => now, env: {} });
  try {
    await service.control({ config: { ...DEFAULT_CONFIG, radiusYards: 20_000, release: 'on-exit' }, scenario: 'inside' });
    assert.equal(service.state().status.reason, 'aircraft-nearby');
    now++;
    await service.control({ scenario: 'clear' });
    assert.equal(service.state().tracks.some(track => track.inZone), false);
    now++;
    assert.equal(service.state().status.reason, 'clear');
  } finally {
    service.dispose();
  }
});

test('manual blackout survives settings and feed changes until explicitly released', async () => {
  let now = 1_800_000_000_000;
  const service = new RadarService({
    clock: () => now,
    env: { ADSB_LOL_API_KEY: 'test-only' },
    fetcher: async () => new Response(JSON.stringify({ now: now / 1000, ac: [] }))
  });
  try {
    await service.control({ manual: true });
    for (const config of [DEFAULT_CONFIG, { ...DEFAULT_CONFIG, radiusYards: 200, release: 'on-exit' as const }]) {
      const current = await service.control({ config });
      assert.equal(current.status.reason, 'manual');
      assert.equal(current.status.inhibited, true);
    }
    for (const mode of ['live', 'demo'] as const) {
      const current = await service.control({ mode });
      assert.equal(current.status.reason, 'manual');
    }
    now += 10_000;
    assert.equal(service.state().status.reason, 'manual');
    await service.control({ manual: false });
    now++;
    assert.equal(service.state().status.reason, 'clear');
    await service.control({ manual: true });
    assert.notEqual((await service.control({ config: DEFAULT_CONFIG, manual: false })).status.reason, 'manual');
  } finally {
    service.dispose();
  }
});

test('live is explicit, uses a server-only header, caches reads, and inhibits on stale data', async () => {
  let now = 1_800_000_000_000;
  let calls = 0;
  const service = new RadarService({
    env: { ADSB_LOL_API_KEY: 'test-only-not-a-real-key' },
    clock: () => now,
    fetcher: async (url, options) => {
      calls++;
      assert.match(
        String(url),
        /api\.adsb\.lol\/v2\/point\/37\.7795\/-122\.4176\/25$/
      );
      assert.equal(
        new Headers(options?.headers).get('x-api-key'),
        'test-only-not-a-real-key'
      );
      return new Response(JSON.stringify({ now: now / 1000, ac: [] }));
    }
  });
  try {
    assert.equal(calls, 0);
    await service.control({
      mode: 'live',
      config: { ...DEFAULT_CONFIG, pollSeconds: 5, release: 'on-exit' }
    });
    now += 5_000;
    // A second newer observation is required to release even the exit-only hold.
    await service.poll();
    assert.equal(service.state().status.reason, 'clear');
    for (let i = 0; i < 5; i++) assert.equal(service.state().mode, 'live');
    assert.equal(calls, 2);
    const nextPoll = service.state().nextPollAtMs;
    await service.control({ config: { ...DEFAULT_CONFIG, pollSeconds: 5, release: 'on-exit', radiusYards: 200 } });
    await service.control({ mode: 'demo' });
    await service.control({ mode: 'live' });
    assert.equal(calls, 2);
    assert.equal(service.state().nextPollAtMs, nextPoll);
    assert(
      !JSON.stringify(service.state()).includes('test-only-not-a-real-key')
    );
    now += 91_000;
    assert.equal(service.state().status.reason, 'feed-unavailable');
  } finally {
    service.dispose();
  }
});

test('CI cannot call the live provider even with an injected key; 429 observes backoff', async () => {
  let calls = 0;
  const blocked = new RadarService({
    env: { CI: 'true', ADSB_LOL_API_KEY: 'test-only' },
    fetcher: async () => {
      calls++;
      throw new Error('Unexpected network');
    }
  });
  await assert.rejects(
    () => blocked.control({ mode: 'live' }),
    /disabled in CI/
  );
  assert.equal(calls, 0);
  blocked.dispose();
  let now = 1_800_000_000_000;
  const limited = new RadarService({
    env: { ADSB_LOL_API_KEY: 'test-only' },
    clock: () => now,
    fetcher: async () => {
      calls++;
      return new Response('', {
        status: 429,
        headers: { 'Retry-After': '120' }
      });
    }
  });
  try {
    await limited.control({ mode: 'live' });
    assert.equal(limited.state().status.inhibited, true);
    assert.equal(limited.state().nextPollAtMs, now + 120_000);
    await limited.poll();
    assert.equal(calls, 1);
    await limited.control({ config: { ...DEFAULT_CONFIG, radiusYards: 200 } });
    await limited.control({ mode: 'demo' });
    await limited.control({ mode: 'live' });
    assert.equal(calls, 1);
    assert.equal(limited.state().nextPollAtMs, now + 120_000);
    now += 120_000;
    await limited.poll();
    assert.equal(calls, 2);
  } finally {
    limited.dispose();
  }
});

test('increasing the poll interval delays the next live request without discarding backoff', async () => {
  const start = 1_800_000_000_000;
  let now = start;
  let calls = 0;
  const service = new RadarService({
    clock: () => now,
    env: { ADSB_LOL_API_KEY: 'test-only' },
    fetcher: async () => {
      calls++;
      return new Response(JSON.stringify({ now: now / 1000, ac: [] }));
    }
  });
  try {
    await service.control({ mode: 'live' });
    now += 1_000;
    await service.control({ config: { ...DEFAULT_CONFIG, pollSeconds: 120 } });
    assert.equal(service.state().nextPollAtMs, start + 120_000);
    now = start + 30_000;
    await service.poll();
    assert.equal(calls, 1);
    now = start + 120_000;
    await service.poll();
    assert.equal(calls, 2);
  } finally {
    service.dispose();
  }
});
