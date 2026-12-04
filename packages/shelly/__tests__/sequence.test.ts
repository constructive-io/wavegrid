import type { ShellyPlugConfig } from '@wavegrid/layout';

import { ShellyPlugManager, type ShellyOperation } from '../src';
import { parseShellySequence, ShellySequenceController } from '../src/sequence';

const plug = (id: string, group: string, order: number): ShellyPlugConfig => ({
  id, label: id, group, order, enabled: true, host: 'localhost', channel: 0
});

function fixture() {
  const plugs = [plug('b', 'two', 2), plug('a', 'one', 1), plug('c', 'one', 1)];
  const execute = jest.fn(async (_id: string, op: ShellyOperation) => ({ on: op.on ?? false, generation: 2 as const }));
  const manager = new ShellyPlugManager(plugs, { execute });
  const sequence = new ShellySequenceController(plugs, manager, () => {});
  return { execute, manager, sequence };
}

test.each([['forward', ['a', 'c', 'b']], ['reverse', ['b', 'a', 'c']]])(
  'runs a %s wave by group order with device timers and server off commands', async (direction, expected) => {
    const { execute, sequence } = fixture();
    await sequence.start(parseShellySequence({ action: 'wave', direction, pulseSeconds: 0.25, stepSeconds: 0.25 }));
    const calls = execute.mock.calls;
    expect(calls.filter(([, op]) => op.on).map(([id, op]) => [id, op.toggleAfter])).toEqual(expected.map(id => [id, 0.25]));
    expect(calls.filter(([, op]) => op.on === false).map(([id]) => id).sort()).toEqual(['a', 'b', 'c']);
    expect(sequence.running).toBeNull();
  }
);

it('cancels queued pulses and forces off all plugs, even during a wave', async () => {
  const { execute, sequence } = fixture();
  const wave = sequence.start(parseShellySequence({ action: 'wave', pulseSeconds: 3, stepSeconds: 1 }));
  await Promise.resolve();
  await sequence.stopAll();
  await wave;
  const calls = execute.mock.calls;
  expect(calls.filter(([, op]) => op.on).map(([id]) => id)).toEqual(['a', 'c']);
  expect(calls.filter(([, op]) => op.on === false).map(([id]) => id).sort()).toEqual(['a', 'b', 'c']);
});

it('targets a known group or exact set of IDs and rejects invalid timing', async () => {
  const { execute, sequence } = fixture();
  expect(parseShellySequence({ action: 'burst', pulseSeconds: 0 })).toBeUndefined();
  expect(parseShellySequence({ action: 'wave', stepSeconds: 100 })).toBeUndefined();
  await sequence.start(parseShellySequence({ action: 'burst', ids: ['a', 'missing'] }));
  expect(execute).not.toHaveBeenCalled();
  await sequence.start(parseShellySequence({ action: 'burst', group: 'two', pulseSeconds: 0.25 }));
  expect(execute.mock.calls).toEqual([['b', { on: true, toggleAfter: 0.25 }], ['b', { on: false, toggleAfter: undefined }]]);
});
