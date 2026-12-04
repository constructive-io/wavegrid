import * as THREE from 'three';

import { updateBenIPad } from '../src/scene/BenFigure';

it('draws beam colors past the first 49 fixtures', () => {
  const arc = jest.fn();
  const addColorStop = jest.fn();
  const canvas = { width: 210 } as HTMLCanvasElement;
  const texture = new THREE.CanvasTexture(canvas);
  const screen = new THREE.Mesh();
  screen.userData = {
    canvas,
    texture,
    ctx: {
      fillRect: jest.fn(), beginPath: jest.fn(), moveTo: jest.fn(), lineTo: jest.fn(), stroke: jest.fn(),
      createRadialGradient: () => ({ addColorStop }), arc, fill: jest.fn()
    }
  };
  const beams = Array.from({ length: 50 }, (_, i) => ({
    color: [1, 0, 0] as [number, number, number], enabled: i === 49, intensity: 1
  }));

  updateBenIPad(screen, beams);

  const cell = canvas.width / 8;
  expect(arc.mock.calls[49].slice(0, 2)).toEqual([cell * 1.5, cell * 6.5]);
  expect(addColorStop).toHaveBeenCalledWith(0, 'rgba(255, 0, 0, 0.3)');
});
