import * as THREE from 'three';

import example from '../../../examples/two-frames.scene.json';
import { createDefaultBeams } from '@wavegrid/scene-viewer/preview';
import { updateBenIPad } from '../../scene-viewer/src/scene/BenFigure';
import { resolveSceneFile } from '../src/scene/SceneFile';

function display() {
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
  return { arc, addColorStop, canvas, screen };
}

it('clears the tablet without drawing fixture dots when the preview has no fixtures', () => {
  const { arc, canvas, screen } = display();
  updateBenIPad(screen, []);
  expect(screen.userData.ctx.fillRect).toHaveBeenCalledWith(0, 0, canvas.width, canvas.width);
  expect(arc).not.toHaveBeenCalled();
});

it('draws beam colors past the first 49 fixtures', () => {
  const { arc, addColorStop, canvas, screen } = display();
  const beams = Array.from({ length: 50 }, (_, i) => ({
    row: 0, col: i, color: [1, 0, 0] as [number, number, number], enabled: i === 49, intensity: 1
  }));
  updateBenIPad(screen, beams);

  const cell = canvas.width / 8;
  expect(arc.mock.calls[49].slice(0, 2)).toEqual([cell * 1.5, cell * 6.5]);
  expect(addColorStop).toHaveBeenCalledWith(0, 'rgba(255, 0, 0, 0.3)');
});

it('wraps after the frame columns and respects fixture coordinates', () => {
  const { arc, canvas, screen } = display();
  const project = resolveSceneFile(example);
  const beams = createDefaultBeams(project.config).map(beam => ({ ...beam, enabled: false }));
  const { cols, rows } = project.layout!;
  const firstOnSecondRow = beams[2];
  expect(firstOnSecondRow).toMatchObject({ label: 'F1-2', row: 1, col: 0 });
  updateBenIPad(screen, [firstOnSecondRow, ...beams.slice(0, 2), ...beams.slice(3)], { columns: cols, rows });
  expect(arc.mock.calls[0].slice(0, 2)).toEqual([canvas.width / 4, 3 * canvas.width / 4]);
});

it('keeps dots distinct when a scene assigns two fixtures to one grid cell', () => {
  const { arc, screen } = display();
  const project = resolveSceneFile({
    wavegrid: 'scene', version: 1, name: 'Shared cell',
    layout: { kind: 'fixtures', fixtures: [{ x: 0, y: 0, row: 0, col: 0 }, { x: 1, y: 0, row: 0, col: 0 }] }
  });
  const beams = createDefaultBeams(project.config).map(beam => ({ ...beam, enabled: false }));
  const { cols, rows } = project.layout!;
  expect([cols, rows]).toEqual([1, 1]);
  updateBenIPad(screen, beams, { columns: cols, rows });
  expect(arc.mock.calls.map(call => call.slice(0, 2))).toEqual([[52.5, 52.5], [157.5, 52.5]]);
});

it('subdivides only the shared cell and leaves unique fixtures at their authored centers', () => {
  const { arc, screen } = display();
  const project = resolveSceneFile({
    wavegrid: 'scene', version: 1, name: 'Partly shared grid',
    layout: {
      kind: 'fixtures',
      fixtures: [
        { x: 1, y: 1, row: 1, col: 1 },
        { x: 0, y: 0, row: 0, col: 0 },
        { x: 1, y: 0, row: 0, col: 1 },
        { x: 0, y: 1, row: 0, col: 0 }
      ]
    }
  });
  const beams = createDefaultBeams(project.config).map(beam => ({ ...beam, enabled: false }));
  const { cols, rows } = project.layout!;
  updateBenIPad(screen, beams, { columns: cols, rows });
  expect(arc.mock.calls.map(call => call.slice(0, 2))).toEqual([
    [157.5, 157.5], [26.25, 26.25], [157.5, 52.5], [78.75, 26.25]
  ]);
});
