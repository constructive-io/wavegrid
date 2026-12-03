import { replayAircraft } from '../src';

const position = (atMs: number, lon: number) => ({
  atMs, source: 'adsb-fi', snapshot: {
    generatedAtMs: atMs, tracks: [{ id: 'test-flight', lat: 0, lon, positionAtMs: atMs }]
  }
});
const recording = { version: 1, steps: [
  position(1000, 0.04),
  position(2000, 0.01),
  { atMs: 2001, action: 'false-positive', actor: 'operator', note: 'Training flight' },
  { atMs: 2002, action: 'acknowledge', actor: 'operator' },
  { atMs: 2003, action: 'resume', actor: 'operator' },
  { atMs: 3000, source: 'adsb-fi', snapshot: { generatedAtMs: 3000, tracks: [] } },
  position(4000, 0.1),
  position(5000, 0.2),
  { atMs: 5001, action: 'resume' },
  { atMs: 5002, action: 'resume', actor: 'operator' },
  { atMs: 6000, action: 'emergency-stop' },
  { atMs: 6001, action: 'resume', actor: 'operator' },
  { atMs: 6002, action: 'reset-emergency', actor: 'operator' },
  { atMs: 6003, action: 'resume', actor: 'operator' },
  { atMs: 21000 }
] };
const settings = { site: { lat: 0, lon: 0 }, radiusNm: 2, clearHoldMs: 1000 };

it.each([
  [false, false, 'WARNING_ONLY'],
  [true, false, 'AUTO_OFF_MANUAL_ON'],
  [true, true, 'AUTO_OFF_AUTO_ON']
])('replays detections, disappearance, and confirmed departure for %s/%s', (autoOff, autoOn, mode) => {
  const result = replayAircraft(recording, { ...settings, autoOff, autoOn });
  const assessment = (atMs: number) => result.timeline.find(item => item.atMs === atMs)!;
  const commands = result.audit.filter(event => event.type === 'hardware').map(event => [event.atMs, event.command]);
  expect(result.mode).toBe(mode);
  expect(assessment(1000).assessment.airspace).toBe('AIRCRAFT_DETECTED');
  expect(assessment(2000).assessment.airspace).toBe('POTENTIAL_HAZARD');
  expect(assessment(2001).assessment.warning?.acknowledgedBy).toBeUndefined();
  expect(assessment(2002).assessment.warning?.acknowledgedBy).toBe('operator');
  expect(assessment(3000).assessment).toMatchObject({ airspace: 'UNKNOWN', missingTrackIds: ['test-flight'] });
  expect(assessment(4000).assessment.airspace).toBe('AIRCRAFT_DEPARTED');
  expect(assessment(5000).assessment.airspace).toBe('CLEAR');
  expect(assessment(6001).emergencyLatched).toBe(true);
  expect(assessment(6002)).toMatchObject({ emergencyLatched: false, suspended: true });
  expect(assessment(6003).suspended).toBe(false);
  expect(assessment(21000).assessment.airspace).toBe('UNKNOWN');
  expect(result.audit).toEqual(expect.arrayContaining([
    expect.objectContaining({ type: 'operator', action: 'false-positive', accepted: true, note: 'Training flight' }),
    expect.objectContaining({ type: 'operator', atMs: 2003, accepted: false }),
    expect.objectContaining({ type: 'operator', atMs: 5001, accepted: false })
  ]));
  expect(commands).toEqual(autoOff ? [
    [1000, 'suspend'], [autoOn ? 5000 : 5002, 'resume'], [6000, 'emergency-stop'],
    [6003, 'resume'], [21000, 'suspend']
  ] : [[6000, 'emergency-stop'], [6003, 'resume']]);
});

it('rejects unsupported modes and malformed recordings instead of simulating clearance', () => {
  expect(() => replayAircraft(recording, { ...settings, autoOn: true })).toThrow('autoOn requires autoOff');
  expect(() => replayAircraft({ version: 1, steps: [{ atMs: 2 }, { atMs: 1 }] }, settings)).toThrow('step 2');
  expect(() => replayAircraft({ version: 1, steps: [position(1000, 300)] }, settings)).toThrow('step 1');
});
