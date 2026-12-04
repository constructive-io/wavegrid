import { createTabletState } from '@wavegrid/tablet-controller';

import { createDefaultBeams } from '../src/installation/BeamState';
import { tabletActionAtUv, tabletScreen } from '../src/scene/TabletScreen';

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

it('keeps all fixtures reachable by paging', () => {
  const beams = [...createDefaultBeams(), { ...createDefaultBeams()[0], id: 49 }];
  const state = createTabletState();
  expect(tabletActionAtUv(tabletScreen(state, beams, []), 0.8, 0.19)).toEqual({ type: 'page', page: 1 });
  expect(tabletActionAtUv(tabletScreen({ ...state, page: 1 }, beams, []), 0.07, 0.94))
    .toEqual({ type: 'paint', index: 49 });
});
