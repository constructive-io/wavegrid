import fs from 'fs';
import os from 'os';
import path from 'path';

import { bindingLayoutKey } from '@wavegrid/fixture-bindings';
import { DEFAULT_CONFIG, resolveLayout } from '@wavegrid/layout';

import { openStore, parseProjectFile, type ProjectFile } from '../src';

function tmp(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function sampleFile(): ProjectFile {
  return {
    wavegrid: 'project',
    version: 1,
    name: 'venue',
    description: 'A venue kept in its own repo',
    config: {
      layout: {
        kind: 'fixtures',
        fixtures: [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
          { x: 2, y: 0 }
        ]
      },
      mode: 'local',
      activeLightMap: 'swap'
    } as never,
    lightMaps: [{ name: 'swap', numCannons: 3, gridColumns: 3, physicalLights: [1, 0, 2] }],
    looks: [{ id: 'l1', name: 'Blue', params: { hue: 240 } }],
    devices: [{ id: 'dev-1', name: 'foh', layout: 'fixtures', mode: 'simple', shard: null }],
    stations: [{ id: 'booth', passcode: 'not-a-real-field-yet' }]
  };
}

function writeJson(file: string, data: unknown): void {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

describe('project files', () => {
  it('rejects a misspelled outlet plugId before opening the project', () => {
    const store = openStore({ baseDir: tmp('wg-pf-store-') });
    const file = path.join(tmp('wg-pf-repo-'), 'venue.wavegrid');
    const project = sampleFile();
    const valid = { label: 'First', driver: 'shelly', plugId: 'first' };
    const malformed = { label: 'Second', driver: 'jetstream', plugID: 'second' };
    const outletPanels = [{ id: 'effects', label: 'Effects', outlets: [valid, malformed] }];
    expect(() => store.openProjectFile(file, { ...project, config: { ...project.config, outletPanels } }))
      .toThrow('config.outletPanels[0].outlets[1].plugId must be a non-empty string');
    expect(store.hasProject('venue')).toBe(false);

    outletPanels[0].outlets.pop();
    store.openProjectFile(file, { ...project, config: { ...project.config, outletPanels } });
    expect(store.getProjectConfig('venue')?.outletPanels).toEqual(outletPanels);
  });

  it('keeps hidden UI features and rejects unknown ones before opening the project', () => {
    const store = openStore({ baseDir: tmp('wg-pf-store-') });
    const file = path.join(tmp('wg-pf-repo-'), 'venue.wavegrid');
    const project = sampleFile();
    expect(() => store.openProjectFile(file, { ...project, config: { ...project.config, ui: { features: { planes: false } } } }))
      .toThrow('config.ui.features.planes is not a UI feature');
    expect(store.hasProject('venue')).toBe(false);

    const ui = { features: { aircraft: false, outlets: false } };
    store.openProjectFile(file, { ...project, config: { ...project.config, ui } });
    expect(store.getProjectConfig('venue')?.ui).toEqual(ui);
  });

  it('round-trips fixture bindings and rejects them against a different layout revision', () => {
    const store = openStore({ baseDir: tmp('wg-pf-store-') });
    const file = path.join(tmp('wg-pf-repo-'), 'venue.wavegrid');
    const project = sampleFile();
    const bindings = {
      layout: bindingLayoutKey(resolveLayout(project.config.layout!)),
      targets: [{ ref: 'tower-east', fixtures: [0, 1] }]
    };
    project.config.bindings = bindings;
    project.config.scene = 'scenes/tower.scene.json';
    store.openProjectFile(file, project);
    store.saveProjectFile('venue');
    expect(parseProjectFile(JSON.parse(fs.readFileSync(file, 'utf8'))).config.bindings).toEqual(bindings);
    expect(store.getProjectConfig('venue')?.scene).toBe('scenes/tower.scene.json');
    expect(parseProjectFile(JSON.parse(fs.readFileSync(file, 'utf8'))).config.scene).toBe('scenes/tower.scene.json');
    expect(() => parseProjectFile({ ...project, config: { ...project.config, scene: [] } })).toThrow('config.scene must be a non-empty path');
    project.config.layout = DEFAULT_CONFIG.layout;
    expect(() => parseProjectFile(project)).toThrow('config.bindings: Bindings do not match the layout revision.');
  });

  it('rejects stale bindings on save without overwriting the last valid file', () => {
    const store = openStore({ baseDir: tmp('wg-pf-store-') });
    const file = path.join(tmp('wg-pf-repo-'), 'venue.wavegrid');
    const project = sampleFile();
    project.config.bindings = {
      layout: bindingLayoutKey(resolveLayout(project.config.layout!)),
      targets: [{ ref: 'tower-east', fixtures: [0, 1] }]
    };
    store.openProjectFile(file, project);
    store.saveProjectFile('venue');
    const valid = fs.readFileSync(file, 'utf8');

    store.saveProjectConfig('venue', { ...project.config, layout: DEFAULT_CONFIG.layout });

    expect(() => store.saveProjectFile('venue')).toThrow('config.bindings: Bindings do not match the layout revision.');
    expect(fs.readFileSync(file, 'utf8')).toBe(valid);
  });

  it('preserves the referenced scene across save-as and subsequent saves', () => {
    const root = tmp('wg-pf-scene-');
    const store = openStore({ baseDir: path.join(root, 'store') });
    const source = path.join(root, 'original', 'venue.wavegrid');
    const destination = path.join(root, 'copy', 'nested', 'venue.wavegrid');
    const scene = path.join(path.dirname(source), 'scenes', 'tower.scene.json');
    fs.mkdirSync(path.dirname(scene), { recursive: true });
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    writeJson(scene, { wavegrid: 'scene', version: 1 });
    const project = sampleFile();
    project.config.scene = path.join('scenes', 'tower.scene.json');
    store.openProjectFile(source, project);
    store.saveProjectFile('venue', { file: destination });
    expect(store.getProjectFileLink('venue')?.path).toBe(destination);
    expect(path.resolve(path.dirname(destination), store.getProjectConfig('venue')!.scene!)).toBe(scene);
    const saved = store.saveProjectFile('venue');
    const reopened = parseProjectFile(JSON.parse(fs.readFileSync(saved.file, 'utf8')));
    expect(path.resolve(path.dirname(saved.file), reopened.config.scene!)).toBe(scene);
  });

  it('round-trips Shelly settings without exporting the device password', () => {
    const store = openStore({ baseDir: tmp('wg-pf-store-') });
    const file = path.join(tmp('wg-pf-repo-'), 'venue.wavegrid');
    const project = sampleFile();
    const shelly = { plugs: [{ id: 'foh', label: 'Front of house', host: 'plug.local', channel: 0, enabled: true }] };
    project.config.shelly = shelly;
    store.openProjectFile(file, project);
    store.setShellyPassword('venue', 'foh', 'local-test-password');
    expect(store.getProjectConfig('venue')?.shelly).toEqual(shelly);
    expect(store.getShellyPassword('venue', 'foh')).toBe('local-test-password');
    store.saveProjectFile('venue');
    const saved = fs.readFileSync(file, 'utf8');
    expect(JSON.parse(saved).config.shelly).toEqual(shelly);
    expect(saved).not.toContain('local-test-password');
  });

  it('round-trips Jetstream configuration without exporting the Tuya key', () => {
    const store = openStore({ baseDir: tmp('wg-pf-store-') });
    const file = path.join(tmp('wg-pf-repo-'), 'venue.wavegrid');
    const project = sampleFile();
    const jetstream = { plugs: [{ id: 'foh', label: 'Front of house', host: 'plug.local',
      enabled: true, transport: 'tuya' as const, deviceId: 'test-device', version: '3.4' as const }] };
    project.config.jetstream = jetstream;
    store.openProjectFile(file, project);
    const key = 'test-key-notreal';
    store.setJetstreamLocalKey('venue', 'foh', key);
    expect(store.getJetstreamLocalKey('venue', 'foh')).toBe(key);
    expect(store.getProjectConfig('venue')?.jetstream).toEqual(jetstream);
    store.saveProjectFile('venue');
    const saved = fs.readFileSync(file, 'utf8');
    expect(JSON.parse(saved).config.jetstream).toEqual(jetstream);
    expect(saved).not.toContain(key);
  });

  it('opens a file into the store without secrets or users in it', () => {
    const store = openStore({ baseDir: tmp('wg-pf-store-') });
    const file = path.join(tmp('wg-pf-repo-'), 'venue.wavegrid');
    writeJson(file, sampleFile());

    const result = store.openProjectFile(file, JSON.parse(fs.readFileSync(file, 'utf8')), { activate: true });

    expect(result).toMatchObject({ project: 'venue', created: true, generatedSecrets: true, lightMapCount: 1, lookCount: 1, deviceCount: 1 });
    expect(store.getProjectConfig('venue')?.activeLightMap).toBe('swap');
    expect(store.readLightMap('venue', 'swap')?.physicalLights).toEqual([1, 0, 2]);
    expect(store.listDevices('venue')).toHaveLength(1);
    const looks = JSON.parse(fs.readFileSync(path.join(store.stateDir('venue'), 'looks.json'), 'utf8'));
    expect(looks.looks[0].name).toBe('Blue');
    expect(store.getProjectFileLink('venue')?.path).toBe(path.resolve(file));
  });

  it('saves back to the same file, keeping unknown sections and leaving out secrets', () => {
    const store = openStore({ baseDir: tmp('wg-pf-store-') });
    const file = path.join(tmp('wg-pf-repo-'), 'venue.wavegrid');
    writeJson(file, sampleFile());
    store.openProjectFile(file, JSON.parse(fs.readFileSync(file, 'utf8')));
    store.addUser('venue', 'admin', 'wavegrid123');

    const { file: written } = store.saveProjectFile('venue');
    expect(written).toBe(path.resolve(file));

    const text = fs.readFileSync(file, 'utf8');
    const saved = JSON.parse(text);
    expect(saved.wavegrid).toBe('project');
    expect(saved.description).toBe('A venue kept in its own repo');
    expect(saved.stations).toEqual([{ id: 'booth', passcode: 'not-a-real-field-yet' }]);
    expect(saved.config.layout.kind).toBe('fixtures');
    expect(saved.lightMaps).toHaveLength(1);
    expect(saved.looks).toHaveLength(1);
    expect(saved.users).toBeUndefined();
    expect(saved.secrets).toBeUndefined();
    const secrets = store.readSecrets('venue');
    expect(text).not.toContain(secrets.jwtSecret as string);
    expect(text).not.toContain(secrets.receiverKey as string);
  });

  it('re-opening the linked file refreshes the project and keeps secrets and device addresses', () => {
    const store = openStore({ baseDir: tmp('wg-pf-store-') });
    const file = path.join(tmp('wg-pf-repo-'), 'venue.wavegrid');
    writeJson(file, sampleFile());
    store.openProjectFile(file, JSON.parse(fs.readFileSync(file, 'utf8')));
    const secrets = store.readSecrets('venue');
    store.registerDevice('venue', { id: 'dev-1', name: 'foh', address: '10.0.0.5', layout: 'fixtures', mode: 'simple', shard: null } as never);

    const edited: ProjectFile = { ...sampleFile(), lightMaps: [], config: { ...sampleFile().config, activeLightMap: null } };
    writeJson(file, edited);
    const result = store.openProjectFile(file, edited);

    expect(result.created).toBe(false);
    expect(result.generatedSecrets).toBe(false);
    expect(store.readSecrets('venue')).toEqual(secrets);
    expect(store.listLightMaps('venue')).toHaveLength(0);
    expect(store.listDevices('venue')[0].address).toBe('10.0.0.5');
  });

  it('rejects project names that are not a single directory', () => {
    expect(() => parseProjectFile({ ...sampleFile(), name: '..' })).toThrow(/"name"/);
    expect(() => parseProjectFile({ ...sampleFile(), name: '.' })).toThrow(/"name"/);
    const store = openStore({ baseDir: tmp('wg-pf-store-') });
    const file = path.join(tmp('wg-pf-repo-'), 'venue.wavegrid');
    expect(() => store.openProjectFile(file, sampleFile(), { name: '..' })).toThrow(/Invalid project name/);
    expect(() => store.createProject('..', {} as never)).toThrow(/Invalid project name/);
    expect(store.listProjects()).toEqual([]);
  });

  it('keeps this machine’s OSC target across a refresh when the file has none', () => {
    const store = openStore({ baseDir: tmp('wg-pf-store-') });
    const file = path.join(tmp('wg-pf-repo-'), 'venue.wavegrid');
    const first = store.openProjectFile(file, sampleFile());
    expect(first.keptLocalOsc).toBe(false);
    const beyond = { host: '10.0.0.9', port: 8000, gridOrder: 'row' as const };
    store.saveProjectConfig('venue', {
      ...store.getProjectConfig('venue')!,
      osc: { beyond, routingConfig: '/etc/wavegrid/routing.json' }
    });

    const refreshed = store.openProjectFile(file, sampleFile());
    expect(refreshed.keptLocalOsc).toBe(true);
    expect(store.getProjectConfig('venue')?.osc).toEqual({ beyond, routingConfig: '/etc/wavegrid/routing.json' });

    const withOsc = sampleFile();
    withOsc.config = { ...withOsc.config, osc: { beyond: { ...beyond, port: 9000 } } };
    const again = store.openProjectFile(file, withOsc);
    expect(again.keptLocalOsc).toBe(false);
    expect(store.getProjectConfig('venue')?.osc).toEqual({ beyond: { ...beyond, port: 9000 } });
  });

  it('keeps a local receiver.lightMap unless the file names an active light map', () => {
    const store = openStore({ baseDir: tmp('wg-pf-store-') });
    const file = path.join(tmp('wg-pf-repo-'), 'venue.wavegrid');
    const noActive = sampleFile();
    noActive.config = { ...noActive.config, activeLightMap: null };
    store.openProjectFile(file, noActive);
    const receiver = {
      alpha: 0.5,
      fallbackDelay: 1000,
      server: 'ws://10.0.0.2:3000',
      lightMap: '/etc/wavegrid/light-map.json'
    };
    store.saveProjectConfig('venue', { ...store.getProjectConfig('venue')!, receiver });

    store.openProjectFile(file, noActive);
    expect(store.getProjectConfig('venue')?.receiver).toEqual({
      ...DEFAULT_CONFIG.receiver,
      lightMap: '/etc/wavegrid/light-map.json'
    });

    store.openProjectFile(file, sampleFile());
    expect(store.getProjectConfig('venue')?.receiver?.lightMap).toBeUndefined();
  });

  it('applies deletions when a refreshed file has no looks or devices', () => {
    const store = openStore({ baseDir: tmp('wg-pf-store-') });
    const file = path.join(tmp('wg-pf-repo-'), 'venue.wavegrid');
    store.openProjectFile(file, sampleFile());
    const { looks: _looks, devices: _devices, ...rest } = sampleFile();
    store.openProjectFile(file, rest);
    expect(store.listDevices('venue')).toHaveLength(0);
    const looks = JSON.parse(fs.readFileSync(path.join(store.stateDir('venue'), 'looks.json'), 'utf8'));
    expect(looks.looks).toEqual([]);
  });

  it('rejects a bad light map before touching the existing project', () => {
    const store = openStore({ baseDir: tmp('wg-pf-store-') });
    const file = path.join(tmp('wg-pf-repo-'), 'venue.wavegrid');
    store.openProjectFile(file, sampleFile());
    const bad = { ...sampleFile(), lightMaps: [{ name: 'bar/main', numCannons: 3, gridColumns: 3, physicalLights: [0, 1, 2] }] };
    expect(() => store.openProjectFile(file, bad)).toThrow(/lightMaps\[0\] name/);
    expect(store.readLightMap('venue', 'swap')).toBeTruthy();
    const dup = { ...sampleFile(), lightMaps: [sampleFile().lightMaps![0], sampleFile().lightMaps![0]] };
    expect(() => parseProjectFile(dup)).toThrow(/repeats the name/);
  });

  it('refuses to replace a project that came from somewhere else unless told to', () => {
    const store = openStore({ baseDir: tmp('wg-pf-store-') });
    store.createProject('venue', { layout: { preset: 'nova' } } as never);
    const file = path.join(tmp('wg-pf-repo-'), 'venue.wavegrid');
    expect(() => store.openProjectFile(file, sampleFile())).toThrow(/already exists/);
    expect(store.openProjectFile(file, sampleFile(), { overwrite: true }).created).toBe(false);
    expect(store.openProjectFile(file, sampleFile(), { name: 'venue-copy' }).project).toBe('venue-copy');
  });

  it('leaves machine-local paths out of a saved file, with a warning', () => {
    const store = openStore({ baseDir: tmp('wg-pf-store-') });
    store.createProject('rig', { layout: { preset: 'nova' }, osc: { routingConfig: '/home/me/routing.json' } } as never);
    const file = path.join(tmp('wg-pf-repo-'), 'rig.wavegrid');
    const result = store.saveProjectFile('rig', { file });
    expect(result.warnings.join('\n')).toMatch(/routingConfig/);
    expect(JSON.parse(fs.readFileSync(file, 'utf8')).config.osc?.routingConfig).toBeUndefined();
    expect(() => store.saveProjectFile('nope', { file })).toThrow(/Unknown project/);
  });

  it('validates the whole file before writing anything', () => {
    expect(() => parseProjectFile({ wavegrid: 'project-export', version: 1 })).toThrow(/Not a Wavegrid project file/);
    expect(() => parseProjectFile({ ...sampleFile(), version: 2 })).toThrow(/version 2/);
    expect(() =>
      parseProjectFile({ ...sampleFile(), name: 'bad name', config: { layout: { kind: 'fixtures', fixtures: [] } }, looks: [{}] })
    ).toThrow(/name[\s\S]*config\.layout[\s\S]*looks\[0\]/);
  });
});
