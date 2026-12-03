import { AircraftNotifications } from '../src';

it('escalates immediately, rate-limits reminders, and keeps acknowledged warnings visible', () => {
  const deliver = jest.fn();
  const warnings = new AircraftNotifications(5000, true, 'test', deliver);
  const advisory = { kind: 'AIRCRAFT_DETECTED', severity: 'advisory' } as const;
  const critical = { kind: 'POTENTIAL_HAZARD', severity: 'critical' } as const;
  const first = warnings.assess(advisory, 0)!;
  expect(warnings.assess(advisory, 4999)).toMatchObject({ id: first.id, notification: 1 });
  expect(warnings.assess(advisory, 5000)).toMatchObject({ id: first.id, notification: 2 });
  const escalated = warnings.assess(critical, 5001)!;
  expect(escalated).toMatchObject({ notification: 1, acknowledgementRequired: true });
  expect(warnings.acknowledge(first.id, 'operator')).toBe(false);
  expect(warnings.acknowledge(escalated.id, 'operator')).toBe(true);
  expect(warnings.assess(critical, 20000)).toMatchObject({ acknowledgedBy: 'operator', notification: 1 });
  expect(deliver).toHaveBeenCalledTimes(3);
  expect(warnings.assess(undefined, 20001)).toBeUndefined();
  expect(warnings.assess(critical, 20002)?.id).not.toBe(escalated.id);
});

it('announces once when acknowledgment is optional', () => {
  const deliver = jest.fn();
  const warnings = new AircraftNotifications(5000, false, 'test', deliver);
  const signal = { kind: 'UNKNOWN', severity: 'warning' } as const;
  expect(warnings.assess(signal, 0)).toMatchObject({ acknowledgementRequired: false, notification: 1 });
  expect(warnings.assess(signal, 10000)?.notification).toBe(1);
  expect(deliver).toHaveBeenCalledTimes(1);
});
