import { generateKeyPairSync } from 'node:crypto';

import { mapGridIndex, resolveLayout } from '@wavegrid/layout';
import { AIRCRAFT_PERMIT_POLL_MS, type AircraftPermitRequest, createPermitSigner, createPermitVerifier } from '@wavegrid/lockout-permits';
import { createSandboxEngine } from '@wavegrid/sandbox';

import { CallbackOutput, ConsoleOutput, MultiOutput, WebSocketInput } from '../src/adapters';
import { Receiver } from '../src/receiver';

jest.mock('@wavegrid/sandbox');

describe('Receiver', () => {
  it('waits for the final blackout to flush before closing each output', async () => {
    const input = new WebSocketInput({ url: 'ws://example.com:9999' });
    jest.spyOn(input, 'connect').mockImplementation(() => {});
    let flushed!: (value: boolean) => void;
    const pending = new Promise<boolean>(resolve => { flushed = resolve; });
    const osc = { send: jest.fn(), blackout: jest.fn(), flush: jest.fn(() => pending), close: jest.fn() };
    const other = { send: jest.fn(), close: jest.fn() };
    const receiver = new Receiver({ input, output: new MultiOutput([osc, other]), aircraftPolicy: 'configured' });
    receiver.start();
    osc.blackout.mockClear();
    const stopping = receiver.stop();
    expect(receiver.stop()).toBe(stopping);
    expect(osc.blackout).toHaveBeenCalledTimes(1);
    expect(osc.flush).toHaveBeenCalledTimes(1);
    expect(osc.close).not.toHaveBeenCalled();
    expect(other.close).not.toHaveBeenCalled();
    flushed(true);
    await stopping;
    expect(osc.close).toHaveBeenCalledTimes(1);
    expect(other.close).toHaveBeenCalledTimes(1);
  });

  it.each([undefined, { start: 3, end: 4 }])('forces mapped black without a current aircraft permit (shard %j)', shard => {
    jest.useFakeTimers();
    const input = new WebSocketInput({ url: 'ws://example.com:9999' });
    jest.spyOn(input, 'connect').mockImplementation(() => {});
    const requests = jest.spyOn(input, 'send').mockImplementation(() => {});
    const keys = generateKeyPairSync('ed25519', {
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' }
    });
    const output = {
      send: jest.fn(), blackout: jest.fn(), sendCue: jest.fn(), sendProjector: jest.fn(),
      setAircraftInhibit: jest.fn(), close: jest.fn()
    };
    const receiver = new Receiver({
      input, output, shard, aircraftPolicy: 'configured', verifyAircraftPermit: createPermitVerifier(keys.publicKey),
      tickMs: 10, fallbackDelay: 30
    });
    const command = (action: string, data = {}) => input.emit('command', { type: 'command', action, ...data });
    const sign = createPermitSigner(keys.privateKey);
    const permit = (extra = {}) => sign({
      ...requests.mock.lastCall?.[0] as AircraftPermitRequest, allowed: true, ttlMs: 300, ...extra
    });
    const deliver = (packet: ReturnType<typeof permit>) => input.emit('command', packet);
    receiver.start();
    try {
      const black = Array.from({ length: shard ? 2 : 49 }, () => ({ h: 0, s: 0, b: 0 }));
      expect(output.blackout).toHaveBeenCalledWith(black);
      expect(output.setAircraftInhibit).toHaveBeenCalledWith(true);
      expect(output.sendCue).not.toHaveBeenCalledWith({ stopAllNow: true });
      input.emit('connected');
      command('projector_cue', { command: { cueDown: { page: 0, cue: 0 } } });
      command('projector', { controls: { 3: { sizex: 100 } } });
      expect(output.sendCue).not.toHaveBeenCalled();
      expect(output.sendProjector).not.toHaveBeenCalled();
      deliver(permit({ policy: 'other' }));
      command('calibrationPreview', { grid: Array.from({ length: 49 }, () => ({ h: 0, s: 0, b: 100 })) });
      jest.advanceTimersByTime(20);
      expect(output.send).not.toHaveBeenCalled();
      deliver(permit({ ttlMs: 1501 }));
      jest.advanceTimersByTime(10);
      expect(output.send).not.toHaveBeenCalled();
      const signed = permit();
      deliver({ ...signed, signature: '' });
      jest.advanceTimersByTime(10);
      expect(output.send).not.toHaveBeenCalled();
      deliver(signed);
      jest.setSystemTime(Date.now() + 60_000);
      command('keepalive');
      jest.advanceTimersByTime(20);
      expect(output.setAircraftInhibit).toHaveBeenCalledWith(false);
      expect(output.send.mock.calls.at(-1)?.[0]).toEqual(black.map(cell => ({ ...cell, b: 100 })));
      command('calibrationPreview', { grid: null });
      command('setAnimation', { name: 'rainbow' });
      command('projector_cue', { command: { cueDown: { page: 0, cue: 0 } } });
      expect(output.sendCue).toHaveBeenCalledWith({ cueDown: { page: 0, cue: 0 } });
      jest.advanceTimersByTime(200);
      deliver(signed); // A used challenge cannot prolong the active lease.
      jest.advanceTimersByTime(50);
      command('keepalive');
      jest.advanceTimersByTime(40);
      expect(output.setAircraftInhibit).toHaveBeenLastCalledWith(true);
      expect(output.blackout).toHaveBeenLastCalledWith(black);
      expect(output.sendCue).not.toHaveBeenCalledWith({ stopAllNow: true });
      output.send.mockClear();
      jest.advanceTimersByTime(250);
      expect(output.blackout.mock.calls.length).toBeGreaterThan(2);
      expect(output.send).not.toHaveBeenCalled();
      const previousConnection = permit({ ttlMs: 1500 });
      deliver(previousConnection);
      input.emit('disconnected');
      deliver(previousConnection);
      jest.advanceTimersByTime(20);
      expect(output.send).not.toHaveBeenCalled();
      input.emit('connected');
      deliver(previousConnection);
      jest.advanceTimersByTime(20);
      expect(output.send).not.toHaveBeenCalled();
      deliver(permit({ ttlMs: 1500 }));
      jest.advanceTimersByTime(20);
      expect(output.send).toHaveBeenCalled();
      const beforePoll = requests.mock.calls.length;
      jest.advanceTimersByTime(AIRCRAFT_PERMIT_POLL_MS);
      expect(requests).toHaveBeenCalledTimes(beforePoll + 1);
      const inFlight = permit({ ttlMs: 1500 });
      output.send.mockClear();
      output.sendCue.mockClear();
      output.blackout.mockClear();
      output.setAircraftInhibit.mockClear();
      command('aircraftPermitRevoke', { allowed: true });
      expect(output.setAircraftInhibit).toHaveBeenLastCalledWith(true);
      expect(output.blackout).toHaveBeenLastCalledWith(black);
      expect(output.sendCue).not.toHaveBeenCalledWith({ stopAllNow: true });
      deliver(inFlight);
      jest.advanceTimersByTime(20);
      expect(output.send).not.toHaveBeenCalled();
    } finally {
      receiver.stop();
      jest.useRealTimers();
    }
  });

  it('inhibits on lockout, resumes after a valid permit, and stays inhibited on shutdown', async () => {
    jest.useFakeTimers();
    const input = new WebSocketInput({ url: 'ws://example.com:9999' });
    jest.spyOn(input, 'connect').mockImplementation(() => {});
    const requests = jest.spyOn(input, 'send').mockImplementation(() => {});
    const keys = generateKeyPairSync('ed25519', {
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' }
    });
    const output = {
      send: jest.fn(), blackout: jest.fn(), sendCue: jest.fn(),
      setAircraftInhibit: jest.fn(), close: jest.fn()
    };
    const receiver = new Receiver({
      input, output, aircraftPolicy: 'configured', verifyAircraftPermit: createPermitVerifier(keys.publicKey),
      tickMs: 10
    });
    const sign = createPermitSigner(keys.privateKey);
    receiver.start();
    try {
      // Lockout: adapter disables laser output + mutes (see osc BeyondOscOutput tests).
      expect(output.setAircraftInhibit).toHaveBeenCalledWith(true);
      expect(output.blackout).toHaveBeenCalled();
      expect(output.sendCue).not.toHaveBeenCalled();
      expect(output.sendCue).not.toHaveBeenCalledWith({ stopAllNow: true });
      // Zero frames continue while inhibited.
      const blackoutsAfterStart = output.blackout.mock.calls.length;
      jest.advanceTimersByTime(500);
      expect(output.blackout.mock.calls.length).toBeGreaterThan(blackoutsAfterStart);
      expect(output.setAircraftInhibit).toHaveBeenCalledTimes(1);

      input.emit('connected');
      // Still idle — no visual command — but a valid permit must resume (unmute + EnableLaserOutput).
      input.emit('command', sign({
        ...requests.mock.lastCall?.[0] as AircraftPermitRequest, allowed: true, ttlMs: 1500
      }));
      jest.advanceTimersByTime(20);
      expect(output.setAircraftInhibit).toHaveBeenLastCalledWith(false);
      expect(output.setAircraftInhibit).toHaveBeenCalledTimes(2);
      expect(output.send).not.toHaveBeenCalled();
      output.setAircraftInhibit.mockClear();
      output.blackout.mockClear();
      // Explicit stop commands still use StopAllNow; aircraft path never does.
      input.emit('command', { type: 'command', action: 'projector_cue', command: { stopAllNow: true } });
      expect(output.sendCue).toHaveBeenCalledWith({ stopAllNow: true });
    } finally {
      // Shutdown leaves output disabled (inhibit true, no resume).
      await receiver.stop();
      expect(output.setAircraftInhibit).toHaveBeenCalledWith(true);
      expect(output.setAircraftInhibit).not.toHaveBeenCalledWith(false);
      expect(output.sendCue).not.toHaveBeenCalledWith(
        expect.objectContaining({ blackOut: expect.anything() })
      );
      jest.useRealTimers();
    }
  });

  it('should create with default config', () => {
    const r = new Receiver();
    expect(r.status).toBe('reconnecting');
    expect(r.fallbackActive).toBe(false);
  });

  it('ramps output after a valid permit, does not reset on renewal, and revokes immediately', async () => {
    jest.useFakeTimers();
    const input = new WebSocketInput({ url: 'ws://example.com:9999' });
    jest.spyOn(input, 'connect').mockImplementation(() => {});
    const requests = jest.spyOn(input, 'send').mockImplementation(() => {});
    const keys = generateKeyPairSync('ed25519', {
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' }
    });
    const output = {
      send: jest.fn(), blackout: jest.fn(), sendCue: jest.fn(),
      setAircraftInhibit: jest.fn(), close: jest.fn()
    };
    const receiver = new Receiver({
      input, output, aircraftPolicy: 'configured', verifyAircraftPermit: createPermitVerifier(keys.publicKey),
      resumeRampMs: 1000, tickMs: 10
    });
    const sign = createPermitSigner(keys.privateKey);
    const permit = () => input.emit('command', sign({
      ...requests.mock.lastCall?.[0] as AircraftPermitRequest, allowed: true, ttlMs: 1500
    }));
    const brightness = () => output.send.mock.lastCall?.[0][0].b;
    receiver.start();
    try {
      input.emit('connected');
      input.emit('command', { action: 'calibrationPreview', grid: [{ h: 10, s: 20, b: 100 }] });
      permit();
      jest.advanceTimersByTime(500);
      expect(brightness()).toBeCloseTo(50);
      permit();
      input.emit('command', { action: 'projector_cue', command: { cueDown: { page: 0, cue: 0 } } });
      expect(output.sendCue).not.toHaveBeenCalledWith({ cueDown: { page: 0, cue: 0 } });
      jest.advanceTimersByTime(500);
      expect(brightness()).toBe(100);
      input.emit('command', { action: 'aircraftPermitRevoke' });
      expect(output.blackout.mock.lastCall?.[0][0].b).toBe(0);
      expect(output.setAircraftInhibit).toHaveBeenLastCalledWith(true);
      expect(output.sendCue).not.toHaveBeenCalledWith({ stopAllNow: true });
    } finally {
      await receiver.stop();
      jest.useRealTimers();
    }
  });

  it('should return output state with 49 cannons', () => {
    const r = new Receiver();
    const state = r.getOutputState();
    expect(state).toHaveLength(49);
    expect(state[0]).toHaveProperty('h');
    expect(state[0]).toHaveProperty('s');
    expect(state[0]).toHaveProperty('b');
  });

  it('should accept custom adapters', () => {
    const received: unknown[] = [];
    const input = new WebSocketInput({ url: 'ws://example.com:9999' });
    const output = new CallbackOutput((grid) => { received.push(grid); });
    const r = new Receiver({
      input,
      output,
      alpha: 0.03,
      fallbackDelay: 5000
    });
    expect(r.status).toBe('reconnecting');
    const state = r.getOutputState();
    expect(state).toHaveLength(49);
  });

  it('should accept ConsoleOutput adapter', () => {
    const output = new ConsoleOutput({ logEveryNFrames: 120 });
    const r = new Receiver({ output });
    expect(r.status).toBe('reconnecting');
  });

  it('stops rendering and keeps sending the last pattern frame', async () => {
    jest.useFakeTimers();
    const input = new WebSocketInput({ url: 'ws://example.com:9999' });
    jest.spyOn(input, 'connect').mockImplementation(() => {});
    const send = jest.fn();
    const r = new Receiver({ input, output: new CallbackOutput(send), alpha: 0.5, tickMs: 20 });
    const lit = Array.from({ length: r.getOutputState().length }, () => ({ h: 200, s: 90, b: 80 }));
    const renderFrame = jest.fn(() => lit);
    jest.mocked(createSandboxEngine).mockResolvedValueOnce({
      loadPattern: () => ({}), renderFrame, loaded: true,
      meta: {}, setParam: jest.fn(), dispose: jest.fn()
    });
    r.start();
    try {
      input.emit('command', {
        type: 'command', action: 'evalPattern', code: 'test pattern'
      });
      await jest.advanceTimersByTimeAsync(20);
      expect(send.mock.lastCall?.[0].map((cell: { b: number }) => cell.b)).toEqual(lit.map(() => 40));
      input.emit('command', { type: 'command', action: 'stopPattern' });
      jest.advanceTimersByTime(20);
      expect(send.mock.lastCall?.[0].map((cell: { b: number }) => cell.b)).toEqual(lit.map(() => 60));
      jest.advanceTimersByTime(1000);
      expect(send.mock.lastCall?.[0]).toEqual(lit);
      expect(renderFrame).toHaveBeenCalledTimes(1);
    } finally {
      await r.stop();
      jest.useRealTimers();
    }
  });

  it('applies station overlay after orientation and before sharding without interrupting animation', () => {
    const input = new WebSocketInput({ url: 'ws://example.com:9999' });
    jest.spyOn(input, 'connect').mockImplementation(() => {});
    const r = new Receiver({ input, output: new CallbackOutput(() => {}), shard: { start: 3, end: 4 } });
    r.start();
    try {
      input.emit('command', { type: 'command', action: 'setAnimation', name: 'rainbow' });
      input.emit('command', { type: 'command', action: 'setOrientation', rotation: 180, flipH: false, flipV: false });
      input.emit('command', { type: 'command', action: 'setBrightness', value: 50 });
      input.emit('command', { type: 'command', action: 'stationOverlay', cells: [
        { idx: 3, h: 240, s: 75, b: 80 }, { idx: 45, h: 120, s: 100, b: 100 }
      ] });
      expect(r.getOutputState()[0]).toEqual({ h: 240, s: 75, b: 40 });
      expect(r.animationState.currentAnimation).toBe('rainbow');
      input.emit('disconnected');
      expect(r.getOutputState()[0]).not.toEqual({ h: 240, s: 75, b: 40 });
    } finally {
      r.stop();
    }
  });

  it('applies replayed brightness once to station and operator paint without changing stored targets', () => {
    jest.useFakeTimers();
    const input = new WebSocketInput({ url: 'ws://example.com:9999' });
    jest.spyOn(input, 'connect').mockImplementation(() => {});
    const levels: number[][] = [];
    const r = new Receiver({ input, output: new CallbackOutput(grid => levels.push(grid.slice(0, 2).map(c => c.b))), alpha: 1 });
    r.start();
    try {
      input.emit('connected');
      input.emit('command', { type: 'command', action: 'setBrightness', value: 20 });
      jest.advanceTimersByTime(100);
      expect(levels).toEqual([]);
      input.emit('command', { type: 'command', action: 'stationOverlay', cells: [{ idx: 0, h: 240, s: 100, b: 80 }] });
      expect(r.getOutputState()[0].b).toBe(16);
      jest.advanceTimersByTime(100);
      expect(levels.at(-1)).toEqual([16, 0]);
      input.emit('command', { type: 'command', action: 'paint', cells: [{ idx: 1, h: 60, s: 100, b: 75 }] });
      jest.advanceTimersByTime(1000);
      expect(levels.at(-1)).toEqual([16, 15]);
      expect(r.rawGrid?.[1].targetB).toBe(75);
      input.emit('command', { type: 'command', action: 'setBrightness', value: 100 });
      jest.advanceTimersByTime(100);
      expect(levels.at(-1)).toEqual([80, 75]);
    } finally {
      r.stop();
      jest.useRealTimers();
    }
  });

  it('smooths master brightness changes for both operator and station paint in mixed output', () => {
    jest.useFakeTimers();
    const input = new WebSocketInput({ url: 'ws://example.com:9999' });
    jest.spyOn(input, 'connect').mockImplementation(() => {});
    const r = new Receiver({ input, output: new CallbackOutput(() => {}), alpha: 0.5, tickMs: 20 });
    r.start();
    try {
      input.emit('connected');
      input.emit('command', { type: 'command', action: 'paint', cells: [{ idx: 0, h: 60, s: 100, b: 80 }] });
      input.emit('command', { type: 'command', action: 'stationOverlay', cells: [{ idx: 1, h: 240, s: 100, b: 80 }] });
      jest.advanceTimersByTime(1000);
      expect(r.getOutputState().slice(0, 2).map(c => c.b)).toEqual([80, 80]);
      input.emit('command', { type: 'command', action: 'setBrightness', value: 50 });
      jest.advanceTimersByTime(20);
      expect(r.getOutputState().slice(0, 2).map(c => c.b)).toEqual([60, 60]);
      jest.advanceTimersByTime(200);
      expect(r.getOutputState()[0].b).toBe(40);
      expect(r.getOutputState()[1].b).toBeCloseTo(40, 1);
      expect(r.rawGrid?.[0].targetB).toBe(80);
    } finally {
      r.stop();
      jest.useRealTimers();
    }
  });

  it('uses the fallback brightness even when the upstream master brightness was zero', () => {
    jest.useFakeTimers();
    const input = new WebSocketInput({ url: 'ws://example.com:9999' });
    jest.spyOn(input, 'connect').mockImplementation(() => {});
    const r = new Receiver({ input, output: new CallbackOutput(() => {}), fallbackDelay: 30, alpha: 1 });
    r.start();
    try {
      input.emit('connected');
      input.emit('command', { type: 'command', action: 'setBrightness', value: 0 });
      input.emit('command', { type: 'command', action: 'paint', cells: [{ idx: 0, h: 60, s: 100, b: 100 }] });
      jest.advanceTimersByTime(17);
      expect(r.getOutputState()[0].b).toBe(0);
      jest.advanceTimersByTime(60);
      expect(r.fallbackActive).toBe(true);
      expect(r.getOutputState()[0].b).toBeGreaterThan(0);
    } finally {
      r.stop();
      jest.useRealTimers();
    }
  });

  it.each([false, true])('restores the station snapshot on keepalive after a signal timeout (local animation: %s)', localAnimation => {
    jest.useFakeTimers();
    const input = new WebSocketInput({ url: 'ws://example.com:9999' });
    jest.spyOn(input, 'connect').mockImplementation(() => {});
    const r = new Receiver({ input, output: new CallbackOutput(() => {}), fallbackDelay: 30 });
    const color = { h: 240, s: 100, b: 80 };
    r.start();
    try {
      input.emit('connected');
      if (localAnimation) input.emit('command', { type: 'command', action: 'setAnimation', name: 'rainbow' });
      input.emit('command', { type: 'command', action: 'stationOverlay', cells: [{ idx: 0, ...color }] });
      expect(r.getOutputState()[0]).toEqual(color);
      jest.advanceTimersByTime(60);
      expect(r.getOutputState()[0]).not.toEqual(color);
      input.emit('command', { type: 'command', action: 'keepalive' });
      expect(r.getOutputState()[0]).toEqual(color);
      input.emit('disconnected');
      input.emit('connected');
      input.emit('command', { type: 'command', action: 'keepalive' });
      expect(r.getOutputState()[0]).not.toEqual(color);
    } finally {
      r.stop();
      jest.useRealTimers();
    }
  });

  it('identifies only the addressed fixture, without uncovering the show or rotating the preview', () => {
    jest.useFakeTimers();
    const input = new WebSocketInput({ url: 'ws://example.com:9999' });
    jest.spyOn(input, 'connect').mockImplementation(() => {});
    const r = new Receiver({ input, output: new CallbackOutput(() => {}), alpha: 1, shard: { start: 3, end: 4 } });
    r.start();
    try {
      input.emit('connected');
      input.emit('command', { type: 'command', action: 'setOrientation', rotation: 180 });
      input.emit('command', { type: 'command', action: 'paint', cells: [{ idx: 44, h: 60, s: 100, b: 100 }] });
      input.emit('command', { type: 'command', action: 'setBrightness', value: 20 });
      jest.advanceTimersByTime(40);
      expect(r.getOutputState().map(c => c.b)).toEqual([0, 20]);
      input.emit('command', { type: 'command', action: 'stationOverlay', cells: [{ idx: 4, h: 0, s: 0, b: 0 }] });
      const grid = Array.from({ length: 49 }, (_, idx) => ({ h: 45, s: 0, b: idx === 3 ? 100 : 0 }));
      input.emit('command', { type: 'command', action: 'calibrationPreview', grid });
      expect(r.getOutputState().map(c => c.b)).toEqual([20, 0]);
      input.emit('disconnected');
      expect(r.getOutputState().map(c => c.b)).toEqual([0, 0]);
      input.emit('connected');
      input.emit('command', { type: 'command', action: 'stationOverlay', cells: [{ idx: 4, h: 0, s: 0, b: 0 }] });
      input.emit('command', { type: 'command', action: 'calibrationPreview', grid: null });
      expect(r.getOutputState().map(c => c.b)).toEqual([0, 0]);
    } finally {
      r.stop();
      jest.useRealTimers();
    }
  });

  it.each([
    { rotation: 0 as const, flipH: false, flipV: true },
    { rotation: 90 as const, flipH: false, flipV: false },
    { rotation: 270 as const, flipH: true, flipV: true }
  ])('puts inverse-addressed paint on the bound cannon under %j', orientation => {
    jest.useFakeTimers();
    const layout = resolveLayout({ preset: 'interleaved-12x2' });
    const input = new WebSocketInput({ url: 'ws://example.com:9999' });
    jest.spyOn(input, 'connect').mockImplementation(() => {});
    const r = new Receiver({ layout, input, output: new CallbackOutput(() => {}), alpha: 1 });
    const color = { h: 120, s: 100, b: 80 };
    r.start();
    try {
      input.emit('connected');
      input.emit('command', { type: 'command', action: 'setOrientation', ...orientation });
      const idx = mapGridIndex(0, layout.cols, layout.rows, orientation, true, layout.count);
      if (orientation.rotation === 0) expect(layout.fixtures[idx].kind).toBe('projector');
      input.emit('command', { type: 'command', action: 'paint', cells: [{ idx, ...color }] });
      jest.advanceTimersByTime(40);
      expect(r.getOutputState()[0]).toEqual(color);
      expect(r.getOutputState().slice(1).every(cell => cell.b === 0)).toBe(true);
    } finally {
      r.stop();
      jest.useRealTimers();
    }
  });

  describe('sharding', () => {
    it('should return full grid when no shard config', () => {
      const r = new Receiver();
      expect(r.getOutputState()).toHaveLength(49);
    });

    it('should return only sharded range when shard is configured', () => {
      const r = new Receiver({ shard: { start: 0, end: 39 } });
      const state = r.getOutputState();
      expect(state).toHaveLength(40);
    });

    it('should return correct subset for second shard', () => {
      const r = new Receiver({ shard: { start: 40, end: 48 } });
      const state = r.getOutputState();
      expect(state).toHaveLength(9);
    });

    it('should return single cannon shard', () => {
      const r = new Receiver({ shard: { start: 24, end: 24 } });
      const state = r.getOutputState();
      expect(state).toHaveLength(1);
    });

    it('shards should cover full grid without overlap', () => {
      const rA = new Receiver({ shard: { start: 0, end: 39 } });
      const rB = new Receiver({ shard: { start: 40, end: 48 } });
      const totalCannons = rA.getOutputState().length + rB.getOutputState().length;
      expect(totalCannons).toBe(49);
    });
  });
});
