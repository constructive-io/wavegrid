import { loadWavegridConfig } from '@wavegrid/layout';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { WebSocket } from 'ws';

import { signJwt } from '../src/jwt';
import { startServer, type ServerHandle } from '../src/server';

const code = '({ render(ctx) { ctx.set(0, ctx.p.paint[0], ctx.p.paint[1], ctx.p.level); } })';
const params = { anim: 'still', flow: 'wheel', stops: [[200, 90]], paint: [200, 90], level: 80 };
const receiverKey = 'test-paint-replay-receiver';
type Packet = Record<string, unknown>;

describe('Paint look replay after a brain restart', () => {
  let root: string;
  let env: NodeJS.ProcessEnv;
  let handle: ServerHandle | undefined;
  const sockets: WebSocket[] = [];

  beforeEach(() => {
    env = { ...process.env };
    root = mkdtempSync(join(tmpdir(), 'wg-paint-replay-'));
    process.env.APPSTASH_BASE_DIR = root;
    process.env.WG_STATE_DIR = root;
    process.env.WG_JWT_SECRET = 'test-paint-replay-jwt';
    process.env.WG_RECEIVER_KEY = receiverKey;
    delete process.env.WAVEGRID_PROJECT;
  });

  function stop() {
    for (const socket of sockets.splice(0)) socket.terminate();
    handle?.stop();
    handle = undefined;
  }

  afterEach(() => {
    stop();
    process.env = env;
    rmSync(root, { recursive: true, force: true });
  });

  async function start() {
    const brain = startServer(loadWavegridConfig({ cwd: root, overrides: {
      server: { host: '127.0.0.1', port: 0 }
    } }), { uiDir: null, advertise: false });
    handle = brain;
    await brain.ready;
    const address = brain.server.address();
    if (!address || typeof address === 'string') throw new Error('Expected TCP port');
    return address.port;
  }

  function connect(port: number, query: string) {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/?${query}`);
    sockets.push(socket);
    const packets: Packet[] = [];
    socket.on('message', raw => packets.push(JSON.parse(raw.toString())));
    return {
      packets,
      send: (packet: Packet) => socket.send(JSON.stringify(packet)),
      disconnect: () => new Promise<void>(resolve => {
        socket.once('close', () => resolve());
        socket.close();
      })
    };
  }

  async function until(packets: Packet[], matches: (packet: Packet) => boolean) {
    const deadline = Date.now() + 2000;
    for (;;) {
      const packet = packets.find(matches);
      if (packet) return packet;
      if (Date.now() >= deadline) throw new Error('Expected WebSocket packet was not delivered');
      await new Promise(resolve => setTimeout(resolve, 10));
    }
  }

  const evalPattern = (packet: Packet) => packet.type === 'command' && packet.action === 'evalPattern';
  const looksState = (packet: Packet) => packet.type === 'looks_state';
  const patternState = (packet: Packet) => packet.type === 'pattern_state';
  const operator = (port: number) => connect(port, `token=${signJwt('operator')}`);
  const receiver = (port: number) => connect(port, `key=${receiverKey}`);

  it('syncs paint properties and rig settings to operators live, on join, and after a restart', async () => {
    const port = await start();
    const first = operator(port);
    const second = operator(port);
    const live = receiver(port);
    const brushState = (packet: Packet) => packet.type === 'paint_brush';
    const settings = (packet: Packet) => packet.type === 'settings';
    const defaultBrush = { h: 220, s: 90, b: 100, brushSize: 1, softEdge: false, trailFade: false, basicBlack: false };
    expect(await until(first.packets, brushState)).toEqual({ type: 'paint_brush', brush: defaultBrush });
    expect(await until(second.packets, settings)).toMatchObject({ alpha: 10 ** -1.35, speed: 1 });
    expect(await until(live.packets, settings)).toMatchObject({ alpha: 10 ** -1.35, speed: 1 });

    const firstPatch = { h: 90, s: 45, b: 0, brushSize: 4, softEdge: true, trailFade: true };
    first.send({ type: 'paint_brush', brush: firstPatch });
    await Promise.all([first, second].map(async client => {
      expect(await until(client.packets, packet => brushState(packet) && (packet.brush as typeof defaultBrush).brushSize === 4))
        .toEqual({ type: 'paint_brush', brush: { ...defaultBrush, ...firstPatch } });
    }));
    const finalBrush = { ...defaultBrush, ...firstPatch, basicBlack: true };
    second.send({ type: 'paint_brush', brush: { basicBlack: true, h: 'invalid' } });
    expect(await until(first.packets, packet => brushState(packet) && (packet.brush as typeof defaultBrush).basicBlack))
      .toEqual({ type: 'paint_brush', brush: finalBrush });

    first.send({ type: 'smoothness', value: 0.2 });
    first.send({ type: 'anim_speed', value: 2 });
    second.send({ type: 'attack', value: 0.5 });
    second.send({ type: 'master_brightness', value: 0.8 });
    const finalSettings = { alpha: 0.2, speed: 2, attack: 0.5, masterBrightness: 80 };
    for (const client of [first, second]) {
      for (const [key, value] of Object.entries(finalSettings)) {
        expect(await until(client.packets, packet => settings(packet) && packet[key] === value)).toMatchObject({ [key]: value });
      }
      expect(await until(client.packets, packet => settings(packet) &&
        Object.entries(finalSettings).every(([key, value]) => packet[key] === value))).toMatchObject(finalSettings);
    }
    expect(await until(live.packets, packet => packet.action === 'setSmoothness' && packet.value === 0.2)).toMatchObject({ type: 'command' });
    expect(await until(live.packets, packet => packet.action === 'setSpeed' && packet.value === 2)).toMatchObject({ type: 'command' });
    expect(live.packets.some(brushState)).toBe(false);

    for (const runningPort of [port, 0]) {
      if (!runningPort) stop();
      const joining = operator(runningPort || await start());
      expect(await until(joining.packets, brushState)).toEqual({ type: 'paint_brush', brush: finalBrush });
      expect(await until(joining.packets, settings)).toMatchObject(finalSettings);
    }
  });

  it('marks identification frames and rejects tablet paint while identifying', async () => {
    const port = await start();
    const ui = operator(port);
    const live = receiver(port);
    await until(ui.packets, looksState);
    await until(live.packets, looksState);
    ui.send({ type: 'physical_preview', physicalIndex: 0 });
    await until(ui.packets, packet => packet.type === 'state' && packet.calibrationMode === true);
    const joining = operator(port);
    expect(await until(joining.packets, packet => packet.type === 'state'))
      .toMatchObject({ calibrationMode: true });
    const stroke = { type: 'cannon', index: 0, h: 120, s: 100, b: 80 };
    ui.send({ ...stroke, tablet: true });
    ui.send({ type: 'calibration_mode', enabled: false });
    ui.send({ ...stroke, b: 60, tablet: true });
    const paint = await until(live.packets, packet => packet.action === 'paint');
    expect(paint).toMatchObject({ cells: [{ idx: 0, h: 120, s: 100, b: 60 }] });
  });

  it.each([0.5, 0])('replays only the original static paint at master brightness %s', async value => {
    const port = await start();
    const ui = operator(port);
    const live = receiver(port);
    await until(ui.packets, looksState);
    await until(live.packets, looksState);
    const stroke = { h: 120, s: 100, b: 80 };
    ui.send({ type: 'cannon', index: 0, ...stroke });
    await until(live.packets, packet => packet.action === 'paint');
    ui.send({ type: 'master_brightness', value });
    await until(live.packets, packet => packet.action === 'setBrightness' && packet.value === value * 100);

    const joining = receiver(port);
    await until(joining.packets, looksState);
    const paint = joining.packets.findIndex(packet => packet.action === 'paint');
    expect(paint).toBeGreaterThan(0);
    expect(joining.packets.slice(0, paint)).toContainEqual({
      type: 'command', action: 'setBrightness', value: value * 100
    });
    expect((joining.packets[paint].cells as { idx: number; b: number }[]).filter(cell => cell.b > 0))
      .toEqual([{ idx: 0, ...stroke }]);
  });

  it('applies hard Off at full Attack without changing the Attack of subsequent strokes', async () => {
    const port = await start();
    const ui = operator(port);
    const live = receiver(port);
    await until(ui.packets, looksState);
    await until(live.packets, looksState);
    const stroke = { type: 'cannon', index: 0, h: 120, s: 100, b: 100 };
    ui.send({ type: 'attack', value: 1 });
    ui.send(stroke);
    ui.send({ type: 'attack', value: 0.05 });
    await until(live.packets, packet => packet.action === 'setAttack' && packet.value === 0.05);
    live.packets.length = 0;
    ui.send({ ...stroke, b: 0, hardOff: true });
    ui.send({ ...stroke, index: 1 });
    await until(live.packets, packet => packet.action === 'paint' &&
      (packet.cells as { idx: number }[])[0].idx === 1);
    expect(live.packets.filter(packet => packet.action === 'setAttack' || packet.action === 'paint')).toEqual([
      { type: 'command', action: 'setAttack', value: 1 },
      { type: 'command', action: 'paint', cells: [{ idx: 0, h: 120, s: 100, b: 0 }] },
      { type: 'command', action: 'setAttack', value: 0.05 },
      { type: 'command', action: 'paint', cells: [{ idx: 1, h: 120, s: 100, b: 100 }] }
    ]);
    const joining = receiver(port);
    const replay = await until(joining.packets, packet => packet.action === 'paint');
    expect(replay.cells).toEqual(expect.arrayContaining([
      expect.objectContaining({ idx: 0, b: 0 }), expect.objectContaining({ idx: 1, b: 5 })
    ]));
  });

  it('hands the active Paint look and its latest params to a newly connected receiver', async () => {
    const port = await start();
    const ui = operator(port);
    const live = receiver(port);
    await until(ui.packets, looksState);
    ui.send({ type: 'evalPattern', code, params: { ...params, paint: [0, 100] } });
    expect(await until(live.packets, evalPattern)).toMatchObject({ code, params: { paint: [0, 100] } });
    ui.send({ type: 'master_brightness', value: 0 });
    expect(await until(live.packets, packet => packet.action === 'setBrightness' && packet.value === 0))
      .toMatchObject({ type: 'command' });
    ui.send({ type: 'setPatternParam', name: 'paint', value: params.paint });
    ui.send({ type: 'saveLook', name: 'Blue window', params });
    await until(ui.packets, packet => looksState(packet) && Array.isArray(packet.looks) && packet.looks.length > 0);
    stop();

    const restartedPort = await start();
    const restoredUi = operator(restartedPort);
    const restoredReceiver = receiver(restartedPort);
    expect(await until(restoredUi.packets, looksState)).toMatchObject({
      looks: [{ name: 'Blue window', params: { ...params, plugin: 'grace/gracepaint' } }]
    });
    // The initial looks packet comes after any pattern replay on this socket.
    await until(restoredReceiver.packets, looksState);
    const replay = restoredReceiver.packets.findIndex(evalPattern);
    expect(restoredReceiver.packets[replay]).toMatchObject({ code, params });
    expect(restoredReceiver.packets.slice(0, replay).find(packet => packet.action === 'setBrightness'))
      .toEqual({ type: 'command', action: 'setBrightness', value: 0 });
    expect(await until(restoredUi.packets, packet => packet.type === 'settings')).toMatchObject({ masterBrightness: 0 });
    expect(await until(restoredUi.packets, patternState)).toMatchObject({ active: true, code, params });
  });

  it('preserves static paint after the toolbar stop sequence and restart', async () => {
    const ui = operator(await start());
    await until(ui.packets, looksState);
    const stroke = { h: 120, s: 100, b: 80 };
    ui.send({ type: 'cannon', index: 0, ...stroke });
    ui.send({ type: 'stopPattern' });
    ui.send({ type: 'animation', name: 'stop' });
    await until(ui.packets, packet => packet.action === 'stop');
    stop();

    const restored = receiver(await start());
    expect(await until(restored.packets, packet => packet.action === 'paint'))
      .toMatchObject({ cells: expect.arrayContaining([{ idx: 0, ...stroke }]) });
  });

  it('keeps the last pattern frame and the saved look without activating it after a stop and restart', async () => {
    const ui = operator(await start());
    await until(ui.packets, looksState);
    ui.send({ type: 'smoothness', value: 1 });
    ui.send({ type: 'evalPattern', code, params });
    await until(ui.packets, packet => patternState(packet) && packet.active === true);
    const lastFrame = await until(ui.packets, packet => packet.type === 'state' &&
      Array.isArray(packet.grid) && packet.grid[0]?.b === params.level);
    ui.send({ type: 'saveLook', name: 'Blue window', params });
    ui.send({ type: 'stopPattern' });
    const stopped = await until(ui.packets, packet => packet.type === 'command' && packet.action === 'stopPattern');
    const stopIndex = ui.packets.indexOf(stopped);
    const nextState = await until(ui.packets, packet =>
      packet.type === 'state' && ui.packets.indexOf(packet) > stopIndex);
    expect(nextState.grid).toEqual(lastFrame.grid);
    stop();

    const port = await start();
    const restored = receiver(port);
    const restoredUi = operator(port);
    expect(await until(restored.packets, looksState)).toMatchObject({ looks: [{ name: 'Blue window' }] });
    expect(restored.packets.some(evalPattern)).toBe(false);
    expect(await until(restoredUi.packets, patternState)).toMatchObject({ active: false });
    expect(await until(restoredUi.packets, packet => packet.type === 'state'))
      .toMatchObject({ grid: lastFrame.grid });
  });

  it('does not let an old operator socket overwrite the shutdown snapshot', async () => {
    const ui = operator(await start());
    await until(ui.packets, looksState);
    ui.send({ type: 'evalPattern', code, params });
    await until(ui.packets, packet => patternState(packet) && packet.active === true);
    handle!.stop();

    const file = join(root, 'server-0.json');
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ pattern: { code, params } });
    ui.send({ type: 'clear' });
    // Wait past the save debounce while the client keeps its old socket open.
    await new Promise(resolve => setTimeout(resolve, 1250));

    const restored = receiver(await start());
    await until(restored.packets, looksState);
    expect(restored.packets.find(evalPattern)).toMatchObject({ code, params });
  });

  it('stops a reconnecting receiver’s stale pattern and replays the last frame', async () => {
    const port = await start();
    const ui = operator(port);
    const live = receiver(port);
    const stopPattern = (packet: Packet) => packet.type === 'command' && packet.action === 'stopPattern';
    await until(ui.packets, looksState);
    await until(live.packets, looksState);
    ui.send({ type: 'evalPattern', code, params });
    await until(live.packets, evalPattern);
    await until(ui.packets, packet => packet.type === 'state' &&
      Array.isArray(packet.grid) && packet.grid[0]?.b > 0);
    live.packets.length = 0;
    await live.disconnect();
    ui.send({ type: 'stopPattern' });
    await until(ui.packets, stopPattern);
    expect(live.packets.some(stopPattern)).toBe(false);

    const reconnected = receiver(port);
    await until(reconnected.packets, looksState);
    const stopIndex = reconnected.packets.findIndex(stopPattern);
    const paintIndex = reconnected.packets.findIndex(packet => packet.action === 'paint');
    expect(stopIndex).toBeGreaterThanOrEqual(0);
    expect(paintIndex).toBeGreaterThan(stopIndex);
    expect(reconnected.packets[paintIndex]).toMatchObject({
      cells: expect.arrayContaining([{ idx: 0, h: 200, s: 90, b: params.level }])
    });
    expect(reconnected.packets.some(evalPattern)).toBe(false);
  });

  it.each([false, true])('replays a missed Clear to a reconnecting receiver (restart: %s)', async restart => {
    let port = await start();
    const ui = operator(port);
    const live = receiver(port);
    const clear = (packet: Packet) => packet.type === 'command' && packet.action === 'clear';
    await until(ui.packets, looksState);
    await until(live.packets, looksState);
    expect(live.packets.some(clear)).toBe(false);

    ui.send({ type: 'cannon', index: 0, h: 120, s: 100, b: 80 });
    await until(live.packets, packet => packet.action === 'paint');
    await live.disconnect();
    ui.send({ type: 'clear' });
    await until(ui.packets, clear);
    expect(live.packets.some(clear)).toBe(false);
    if (restart) {
      stop();
      port = await start();
    }

    const reconnected = receiver(port);
    await until(reconnected.packets, looksState);
    expect(reconnected.packets.some(clear)).toBe(true);
    expect(reconnected.packets.some(packet => packet.action === 'paint')).toBe(false);
  });

  it('uses the saved speed for both the restored preview and receiver handoff', async () => {
    const timedCode = '({ render(ctx) { ctx.set(0, 200, 90, ctx.t >= 40 ? 80 : 0); } })';
    writeFileSync(join(root, 'server-0.json'), JSON.stringify({
      animSpeed: 5, currentAlpha: 1, pattern: { code: timedCode, params }
    }));
    const realNow = Date.now;
    let offset = 0;
    const clock = jest.spyOn(Date, 'now').mockImplementation(() => realNow() + offset);
    try {
      const restored = receiver(await start());
      await until(restored.packets, looksState);
      const replay = restored.packets.findIndex(evalPattern);
      expect(restored.packets[replay]).toMatchObject({ code: timedCode });
      expect(restored.packets.slice(0, replay).find(packet => packet.action === 'setSpeed'))
        .toEqual({ type: 'command', action: 'setSpeed', value: 5 });

      offset = 10_000;
      await until(restored.packets, packet => packet.type === 'state' &&
        Array.isArray(packet.grid) && packet.grid[0]?.b === 80);
    } finally {
      clock.mockRestore();
    }
  });

  it('starts without relaying a persisted pattern that cannot be loaded', async () => {
    writeFileSync(join(root, 'server-0.json'), JSON.stringify({ pattern: { code: 'broken(', params } }));
    const restored = receiver(await start());
    await until(restored.packets, looksState);
    expect(restored.packets.find(packet => packet.action === 'setBrightness'))
      .toEqual({ type: 'command', action: 'setBrightness', value: 100 });
    expect(restored.packets.some(evalPattern)).toBe(false);
    expect(await until(restored.packets, patternState)).toMatchObject({ active: false });
  });
});
