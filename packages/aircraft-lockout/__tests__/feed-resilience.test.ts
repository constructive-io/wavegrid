import {
  aircraftExtension,
  createMemoryUsageStore,
  createProvider,
  nextEpochDayBoundaryMs,
  pacedPollMs,
  parseRateLimitHeaders,
  parseRateLimitLimit,
  parseRateLimitRemaining,
  parseRateLimitReset,
  parseRetryAfter,
  pollDelayMs,
  projectUsage,
  ProviderRateLimit,
  resolveAircraftProviders,
  utcDayKey,
  validateAircraftLockout
} from '../src';

const epoch = 1_800_000_000_000;
const site = { lat: 0, lon: 0 };

function jsonResponse(body: unknown, init?: { status?: number; headers?: Record<string, string> }) {
  return new Response(JSON.stringify(body), {
    status: init?.status ?? 200,
    headers: { 'Content-Type': 'application/json', ...init?.headers }
  });
}

function emptySnapshot(now = Date.now()): { ac: unknown[]; now: number } {
  return { ac: [], now };
}

async function flush(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('rate-limit header parsing', () => {
  it('parses Cloudflare-style limit windows, remaining, reset delay and Retry-After', () => {
    expect(parseRateLimitLimit('500, 500;w=86400')).toBe(500);
    expect(parseRateLimitLimit('7200')).toBe(7200);
    expect(parseRateLimitRemaining('0')).toBe(0);
    expect(parseRateLimitRemaining('142')).toBe(142);
    expect(parseRateLimitReset('3600', epoch)).toBe(epoch + 3_600_000);
    expect(parseRateLimitReset(String(epoch / 1000 + 100), epoch)).toBe(epoch + 100_000);
    expect(parseRetryAfter('120', epoch)).toBe(epoch + 120_000);

    const headers = new Headers({
      'x-ratelimit-limit': '7200, 7200;w=86400',
      'x-ratelimit-remaining': '12',
      'x-ratelimit-reset': '90',
      'Retry-After': '90'
    });
    expect(parseRateLimitHeaders(headers, epoch)).toEqual({
      limit: 7200, remaining: 12, resetAtMs: epoch + 90_000, retryAtMs: epoch + 90_000
    });
  });

  it('projects usage for sponsor-scale daily limits', () => {
    const tower = projectUsage(45_000, 7_200, 0, epoch, epoch + 86_400_000);
    expect(tower.overDailyLimit).toBe(false);
    expect(tower.summary).toContain('1,920/day');
    expect(tower.summary).toContain('7,200');

    const tight = projectUsage(5_000, 7_200, 6_000, epoch, epoch + 86_400_000);
    expect(tight.overDailyLimit).toBe(true);
    expect(tight.summary).toMatch(/runs out around|exhausted/);

    const approach = projectUsage(5_000, 18_000, 100, epoch, epoch + 86_400_000);
    expect(approach.overDailyLimit).toBe(false);
  });
});

describe('jitter and pacing', () => {
  it('keeps jitter within ±10% and under the stale ceiling', () => {
    for (let i = 0; i < 50; i++) {
      const delay = pollDelayMs(45_000, 135_000, () => i / 50);
      expect(delay).toBeGreaterThanOrEqual(45_000 * 0.9);
      expect(delay).toBeLessThanOrEqual(45_000 * 1.1);
    }
  });

  it('paces within maxPollMs and warns when the budget cannot cover the window', () => {
    const ok = pacedPollMs({
      remaining: 100, reserveRequests: 5, resetAtMs: epoch + 3_600_000, nowMs: epoch,
      pollMs: 5_000, maxPollMs: 60_000, maxSnapshotAgeMs: 180_000
    });
    expect(ok.overBudget).toBe(false);
    expect(ok.pollMs).toBeGreaterThan(5_000);
    expect(ok.pollMs).toBeLessThanOrEqual(60_000);

    const over = pacedPollMs({
      remaining: 2, reserveRequests: 1, resetAtMs: epoch + 86_400_000, nowMs: epoch,
      pollMs: 5_000, maxPollMs: 60_000, maxSnapshotAgeMs: 180_000
    });
    expect(over.overBudget).toBe(true);
    expect(over.pollMs).toBe(5_000);
  });
});

describe('implicit fallback and config', () => {
  it('appends adsb.fi when only adsb-lol is configured, and can be disabled', () => {
    const only = validateAircraftLockout({ site, radiusNm: 2, providers: [{ id: 'adsb-lol' }] });
    expect(only.implicitFallback).toBe(true);
    expect(resolveAircraftProviders(only).map(p => p.id)).toEqual(['adsb-lol', 'adsb-fi']);

    const off = validateAircraftLockout({
      site, radiusNm: 2, providers: [{ id: 'adsb-lol' }], implicitFallback: false
    });
    expect(resolveAircraftProviders(off).map(p => p.id)).toEqual(['adsb-lol']);
  });

  it('validates budget fields and maxPollMs', () => {
    const cfg = validateAircraftLockout({
      site, radiusNm: 2, pollIntervalMs: 5_000,
      providers: [{ id: 'adsb-lol', dailyRequestLimit: 7_200, reserveRequests: 360, budgetMode: 'pace' }],
      maxPollMs: 60_000
    });
    expect(cfg.providers[0]).toMatchObject({
      id: 'adsb-lol', dailyRequestLimit: 7_200, reserveRequests: 360, budgetMode: 'pace'
    });
    expect(cfg.maxPollMs).toBe(60_000);
    expect(() => validateAircraftLockout({
      site, radiusNm: 2, providers: [{ id: 'adsb-lol', budgetMode: 'turbo' }]
    })).toThrow('budgetMode');
  });
});

describe('local usage counter', () => {
  it('rolls over at the epoch day boundary and prefers header remaining', () => {
    const store = createMemoryUsageStore();
    const day = utcDayKey(epoch);
    store.recordRequest('adsb-lol', epoch, { limit: 7_200, remaining: 7_199, resetAtMs: nextEpochDayBoundaryMs(epoch) });
    expect(store.snapshot('adsb-lol', epoch)).toMatchObject({ requests: 1, limit: 7_200, remaining: 7_199 });
    expect(store.read(epoch).dayUtc).toBe(day);

    const nextDay = nextEpochDayBoundaryMs(epoch);
    expect(store.read(nextDay).providers).toEqual({});
    store.recordRequest('adsb-lol', nextDay);
    expect(store.snapshot('adsb-lol', nextDay).requests).toBe(1);
  });
});

describe('provider 429 / quota exhaustion', () => {
  it('throws ProviderRateLimit with retry from Retry-After and remaining 0', async () => {
    const fetcher = jest.fn(async () => jsonResponse(null, {
      status: 429,
      headers: {
        'Retry-After': '120',
        'x-ratelimit-limit': '7200, 7200;w=86400',
        'x-ratelimit-remaining': '0',
        'x-ratelimit-reset': '120'
      }
    }));
    const get = createProvider({ id: 'adsb-lol' }, { adsbLolApiKey: 'key' }, fetcher, () => epoch)!;
    await expect(get(site, 2, new AbortController().signal)).rejects.toBeInstanceOf(ProviderRateLimit);
    await expect(get(site, 2, new AbortController().signal)).rejects.toMatchObject({
      retryAtMs: epoch + 120_000,
      httpStatus: 429,
      info: expect.objectContaining({ remaining: 0, limit: 7200 })
    });
  });
});

describe('failover polling', () => {
  it('fails over to adsb.fi on primary 429 and permits output on a fresh clear backup', async () => {
    jest.useFakeTimers();
    let now = epoch;
    const clock = () => now;
    const calls: string[] = [];
    const fetch = jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.includes('adsb.lol')) {
        return jsonResponse(null, {
          status: 429,
          headers: {
            'Retry-After': '3600',
            'x-ratelimit-remaining': '0',
            'x-ratelimit-reset': '3600',
            'x-ratelimit-limit': '7200'
          }
        });
      }
      return jsonResponse(emptySnapshot(now));
    });
    const transitions: Array<{ reason?: string; source?: string; inhibited?: boolean }> = [];
    const registration = aircraftExtension({
      enabled: true, site, radiusNm: 2, pollIntervalMs: 1_000, maxSnapshotAgeMs: 30_000,
      maxPositionAgeMs: 15_000, clearHoldMs: 0, failbackHealthyPolls: 2,
      providers: [{ id: 'adsb-lol' }, { id: 'adsb-fi' }]
    }, status => transitions.push({
      reason: status.reason, source: status.source, inhibited: status.inhibited
    }), {
      clock, usageStore: createMemoryUsageStore(), random: () => 0.5,
      readSecrets: () => ({ adsbLolApiKey: 'key' })
    });
    const hooks = registration.extension.setup({ publish: jest.fn() } as never);
    try {
      hooks.start?.();
      await jest.advanceTimersByTimeAsync(0);
      await flush();
      // Primary fails → backup starts.
      await jest.advanceTimersByTimeAsync(100);
      await flush();
      await jest.advanceTimersByTimeAsync(1_000);
      await flush();
      expect(calls.some(u => u.includes('adsb.lol'))).toBe(true);
      expect(calls.some(u => u.includes('adsb.fi'))).toBe(true);
      expect(transitions.some(t => t.reason === 'clear' && t.source === 'adsb-fi' && t.inhibited === false)).toBe(true);
    } finally {
      hooks.stop?.();
      fetch.mockRestore();
      jest.useRealTimers();
    }
  }, 15_000);

  it('does not poll the secondary while the primary stays healthy', async () => {
    jest.useFakeTimers();
    const calls: string[] = [];
    const fetch = jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      calls.push(String(input));
      return jsonResponse(emptySnapshot(Date.now()));
    });
    const registration = aircraftExtension({
      enabled: true, site, radiusNm: 2, pollIntervalMs: 1_000, maxSnapshotAgeMs: 10_000,
      clearHoldMs: 0, providers: [{ id: 'adsb-lol' }, { id: 'adsb-fi' }]
    }, jest.fn(), {
      readSecrets: () => ({ adsbLolApiKey: 'key' }), random: () => 0.5,
      usageStore: createMemoryUsageStore()
    });
    const hooks = registration.extension.setup({ publish: jest.fn() } as never);
    try {
      hooks.start?.();
      await jest.advanceTimersByTimeAsync(0);
      await flush();
      await jest.advanceTimersByTimeAsync(5_000);
      await flush();
      expect(calls.some(u => u.includes('adsb.lol'))).toBe(true);
      expect(calls.some(u => u.includes('adsb.fi'))).toBe(false);
    } finally {
      hooks.stop?.();
      fetch.mockRestore();
      jest.useRealTimers();
    }
  });

  it('keeps output denied when every provider is down', async () => {
    jest.useFakeTimers();
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(null, { status: 503 }));
    const transitions: Array<{ inhibited?: boolean; reason?: string }> = [];
    const registration = aircraftExtension({
      enabled: true, site, radiusNm: 2, pollIntervalMs: 1_000, maxSnapshotAgeMs: 10_000,
      clearHoldMs: 0, liveAutomation: true, autoOff: true,
      providers: [{ id: 'adsb-lol' }, { id: 'adsb-fi' }]
    }, status => transitions.push(status), {
      readSecrets: () => ({ adsbLolApiKey: 'key' }), random: () => 0.5,
      usageStore: createMemoryUsageStore(),
      createInterlock: () => ({
        assess: status => status.inhibited, request: () => undefined, setSuspended: () => undefined
      })
    });
    const hooks = registration.extension.setup({ publish: jest.fn() } as never);
    try {
      hooks.start?.();
      await jest.advanceTimersByTimeAsync(0);
      await flush();
      expect(hooks.inhibitOutput?.()).toBe(true);
      expect(transitions.some(t => t.reason === 'feed-unavailable' && t.inhibited)).toBe(true);
    } finally {
      hooks.stop?.();
      fetch.mockRestore();
      jest.useRealTimers();
    }
  });
});

describe('feed pause', () => {
  it('issues no provider requests while paused, denies output, and polls immediately on resume', async () => {
    jest.useFakeTimers();
    const calls: string[] = [];
    const fetch = jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      calls.push(String(input));
      return jsonResponse(emptySnapshot(Date.now()));
    });
    const transitions: Array<{ feedPaused?: boolean; reason?: string }> = [];
    const registration = aircraftExtension({
      enabled: true, site, radiusNm: 2, pollIntervalMs: 1_000, maxSnapshotAgeMs: 10_000,
      clearHoldMs: 0, liveAutomation: true, autoOff: true,
      providers: [{ id: 'adsb-fi' }]
    }, status => transitions.push({ feedPaused: status.feedPaused, reason: status.reason }), {
      random: () => 0.5, usageStore: createMemoryUsageStore(),
      createInterlock: () => ({
        assess: status => status.inhibited, request: () => undefined, setSuspended: () => undefined
      })
    });
    const hooks = registration.extension.setup({ publish: jest.fn() } as never);
    try {
      hooks.start?.();
      await jest.advanceTimersByTimeAsync(0);
      await flush();
      const beforePause = calls.length;
      expect(beforePause).toBeGreaterThanOrEqual(1);

      registration.setMonitoring(false);
      const pausedAt = calls.length;
      await jest.advanceTimersByTimeAsync(10_000);
      expect(calls.length).toBe(pausedAt);
      expect(transitions.at(-1)).toMatchObject({ feedPaused: true, reason: 'monitoring-paused' });
      expect(hooks.inhibitOutput?.()).toBe(true);

      registration.setMonitoring(true);
      await jest.advanceTimersByTimeAsync(0);
      await flush();
      expect(calls.length).toBeGreaterThan(pausedAt);
    } finally {
      hooks.stop?.();
      fetch.mockRestore();
      jest.useRealTimers();
    }
  });

  it('persists pause via enabled: false in validated settings', () => {
    const paused = validateAircraftLockout({
      enabled: false, site, radiusNm: 2, liveAutomation: true, autoOff: true, providers: [{ id: 'adsb-fi' }]
    });
    expect(paused.enabled).toBe(false);
  });
});
