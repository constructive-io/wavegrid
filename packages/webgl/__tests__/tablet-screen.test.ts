import { createTabletState } from '@wavegrid/tablet-controller';

import { createDefaultBeams } from '../src/installation/BeamState';
import { tabletActionAtUv, tabletScreen } from '../src/scene/TabletScreen';
import { TabletTap } from '../src/scene/TabletTap';

it('maps Three.js UVs to row-major cannon cells, ignoring margins and projector fixtures', () => {
  const beams = createDefaultBeams().slice(0, 10);
  beams[1].kind = 'projector';
  const screen = tabletScreen(createTabletState(), beams, []);
  expect(tabletActionAtUv(screen, 0.07, 0.94)).toEqual({ type: 'paint', index: 0 });
  expect(tabletActionAtUv(screen, 0.20, 0.94)).toEqual({ type: 'paint', index: 2 });
  expect(tabletActionAtUv(screen, 0.07, 0.85)).toEqual({ type: 'paint', index: 8 });
  expect(tabletActionAtUv(screen, 0.01, 0.94)).toBeUndefined();
  expect(tabletActionAtUv(screen, 0.35, 0.85)).toBeUndefined();
});

it('hits paint controls and current catalog targets, including after a catalog change', () => {
  const state = { ...createTabletState(), target: 'Removed' };
  const screen = tabletScreen(state, [], ['Front wash', 'Rear wash']);
  expect(tabletActionAtUv(screen, 0.50, 0.31)?.type).toBe('hue');
  expect(tabletActionAtUv(screen, 0.2, 0.19)).toEqual({ type: 'toggle' });
  expect(tabletActionAtUv(screen, 0.2, 0.07)).toEqual({ type: 'select-target', ref: 'Rear wash' });
  expect(tabletActionAtUv(screen, 0.8, 0.07)).toEqual({ type: 'paint-target', ref: 'Front wash' });
});

it('paints the pressed cell when a small slip onto another cell is still a tap', () => {
  const screen = tabletScreen(createTabletState(), createDefaultBeams(), []);
  const tap = new TabletTap();
  const fire = jest.fn();
  // The same 4 px movement crosses between adjacent rows in a small tablet pane.
  const pressed = { pointerId: 1, clientX: 7, clientY: 8, button: 0, isPrimary: true };
  const released = { ...pressed, clientY: 12 };
  tap.down(pressed, ({ clientX, clientY }) => {
    const action = tabletActionAtUv(screen, clientX / 100, 1 - clientY / 100);
    return () => fire(action);
  });
  expect(fire).not.toHaveBeenCalled();
  expect(tabletActionAtUv(screen, 0.07, 0.88)).toEqual({ type: 'paint', index: 7 });
  tap.up(released);
  expect(fire).toHaveBeenCalledWith({ type: 'paint', index: 0 });
});

it('keeps all fixtures reachable by paging', () => {
  const beams = [...createDefaultBeams(), { ...createDefaultBeams()[0], id: 49 }];
  const state = createTabletState();
  expect(tabletActionAtUv(tabletScreen(state, beams, []), 0.8, 0.19)).toEqual({ type: 'page', page: 1 });
  expect(tabletActionAtUv(tabletScreen({ ...state, page: 1 }, beams, []), 0.07, 0.94))
    .toEqual({ type: 'paint', index: 49 });
});
