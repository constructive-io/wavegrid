import { bindingLayoutKey, readTargetCatalog, resolveBindings, resolveTarget, targetCatalog, targetMessage } from '../src';

const layout = {
  id: 'venue', topology: 'grid',
  fixtures: [
    { index: 0, kind: 'cannon', label: 'A1', x: 0, y: 0 },
    { index: 1, kind: 'cannon', label: 'A2', x: 1, y: 0 },
    { index: 2, kind: 'projector', label: 'A3', x: 2, y: 0 }
  ]
};
const revision = bindingLayoutKey(layout);
const targets = [{ ref: 'tower', fixtures: [0, 1] }, { ref: 'A1', fixtures: 0 }];
const red = { h: 0, s: 100, b: 100 };

test('resolves names and requires the entire group to be in scope', () => {
  const bindings = resolveBindings({ layout: revision, targets }, layout);
  const allowed = new Set([0]);
  expect(resolveTarget(targetMessage('tower', red), bindings)).toEqual({ indices: [0, 1], color: red });
  expect(resolveTarget(targetMessage('tower', red), bindings, allowed)).toBeUndefined();
  expect(resolveTarget(targetMessage('A1', red), bindings, allowed)).toEqual({ indices: [0], color: red });
  expect(resolveTarget(targetMessage('A1', { ...red, b: 101 }), bindings)).toBeUndefined();
  expect(resolveTarget(targetMessage('constructor', red), bindings)).toBeUndefined();
  expect(readTargetCatalog(targetCatalog(bindings, allowed))).toEqual(['A1']);
});

test('rejects stale layouts and malformed bindings', () => {
  expect(() => resolveBindings({ layout: 'old', targets }, layout)).toThrow('layout revision');
  expect(() => resolveBindings({ layout: revision, targets: [targets[0], targets[0]] }, layout)).toThrow('Duplicate binding');
  for (const fixtures of [2, -1, '0', [0, 0], []]) {
    expect(() => resolveBindings({ layout: revision, targets: [{ ref: 'bad', fixtures }] }, layout)).toThrow();
  }
  expect(() => resolveBindings({ layout: revision, targets: [{ ref: '', fixtures: 0 }] }, layout)).toThrow('non-empty name');
});
