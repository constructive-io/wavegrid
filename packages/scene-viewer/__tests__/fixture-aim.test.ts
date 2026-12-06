import { parseSceneFile } from '@wavegrid/scene';
import { CylinderGeometry, Mesh, Vector3 } from 'three';

import { FT } from '../src/installation/BeamState';
import { LaserArray } from '../src/installation/LaserArray';
import { previewParsedScene } from '../src/preview';

const scene = parseSceneFile({
  wavegrid: 'scene', version: 1, name: 'Aimed beam',
  layout: { kind: 'fixtures', fixtures: [
    { x: 0, y: 0, label: 'aimed', aim: { mode: 'terrain-clearance', target: { x: 13, z: -4 }, targetClearanceM: 6 } },
    { x: 1, y: 0, label: 'ordinary' },
    { x: 2, y: 0, label: 'unprojected', aim: { mode: 'terrain-clearance', target: { longitude: -122, latitude: 37 } } }
  ] },
  fixturePositions: [[3, 2, -4], [11, 2, 3], [20, 2, 2]]
});

it('points the beam and its core at the flat-ground target and keeps the emitter fixed when resized', () => {
  const preview = previewParsedScene(scene);
  expect(preview.notice).toContain('flat preview ground (Y=0)');
  expect(preview.notice).toContain('Some fixture targets could not be resolved');
  const array = new LaserArray(preview.config);
  const cylinders = array.group.children.filter((mesh): mesh is Mesh =>
    mesh instanceof Mesh && mesh.geometry instanceof CylinderGeometry);
  const direction = new Vector3(10, 4, 0).normalize();
  const origin = new Vector3(3, 2, -4);
  const check = (length: number) => {
    const aimed = cylinders.filter(mesh => mesh.userData.beamId === 0);
    expect(aimed).toHaveLength(2);
    for (const mesh of aimed) {
      const axis = new Vector3(0, 1, 0).applyQuaternion(mesh.quaternion);
      expect(axis.distanceTo(direction)).toBeCloseTo(0);
      expect(mesh.position.clone().addScaledVector(axis, -length / 2).distanceTo(origin)).toBeCloseTo(0);
    }
    for (const mesh of cylinders.filter(mesh => mesh.userData.beamId !== 0)) {
      expect(new Vector3(0, 1, 0).applyQuaternion(mesh.quaternion).toArray()).toEqual([0, 1, 0]);
    }
  };
  try {
    check(preview.config.beamHeightFt * FT);
    array.setBeamHeight(200);
    check(200 * FT);
  } finally {
    array.dispose();
  }
});

it('checks the corridor with the host sampler and projects geographic targets without inventing missing heights', () => {
  const height = jest.fn((x: number) => x === 13 ? 10 : null);
  const projectTarget = jest.fn(() => ({ x: 30, z: 4 }));
  const preview = previewParsedScene(scene, { height, projectTarget });
  const direction = new Vector3(10, 14, 0).normalize();
  expect(new Vector3(...preview.config.fixtures![0].direction!).distanceTo(direction)).toBeCloseTo(0);
  expect(preview.config.fixtures![2].direction).toBeUndefined();
  expect(height).toHaveBeenCalledWith(3, -4);
  expect(height).toHaveBeenCalledWith(30, 4);
  expect(preview.notice).toContain('corridors have missing elevation data');
  expect(projectTarget).toHaveBeenCalledWith({ longitude: -122, latitude: 37 });
});
