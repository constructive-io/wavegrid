import { applyTabletAction, createTabletState } from '../src';

it('picks a hue and paints using the regular cannon message without changing local state', () => {
  const initial = createTabletState();
  const { state, message } = applyTabletAction(initial, { type: 'hue', hue: 120 });
  expect(message).toBeUndefined();
  expect(initial.color.h).toBe(220);
  expect(applyTabletAction(state, { type: 'paint', index: 7 })).toEqual({
    state, message: { type: 'cannon', index: 7, h: 120, s: 90, b: 100 }
  });
});

it('paints named targets using the same color and makes off strokes zero brightness', () => {
  const { state } = applyTabletAction(createTabletState(), { type: 'select-target', ref: 'Front wash' });
  const off = applyTabletAction(state, { type: 'toggle' });
  expect(off.message).toBeUndefined();
  expect(applyTabletAction(off.state, { type: 'paint-target', ref: 'Front wash' }).message)
    .toEqual({ type: 'target', ref: 'Front wash', h: 220, s: 90, b: 0 });
  expect(applyTabletAction(off.state, { type: 'paint', index: 0 }).message)
    .toEqual({ type: 'cannon', index: 0, h: 220, s: 90, b: 0 });
});
