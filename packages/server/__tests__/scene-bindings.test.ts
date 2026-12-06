import { bindingLayoutKey, resolveTarget, targetCatalog } from '@wavegrid/fixture-bindings';
import { loadWavegridConfig, resolveLayout, type LayoutSpec } from '@wavegrid/layout';
import { openStore } from '@wavegrid/settings';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { WebSocket } from 'ws';

import { signJwt } from '../src/jwt';
import { loadFixtureBindings } from '../src/scene-bindings';
import { startServer } from '../src/server';

const spec: LayoutSpec = {
  kind: 'fixtures', fixtures: [
    { x: 0, y: 0, label: 'F1' },
    { x: 1, y: 0, label: 'F1-2' },
    { x: 2, y: 0, label: 'F1-East-1' },
    { x: 3, y: 0, label: 'F1-East-P', kind: 'projector' }
  ]
};
const layout = resolveLayout(spec);
const scene = {
  wavegrid: 'scene', version: 1, name: 'Fixture placement', layout: spec,
  nodes: [{ children: [{ name: 'Front wash' }] }],
  siteLayout: {
    frames: ['F1', 'F1-East'].map(id => ({
      id, center: { eastM: 0, northM: 0 }, width: { m: 2 }, depth: { m: 2 }, depthBearingDegTrue: 0
    }))
  }
};
const scenePath = 'scenes/venue.scene.json';
const bindings = {
  layout: bindingLayoutKey(layout), targets: [{ ref: 'F1', fixtures: 2 }, { ref: 'Front wash', fixtures: 0 }]
};

describe('project scene bindings', () => {
  let root: string;
  let file: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'wg-scene-bindings-'));
    mkdirSync(join(root, 'show', 'scenes'), { recursive: true });
    file = join(root, 'show', 'demo.wavegrid');
    writeFileSync(join(root, 'show', scenePath), JSON.stringify(scene));
  });

  afterEach(() => {
    jest.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });

  it('derives Cannon groups by exact or longest frame-prefix matches and applies overrides', () => {
    expect(loadFixtureBindings(layout, undefined, scenePath, file)).toEqual(new Map([
      ['F1', [0, 1]], ['F1-East', [2]]
    ]));
    expect(loadFixtureBindings(layout, bindings, scenePath, file)).toEqual(new Map([
      ['F1', [2]], ['F1-East', [2]], ['Front wash', [0]]
    ]));
  });

  it('keeps live frame groups and placement restrictions when preview aim is invalid', () => {
    writeFileSync(join(root, 'show', scenePath), JSON.stringify({
      ...scene, layout: { ...spec, fixtures: spec.fixtures!.map((fixture, index) =>
        index === 0 ? { ...fixture, aim: { mode: 'terrain-clearance', target: { x: 'invalid' } } } : fixture) }
    }));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const explicit = { ...bindings, targets: [...bindings.targets, { ref: 'Not a placement', fixtures: 0 }] };
    expect(loadFixtureBindings(layout, explicit, scenePath, file)).toEqual(new Map([
      ['F1', [2]], ['F1-East', [2]], ['Front wash', [0]]
    ]));
    expect(warn.mock.calls).toEqual([[expect.stringContaining('Unknown scene placement "Not a placement"')]]);
  });

  it('rejects an override for a name not in a readable scene', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const explicit = { ...bindings, targets: [{ ref: 'Not a placement', fixtures: 0 }, ...bindings.targets] };
    const resolved = loadFixtureBindings(layout, explicit, scenePath, file);
    expect(targetCatalog(resolved).refs).toEqual(['F1', 'F1-East', 'Front wash']);
    expect(resolveTarget({ type: 'target', ref: 'F1', h: 0, s: 100, b: 100 }, resolved)?.indices).toEqual([2]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Unknown scene placement "Not a placement"'));
  });

  it.each(['missing.scene.json', 'invalid.scene.json', 'bad-geometry.scene.json'])(
    'warns and falls back to explicit bindings when %s is unavailable or invalid', path => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
      writeFileSync(join(root, 'show', 'invalid.scene.json'), '{');
      writeFileSync(join(root, 'show', 'bad-geometry.scene.json'), JSON.stringify({
        ...scene, nodes: [{ position: ['not a coordinate'] }]
      }));
      expect(loadFixtureBindings(layout, bindings, path, file)).toEqual(new Map([['F1', [2]], ['Front wash', [0]]]));
      expect(warn).toHaveBeenCalledWith(expect.stringContaining(`Fixture scene "${path}" could not be loaded:`));
    }
  );

  it('publishes the active linked scene bindings from the brain', async () => {
    const saved = { ...process.env };
    let brain: ReturnType<typeof startServer> | undefined;
    let socket: WebSocket | undefined;
    try {
      process.env.APPSTASH_BASE_DIR = join(root, 'store');
      process.env.WG_STATE_DIR = join(root, 'store');
      process.env.WG_JWT_SECRET = 'scene-test-jwt';
      delete process.env.WAVEGRID_PROJECT;
      const config = { layout: spec, scene: scenePath, bindings, server: { host: '127.0.0.1', port: 0 } };
      openStore().openProjectFile(file, { wavegrid: 'project', version: 1, name: 'demo', config }, { activate: true });
      brain = startServer(loadWavegridConfig({ overrides: config }), { uiDir: null, advertise: false });
      await brain.ready;
      const address = brain.server.address();
      if (!address || typeof address === 'string') throw new Error('Expected TCP port');
      socket = new WebSocket(`ws://127.0.0.1:${address.port}/?token=${signJwt('operator')}`);
      const catalog = await new Promise<unknown>((resolve, reject) => {
        socket!.on('message', message => {
          const packet = JSON.parse(message.toString());
          if (packet.type === 'target_catalog') resolve(packet);
        });
        socket!.once('error', reject);
        socket!.once('close', () => reject(new Error('Socket closed before target catalog')));
      });
      expect(catalog).toEqual({ type: 'target_catalog', refs: ['F1', 'F1-East', 'Front wash'] });
    } finally {
      socket?.terminate();
      brain?.stop();
      process.env = saved;
    }
  });
});
