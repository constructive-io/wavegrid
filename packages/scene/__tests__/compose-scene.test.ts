import { composeScene, parseSceneContent, parseSceneFile } from '../src';

const owner = {
  id: 'installation',
  scene: parseSceneFile({
    wavegrid: 'scene',
    version: 1,
    name: 'Installation',
    layout: { preset: 'ring-6' },
    fixturePositions: Array.from({ length: 6 }, (_, i) => [i, 1, 0]),
    camera: [{ name: 'Overview', position: [2, 3, 5], target: [0, 0, 0] }],
    environment: { groundColor: 0x123456 },
    nodes: [{ name: 'stand' }]
  })
};

const prop = parseSceneFile({
  wavegrid: 'scene',
  version: 1,
  name: 'Prop',
  layout: { preset: 'grid-7x7' },
  camera: [{ name: 'Alternate', position: [1, 1, 1], target: [0, 0, 0] }],
  environment: { groundColor: 0x000000 },
  nodes: [{ name: 'stand', children: [{ name: 'top', position: [0, 1, 0] }] }]
});

describe('composeScene', () => {
  it('groups sources under distinct names and applies transforms without changing child-local coordinates', () => {
    const result = composeScene(owner, [
      { id: 'prop-a', scene: prop, transform: { position: [4, 0, 2], rotation: [0, 1, 0], scale: [2, 2, 2] } },
      { id: 'prop-b', scene: prop }
    ]);

    expect(result.nodes).toEqual([
      { name: 'installation', children: [{ name: 'installation:stand' }] },
      {
        name: 'prop-a', position: [4, 0, 2], rotation: [0, 1, 0], scale: [2, 2, 2],
        children: [{ name: 'prop-a:stand', children: [{ name: 'prop-a:top', position: [0, 1, 0] }] }]
      },
      {
        name: 'prop-b', children: [{ name: 'prop-b:stand', children: [{ name: 'prop-b:top', position: [0, 1, 0] }] }]
      }
    ]);
    expect(prop.nodes[0].name).toBe('stand');
    expect(prop.nodes[0].children?.[0].name).toBe('top');
  });

  it('keeps the installation owner settings and does not promote an overlay to owner', () => {
    const result = composeScene(owner, [{ id: 'prop', scene: prop }]);
    expect(result.name).toBe('Installation');
    expect(result.layout.count).toBe(6);
    expect(result.fixturePositions?.[5]).toEqual([5, 1, 0]);
    expect(result.camera?.map(view => view.name)).toEqual(['Overview']);
    expect(result.environment.groundColor).toBe(0x123456);

    const contentOwner = { id: 'empty', scene: parseSceneContent({ name: 'Empty' }) };
    const preview = composeScene(contentOwner, [{ id: 'prop', scene: prop }]);
    expect(preview).not.toHaveProperty('layout');
    expect(preview.camera).toBeUndefined();
    expect(preview.environment.groundColor).toBeUndefined();
  });

  it('keeps only owner power bindings and does not convert an unnamed mesh into a named one', () => {
    const mesh = {
      color: 0x123456, powerId: 'existing-switch', shape: { kind: 'box', size: [1, 1, 1] }
    };
    const scene = parseSceneContent({ name: 'Powered', nodes: [{ mesh }] });
    const result = composeScene({ id: 'owner', scene }, [{ id: 'overlay', scene }]);
    const [main, overlay] = result.nodes.map(group => group.children![0]);

    expect(main.mesh).toMatchObject(mesh);
    expect(overlay.mesh).toMatchObject({ color: mesh.color, shape: mesh.shape });
    expect(overlay.mesh).not.toHaveProperty('powerId');
    expect(overlay.name).toBeUndefined();
    expect(scene.nodes[0].mesh?.powerId).toBe('existing-switch');
  });

  it('rejects duplicate layer ids, ambiguous separators and non-finite transforms', () => {
    expect(() => composeScene(owner, [{ id: owner.id, scene: prop }])).toThrow('Duplicate scene layer id');
    expect(() => composeScene(owner, [{ id: 'prop:a', scene: prop }])).toThrow('Invalid scene layer id');
    expect(() => composeScene(owner, [{ id: 'prop', scene: prop, transform: { position: [0, NaN, 0] } }]))
      .toThrow('position must have three finite coordinates');
  });
});
