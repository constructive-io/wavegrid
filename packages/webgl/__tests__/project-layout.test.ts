import { DEFAULT_PROJECT, getBeamFixtures } from '@wavegrid/scene-viewer/preview';
import { Box3, Mesh, MeshStandardMaterial, PerspectiveCamera, Vector3 } from 'three';
import { liveSocketUrl } from '../src/control/MessageReceiver';
import { StateController } from '../src/control/StateController';
import { LaserArray } from '../../scene-viewer/src/installation/LaserArray';
import { createSceneModels } from '../../scene-viewer/src/scene/SceneModels';
import { getSiteCameraPresets } from '../../scene-viewer/src/ui/CameraPresets';
import { resolvePreviewProject } from '../src/installation/ProjectLayout';

const point = (eastM: number, northM: number) => ({ eastM, northM });
const footprint = (eastM: number, northM: number, width: number, depth: number) => ({
  center: point(eastM, northM), width: { m: width }, depth: { m: depth }, depthBearingDegTrue: 0
});

const document = {
  wavegrid: 'project',
  version: 1,
  name: 'site-preview',
  config: {
    layout: {
      kind: 'fixtures',
      fixtures: Array.from({ length: 30 }, (_, i) => {
        const col = i % 5;
        const row = Math.floor(i / 5);
        return { label: `F${col + 1}-${row + 1}`, x: col, y: row, col, row };
      })
    }
  },
  siteLayout: {
    reference: { frameRowBearingDegTrue: 90 },
    frames: [5, 1, 2, 3, 4].map(id => ({ id: `F${id}`, ...footprint((id - 3) * 9, 0, 1.8, 3.6) })),
    generator: { center: point(18, 20), fence: footprint(17, 19, 4, 9) },
    cableRamp: {
      trunkFromFence: { points: [point(17, 15), point(18, 1), point(-18, 1)] },
      drops: [{ points: [point(-18, 1), point(-18, 0)] }]
    },
    tent: footprint(-28, 0, 6, 9),
    barricade: footprint(-2, 0, 60, 12),
    holidayTree: { center: point(-48, 0) },
    photoZone: { labelPosition: point(-38, 0) }
  }
};

describe('3D project preview', () => {
  it.each([1.8, 0.75])('fits the entire site in every preset at viewport aspect %s', aspect => {
    const { nodes } = resolvePreviewProject(document);
    const bounds = new Box3().setFromObject(createSceneModels(nodes).group);
    const camera = new PerspectiveCamera(55, aspect, 0.1, 2000);
    for (const preset of getSiteCameraPresets(bounds, aspect, camera.fov)) {
      if (preset.name === 'Plaza level') {
        expect(preset.position.y).toBeCloseTo(1.7);
        expect(preset.target.y).toBeCloseTo(1.7);
      }
      camera.position.copy(preset.position);
      camera.lookAt(preset.target);
      camera.updateMatrixWorld();
      for (const x of [bounds.min.x, bounds.max.x]) {
        for (const y of [bounds.min.y, bounds.max.y]) {
          for (const z of [bounds.min.z, bounds.max.z]) {
            const point = new Vector3(x, y, z).project(camera);
            expect(Math.abs(point.x)).toBeLessThan(0.91);
            expect(Math.abs(point.y)).toBeLessThan(0.91);
            expect(Math.abs(point.z)).toBeLessThan(1);
          }
        }
      }
    }
  });

  it('mounts 30 fixtures on measured frames in logical order, independent of frame array order', () => {
    const { config, nodes } = resolvePreviewProject(document);
    const fixtures = getBeamFixtures(config);
    expect(fixtures).toHaveLength(30);
    expect(fixtures[0]).toMatchObject({ label: 'F1-1', row: 0, col: 0, y: 0.75 });
    expect(fixtures[0].x).toBeCloseTo(1.5);
    expect(fixtures[0].z).toBeCloseTo(-18);
    expect(fixtures[4].z).toBeCloseTo(18);
    expect(fixtures[5].label).toBe('F1-2');
    expect(fixtures[29].x).toBeCloseTo(-1.5);
    expect(fixtures[29].z).toBeCloseTo(18);
    const { group: models } = createSceneModels(nodes);
    expect(models.children.map(child => child.name)).toEqual([
      'F5', 'F1', 'F2', 'F3', 'F4', 'Generator fence', 'Generator', 'Cable ramp trunk',
      'Cable ramp drop 1', 'Optional tent', 'Install-only barricade', 'Holiday tree', 'Photo zone label position'
    ]);
    expect(models.getObjectByName('Generator')!.position.toArray()).toEqual([20, 0, 18]);
  });

  it('uses the resolved layout without site data and preserves the 7×7 fallback', () => {
    const { config } = resolvePreviewProject({ ...document, config: { layout: { kind: 'ring', count: 6 } }, siteLayout: undefined });
    const ring = getBeamFixtures(config);
    expect(ring).toHaveLength(6);
    expect(new Set(ring.map(({ x, z }) => `${x},${z}`)).size).toBe(6);
    expect(getBeamFixtures(DEFAULT_PROJECT.config)).toHaveLength(49);
  });

  it('renders interleaved projectors as color markers without cannon beams', () => {
    const { config } = resolvePreviewProject({
      ...document, siteLayout: undefined, config: { layout: { kind: 'interleaved', cols: 2, rows: 2 } }
    });
    const controller = new StateController(config);
    const array = new LaserArray(config);
    const meshesFor = (id: number) => array.group.children.filter(mesh => mesh.userData.beamId === id) as Mesh[];
    expect(controller.state.beams[2].kind).toBe('projector');
    expect(meshesFor(0).map(mesh => mesh.geometry.type)).toContain('CylinderGeometry');
    expect(meshesFor(2).map(mesh => mesh.geometry.type)).toEqual(['BoxGeometry', 'BoxGeometry']);
    controller.setBeam(2, { color: [0, 1, 0] });
    array.update(controller.state.beams, 1);
    expect((meshesFor(2)[0].material as import('three').MeshBasicMaterial).color.toArray()).toEqual([0, 1, 0]);
    array.dispose();
  });

  it('applies live state by fixture index and keeps beam dimensions and mount origins', () => {
    const { config } = resolvePreviewProject(document);
    const controller = new StateController(DEFAULT_PROJECT.config);
    controller.setConfig(config);
    const grid = Array.from({ length: 30 }, (_, i) => ({ h: i === 4 ? 120 : 0, s: 100, b: 100 }));
    controller.handleMessage({ type: 'state', grid: grid.slice(1) });
    expect(controller.state.beams[4].color).toEqual([1, 1, 1]);
    controller.handleMessage({ type: 'state', grid });
    expect(controller.state.beams[4]).toMatchObject({ label: 'F5-1', color: [0, 1, 0] });
    const lasers = new LaserArray(config);
    lasers.setBeamHeight(750);
    lasers.setBeamWidth(2);
    lasers.update(controller.state.beams, 1);
    const mesh = lasers.group.children.find(child => child.userData.beamId === 4)!;
    expect(mesh.position.z).toBeCloseTo(18);
    expect(mesh.position.y).toBeCloseTo(0.75 + 750 * 0.3048 / 2);
    expect(mesh.scale.toArray()).toEqual([2, 0.5, 2]);
    lasers.dispose();
  });

  it('rejects malformed site dimensions rather than replacing the loaded preview', () => {
    const siteLayout = { ...document.siteLayout, tent: footprint(-28, 0, -6, 9) };
    expect(() => resolvePreviewProject({ ...document, siteLayout })).toThrow('siteLayout.tent.width.m must be positive');
  });

  it('requires a matching layout handshake before displaying live colors', () => {
    const { config, layout } = resolvePreviewProject(document);
    const controller = new StateController(config, layout);
    const grid = Array.from({ length: 30 }, () => ({ h: 120, s: 100, b: 100 }));
    controller.handleMessage({ type: 'state', grid });
    expect(controller.state.beams[0].color).toEqual([1, 1, 1]);
    expect(controller.liveLayoutStatus).toBe('waiting');
    const fixtures = layout!.fixtures.map((f, i) => i ? f : { ...f, label: 'different fixture' });
    controller.handleMessage({ type: 'layout', layout: { ...layout, fixtures } });
    controller.handleMessage({ type: 'state', grid });
    expect(controller.state.beams[0].color).toEqual([1, 1, 1]);
    expect(controller.liveLayoutStatus).toBe('mismatch');
    controller.handleMessage({ type: 'layout', layout });
    controller.handleMessage({ type: 'state', grid });
    expect(controller.state.beams[0].color).toEqual([0, 1, 0]);
    expect(controller.liveLayoutStatus).toBe('matched');
    controller.clearLiveConnection();
    expect(controller.liveLayoutStatus).toBe('waiting');
  });

  it('places bubble machines relative to their frame and lights only active, online plug IDs', () => {
    const bubbleMachines = [
      { id: 'f1-a', frameId: 'F1', rightM: -1.5, depthM: 0.5, plugId: 'left-plug' },
      { id: 'f1-b', frameId: 'F1', rightM: 1.5, depthM: 0 }
    ];
    const { config, nodes } = resolvePreviewProject({ ...document, siteLayout: { ...document.siteLayout, bubbleMachines } });
    const models = createSceneModels(nodes);
    const left = models.group.getObjectByName('Bubble machine f1-a')!;
    const right = models.group.getObjectByName('Bubble machine f1-b')!;
    expect(left.position.x).toBeCloseTo(0.5);
    expect(left.position.z).toBeCloseTo(-16.5);
    expect(right.position.z).toBeCloseTo(-19.5);
    const leftIndicator = (left.children[3] as Mesh).material as MeshStandardMaterial;
    const rightIndicator = (right.children[3] as Mesh).material as MeshStandardMaterial;
    const controller = new StateController(config);
    controller.onChange(() => models.setDevicePower(controller.activeDevices));
    expect(leftIndicator.emissive.getHex()).toBe(0);
    controller.handleMessage({ type: 'shelly_status', plugs: [
      { id: 'left-plug', online: true, on: true },
      { id: 'f1-b', online: false, on: true }
    ] });
    expect(leftIndicator.emissive.getHex()).not.toBe(0);
    expect(rightIndicator.emissive.getHex()).toBe(0);
    controller.handleMessage({ type: 'shelly_status', plugs: [{ id: 'f1-b', online: true, on: true }] });
    expect(leftIndicator.emissive.getHex()).toBe(0);
    expect(rightIndicator.emissive.getHex()).not.toBe(0);
    controller.handleMessage({ type: 'jetstream_status', plugs: [{ id: 'left-plug', online: true, on: true }] });
    expect(leftIndicator.emissive.getHex()).not.toBe(0);
    expect(rightIndicator.emissive.getHex()).not.toBe(0);
    controller.clearLiveConnection();
    expect(leftIndicator.emissive.getHex()).toBe(0);
    expect(rightIndicator.emissive.getHex()).toBe(0);
  });

  it('accepts ring coordinate rounding but rejects a materially different ring layout', () => {
    const { config, layout } = resolvePreviewProject({
      ...document, siteLayout: undefined, config: { layout: { kind: 'ring', count: 6 } }
    });
    const controller = new StateController(config, layout);
    const grid = Array.from({ length: 6 }, () => ({ h: 120, s: 100, b: 100 }));
    const rounded = layout!.fixtures.map(f => ({
      ...f, x: Number(f.x.toFixed(15)), y: Number(f.y.toFixed(15))
    }));
    expect(rounded).not.toEqual(layout!.fixtures);
    controller.handleMessage({ type: 'layout', layout: { ...layout, fixtures: rounded } });
    controller.handleMessage({ type: 'state', grid });
    expect(controller.liveLayoutStatus).toBe('matched');
    expect(controller.state.beams[0].color).toEqual([0, 1, 0]);
    const moved = rounded.map((f, i) => i ? f : { ...f, x: f.x + 0.01 });
    controller.handleMessage({ type: 'layout', layout: { ...layout, fixtures: moved } });
    controller.handleMessage({ type: 'state', grid });
    expect(controller.liveLayoutStatus).toBe('mismatch');
    expect(controller.state.beams[0].color).toEqual([1, 1, 1]);
  });

  it('rejects bubble machines assigned to a frame that does not exist', () => {
    const bubbleMachines = [{ id: 'unknown', frameId: 'F6', rightM: 1.5, depthM: 0 }];
    expect(() => resolvePreviewProject({ ...document, siteLayout: { ...document.siteLayout, bubbleMachines } }))
      .toThrow('siteLayout.bubbleMachines[0].frameId must name a site frame');
  });

  it('connects live state over the viewer origin with an encoded session token', () => {
    expect(liveSocketUrl('http://localhost:3004', 'demo')).toBe('ws://localhost:3004/wavegrid-state?token=demo');
    expect(liveSocketUrl('https://preview.example', 'a&b')).toBe('wss://preview.example/wavegrid-state?token=a%26b');
  });
});
