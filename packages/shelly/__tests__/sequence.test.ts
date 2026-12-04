import type { ShellyPlugConfig } from '@wavegrid/layout';
import { setTimeout as delay } from 'node:timers/promises';

import { ShellyPlugManager, type ShellyOperation } from '../src';
import { parseShellySequence, ShellySequenceController } from '../src/sequence';

const plug = (id: string, group: string, order: number): ShellyPlugConfig => ({
  id, label: id, group, order, enabled: true, host: 'localhost', channel: 0
});

function fixture(extraPlugs: ShellyPlugConfig[] = []) {
  const plugs = [plug('b', 'two', 2), plug('a', 'one', 1), plug('c', 'one', 1), ...extraPlugs];
  const execute = jest.fn(async (_id: string, op: ShellyOperation, onIssued?: () => void) => {
    onIssued?.();
    return { on: op.on ?? false, generation: 2 as const };
  });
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

it('does not let a later wave group overtake a group waiting for a poll', async () => {
  const { execute, manager, sequence } = fixture();
  let finishPoll!: () => void;
  execute.mockImplementationOnce(() => new Promise(resolve => {
    finishPoll = () => resolve({ on: false, generation: 2 });
  }));
  const poll = manager.run('a', { action: 'refresh' });
  const wave = sequence.start(parseShellySequence({ action: 'wave', pulseSeconds: 0.25, stepSeconds: 0.25 }));
  try {
    await delay(350);
    expect(execute.mock.calls.filter(([, op]) => op.on).map(([id]) => id)).toEqual(['c']);
  } finally {
    finishPoll();
    await Promise.all([poll, wave]);
  }
  expect(execute.mock.calls.filter(([, op]) => op.on).map(([id]) => id)).toEqual(['c', 'a', 'b']);
});

it('issues later groups at the step deadline without waiting for an earlier device reply', async () => {
  const { execute, sequence } = fixture();
  let reply!: () => void;
  const slow = new Promise<{ on: boolean; generation: 2 }>(resolve => {
    reply = () => resolve({ on: true, generation: 2 });
  });
  execute.mockImplementation(async (id, op, onIssued) => {
    onIssued?.();
    return id === 'a' && op.on ? slow : { on: op.on ?? false, generation: 2 };
  });
  const wave = sequence.start(parseShellySequence({ action: 'wave', pulseSeconds: 0.25, stepSeconds: 0.25 }));
  const issuedOn = () => execute.mock.calls.filter(([, op]) => op.on).map(([id]) => id);
  try {
    await delay(100);
    expect(issuedOn()).toEqual(['a', 'c']);
    await delay(250);
    expect(issuedOn()).toEqual(['a', 'c', 'b']);
  } finally {
    reply();
    await wave;
  }
});

it('preserves the step delay between subsequent groups after an earlier dispatch stalls', async () => {
  const { execute, manager, sequence } = fixture([plug('d', 'three', 3)]);
  let finishPoll!: () => void;
  execute.mockImplementationOnce(() => new Promise(resolve => {
    finishPoll = () => resolve({ on: false, generation: 2 });
  }));
  const started = new Map<string, number>();
  execute.mockImplementation(async (id, op, onIssued) => {
    if (op.on) started.set(id, performance.now());
    onIssued?.();
    return { on: op.on ?? false, generation: 2 };
  });
  const poll = manager.run('a', { action: 'refresh' });
  const wave = sequence.start(parseShellySequence({ action: 'wave', pulseSeconds: 0.25, stepSeconds: 0.25 }));
  await delay(600);
  finishPoll();
  await Promise.all([poll, wave]);
  expect([...started.keys()]).toEqual(['c', 'a', 'b', 'd']);
  expect(started.get('d') - started.get('b')).toBeGreaterThanOrEqual(245);
});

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
