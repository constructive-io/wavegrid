import * as THREE from 'three';

import { DEFAULT_CONFIG } from '../src/installation/BeamState';
import { createBenFigure } from '../src/scene/BenFigure';
import { getTabletPreset } from '../src/ui/CameraPresets';

it('frames the front of the outward tablet face with increasing U to the right', () => {
  const ctx = {
    fillRect: jest.fn(), beginPath: jest.fn(), moveTo: jest.fn(), lineTo: jest.fn(), stroke: jest.fn(),
    createRadialGradient: () => ({ addColorStop: jest.fn() }), arc: jest.fn(), fill: jest.fn()
  };
  const canvas = { getContext: () => ctx };
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => canvas }
  });
  try {
    const { ipadScreen } = createBenFigure(DEFAULT_CONFIG);
    const preset = getTabletPreset(ipadScreen, 1, 45);
    const camera = new THREE.PerspectiveCamera(45, 1);
    camera.position.copy(preset.position);
    camera.lookAt(preset.target);
    camera.updateMatrixWorld();

    const left = ipadScreen.localToWorld(new THREE.Vector3(-0.05, 0, 0)).project(camera);
    const right = ipadScreen.localToWorld(new THREE.Vector3(0.05, 0, 0)).project(camera);
    expect(left.x).toBeLessThan(right.x);
    expect(preset.position.z).toBeLessThan(preset.target.z);
  } finally {
    Reflect.deleteProperty(globalThis, 'document');
  }
});
