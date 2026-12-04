import type { TabletAction, TabletState } from '@wavegrid/tablet-controller';
import type { CanvasTexture, Mesh } from 'three';

import type { BeamState } from '../installation/BeamState';

interface Rect { x: number; y: number; w: number; h: number }
interface Cell extends Rect { beam: BeamState }
interface Button extends Rect { label: string; action: TabletAction }

const COLUMNS = 7;
const PAGE_SIZE = COLUMNS ** 2;
const GRID: Rect = { x: 0.02, y: 0.02, w: 0.96, h: 0.60 };
const HUE: Rect = { x: 0.02, y: 0.64, w: 0.96, h: 0.10 };

export interface TabletScreen {
  state: TabletState;
  cells: Cell[];
  buttons: Button[];
}

export function tabletScreen(state: TabletState, beams: readonly BeamState[], refs: readonly string[]): TabletScreen {
  const cannons = beams.filter(beam => beam.kind !== 'projector');
  const pages = Math.max(1, Math.ceil(cannons.length / PAGE_SIZE));
  const page = Math.min(state.page, pages - 1);
  const cw = GRID.w / COLUMNS;
  const ch = GRID.h / COLUMNS;
  const cells = cannons.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((beam, i) => ({
    x: GRID.x + (i % COLUMNS) * cw,
    y: GRID.y + Math.floor(i / COLUMNS) * ch,
    w: cw, h: ch, beam
  }));
  const buttons: Button[] = [{
    x: 0.02, y: 0.76, w: 0.49, h: 0.10, label: state.enabled ? 'Paint: On' : 'Paint: Off', action: { type: 'toggle' }
  }];
  if (pages > 1) {
    buttons.push({
      x: 0.53, y: 0.76, w: 0.45, h: 0.10, label: `${page + 1}/${pages} ›`,
      action: { type: 'page', page: (page + 1) % pages }
    });
  }
  if (refs.length) {
    const current = Math.max(state.target === undefined ? -1 : refs.indexOf(state.target), 0);
    buttons.push({
      x: 0.02, y: 0.88, w: 0.65, h: 0.10, label: refs[current],
      action: { type: 'select-target', ref: refs[(current + 1) % refs.length] }
    }, {
      x: 0.69, y: 0.88, w: 0.29, h: 0.10, label: 'Apply',
      action: { type: 'paint-target', ref: refs[current] }
    });
  }
  return { state, cells, buttons };
}

function contains(rect: Rect, x: number, y: number): boolean {
  return x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
}

export function tabletActionAtUv(screen: TabletScreen, u: number, v: number): TabletAction | undefined {
  const y = 1 - v;
  if (contains(HUE, u, y)) return { type: 'hue', hue: 360 * (u - HUE.x) / HUE.w };
  const button = screen.buttons.find(rect => contains(rect, u, y));
  if (button) return button.action;
  const cell = screen.cells.find(rect => contains(rect, u, y));
  if (cell) return { type: 'paint', index: cell.beam.id };
}

export function drawTabletScreen(mesh: Mesh, { state, cells, buttons }: TabletScreen): void {
  const { canvas, ctx, texture } = mesh.userData as {
    canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; texture: CanvasTexture;
  };
  const size = canvas.width;
  function box(rect: Rect, color: string, padding = 0) {
    ctx.fillStyle = color;
    ctx.fillRect(rect.x * size + padding, rect.y * size + padding, rect.w * size - 2 * padding, rect.h * size - 2 * padding);
  }
  box({ x: 0, y: 0, w: 1, h: 1 }, '#060612');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 11px sans-serif';
  for (const cell of cells) {
    const { beam } = cell;
    const rgb = beam.color.map(c => Math.round(c * 255));
    box(cell, beam.enabled ? `rgb(${rgb.join(',')})` : '#21243b', 1);
    ctx.fillStyle = beam.enabled && Math.max(...rgb) > 170 ? '#060612' : '#fff';
    ctx.fillText(String(beam.id + 1), (cell.x + cell.w / 2) * size, (cell.y + cell.h / 2) * size);
  }
  const spectrum = ctx.createLinearGradient(HUE.x * size, 0, (HUE.x + HUE.w) * size, 0);
  for (let i = 0; i <= 6; i++) spectrum.addColorStop(i / 6, `hsl(${i * 60},100%,50%)`);
  ctx.fillStyle = spectrum;
  ctx.fillRect(HUE.x * size, HUE.y * size, HUE.w * size, HUE.h * size);
  const marker = (HUE.x + state.color.h / 360 * HUE.w) * size;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.strokeRect(marker - 3, HUE.y * size, 6, HUE.h * size);
  ctx.font = 'bold 13px sans-serif';
  for (const button of buttons) {
    box(button, '#273052');
    ctx.fillStyle = '#fff';
    ctx.fillText(button.label, (button.x + button.w / 2) * size, (button.y + button.h / 2) * size, button.w * size - 6);
  }
  texture.needsUpdate = true;
}
