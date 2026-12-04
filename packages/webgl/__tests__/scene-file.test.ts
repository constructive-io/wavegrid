import { MathUtils, Mesh, MeshStandardMaterial, Vector3 } from 'three';

import example from '../../../examples/civic-center.scene.json';
import { StateController } from '../src/control/StateController';
import { resolvePreviewProject, wavegridSceneSource } from '../src/installation/ProjectLayout';
import { resolveSceneFile, sceneFileSource } from '../src/scene/SceneFile';
import { createSceneModels } from '../src/scene/SceneModels';
import { readScene } from '../src/scene/SceneSource';
import { getCameraPresets, getPresetPolarLimit, getSceneCameraPresets, resolveCameraPreset } from '../src/ui/CameraPresets';

const file = {
  wavegrid: 'scene', version: 1, name: 'Mixed fixtures',
  layout: { kind: 'fixtures', fixtures: [{ x: -1, y: 0 }, { x: 1, y: 0, kind: 'projector' }] },
  fixturePositions: [[2, 1, -5], [3, 2, 7]],
  nodes: [{
    name: 'Support', position: [2, 0, -5], children: [
      { mesh: { shape: { kind: 'box', size: [1, 2, 1] }, color: 0x123456 } }
    ]
  }],
  camera: [{ name: 'Front', position: [0, 4, 8], target: [0, 1, 0] }],
  environment: { groundColor: 0 }
};

describe('Wavegrid scene files', () => {
  it('resolves pane camera refs by their exact authored name', () => {
    const overhead = { name: 'From above', position: [0, 10, 0], target: [0, 0, 0] };
    const preview = resolveSceneFile({ ...file, camera: [...file.camera, overhead] });
    const presets = getSceneCameraPresets(preview.camera!);
    expect(resolveCameraPreset(presets, 'From above').position.toArray()).toEqual(overhead.position);
    expect(resolveCameraPreset(presets, 'unknown').ref).toBe('Front');
  });

  it('warns about duplicate labels but retains first-match and index camera refs', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const other = { ...file.camera[0], position: [5, 4, 3] };
      const preview = resolveSceneFile({ ...file, camera: [...file.camera, other] });
      const presets = getSceneCameraPresets(preview.camera!);
      expect(resolveCameraPreset(presets, 'Front').position.toArray()).toEqual(file.camera[0].position);
      expect(resolveCameraPreset(presets, 1).position.toArray()).toEqual(other.position);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('duplicate camera names'));
    } finally {
      warn.mockRestore();
    }
  });

  it('preserves logical fixture order while resolving world mounts, props and views', () => {
    const preview = resolveSceneFile(file);
    expect(preview.config.fixtures).toMatchObject([
      { x: 2, y: 1, z: -5, kind: 'cannon' },
      { x: 3, y: 2, z: 7, kind: 'projector' }
    ]);
    expect(preview.layout?.fixtures[1]).toMatchObject({ x: 1, y: 0, index: 1 });
    expect(createSceneModels(preview.nodes).group.getObjectByName('Support')?.children[0]).toBeInstanceOf(Mesh);
    expect(preview.camera).toEqual(file.camera);
    expect(preview.environment).toEqual(file.environment);
  });

  it('loads the bundled Five Frames scene with the same positions and logical layout as a project', () => {
    const preview = resolveSceneFile(example);
    const project = resolvePreviewProject({
      wavegrid: 'project', version: 1, name: example.name, config: { layout: example.layout }, siteLayout: example.siteLayout
    });
    expect(preview.layout?.count).toBe(30);
    expect(preview.frameCount).toBe(5);
    expect(preview.layout).toEqual(project.layout);
    expect(preview.config.fixtures).toEqual(project.config.fixtures);
    const { group, setDevicePower } = createSceneModels(preview.nodes);
    expect(group.children.filter(node => node.name.startsWith('Bubble machine'))).toHaveLength(10);
    const indicator = (group.getObjectByName('Bubble machine f1-a')?.children[3] as Mesh).material as MeshStandardMaterial;
    setDevicePower(new Set(['f1-a']));
    expect(indicator.emissive.getHex()).not.toBe(0);
    const controller = new StateController(preview.config, preview.layout);
    controller.handleMessage({ type: 'layout', layout: project.layout });
    expect(controller.liveLayoutStatus).toBe('matched');
  });

  it('selects the longest extension and retains the project source', async () => {
    const sources = [wavegridSceneSource, sceneFileSource];
    expect((await readScene(sources, 'SHOW.SCENE.JSON', JSON.stringify(file))).name).toBe('Mixed fixtures');
    const project = JSON.stringify({ wavegrid: 'project', version: 1, name: 'Project', config: {} });
    for (const name of ['show.wavegrid', 'show.json']) {
      expect((await readScene(sources, name, project)).name).toBe('Project');
    }
    expect(() => readScene(sources, 'show.vim3d', '')).toThrow('Unsupported scene file format');
  });

  it('uses the logical layout to place fixtures when a scene only supplies a preset', () => {
    const preview = resolveSceneFile({ wavegrid: 'scene', version: 1, name: 'Ring', layout: { preset: 'ring-6' } });
    expect(preview.config.fixtures).toHaveLength(6);
    expect(preview.layout?.id).toBe('ring-6');
    expect(preview.camera).toBeUndefined();
  });

  it('widens the orbit limit only as far as needed for an authored camera view', () => {
    const steep = { name: 'Looking up', position: [0, 1, 0], target: [0, 100, 1] };
    const { camera } = resolveSceneFile({ ...file, camera: [steep, ...file.camera] });
    const limits = camera?.map(({ name, position, target }) => MathUtils.radToDeg(getPresetPolarLimit({
      name, position: new Vector3(...position), target: new Vector3(...target)
    })));
    expect(limits?.[0]).toBeCloseTo(179.42127);
    expect(limits?.[1]).toBeCloseTo(171);
    expect(getPresetPolarLimit(getCameraPresets(60)[0])).toBe(Math.PI);
  });

  it.each<[object, string]>([
    [{ version: 2 }, 'version 1'],
    [{ layout: { preset: 'constructor' } }, 'known preset'],
    [{ fixturePositions: [[0, 0, 0]] }, 'one entry per fixture'],
    [{ fixturePositions: [[0, 0, 0], [1, 0, Infinity]] }, 'fixturePositions[1][2] must be a finite number'],
    [{ siteLayout: {} }, 'not both'],
    [{ camera: [{ name: 'Invalid', position: [1, 2, 3], target: [1, 2, 3] }] }, 'target must differ from position'],
    [{ environment: { groundColor: 0x1000000 } }, '24-bit RGB'],
    [{ nodes: [{ mesh: { color: 0, shape: { kind: 'ring', innerRadius: 2, outerRadius: 1 } } }] }, 'outerRadius must be greater']
  ])('rejects invalid scene fields (%j)', (change, error) => {
    expect(() => resolveSceneFile({ ...file, ...change })).toThrow(error);
  });
});
