import { TabletTap } from '../src/scene/TabletTap';

const down = { pointerId: 1, clientX: 10, clientY: 10, isPrimary: true, button: 0 };

it('recognizes a tap on release but not a drag that returns to its origin', () => {
  const tap = new TabletTap();
  tap.down(down);
  expect(tap.up({ ...down, clientX: 12 })).toBe(true);
  tap.down(down);
  tap.move({ ...down, clientX: 20 });
  expect(tap.up(down)).toBe(false);
});

it('does not paint on release after cancellation or a second touch', () => {
  const tap = new TabletTap();
  tap.down(down);
  tap.cancel(down);
  expect(tap.up(down)).toBe(false);
  tap.down(down);
  tap.down({ ...down, pointerId: 2, isPrimary: false });
  expect(tap.up(down)).toBe(false);
});
