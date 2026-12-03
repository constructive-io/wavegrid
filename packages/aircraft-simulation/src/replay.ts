import { readFileSync } from 'node:fs';

import { replayAircraft } from './index';

const [recording, settings] = process.argv.slice(2);
try {
  if (!recording || !settings) throw new Error('Usage: node replay.js <recording.json> <aircraft-policy.json>');
  const result = replayAircraft(JSON.parse(readFileSync(recording, 'utf8')), JSON.parse(readFileSync(settings, 'utf8')));
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Aircraft replay failed');
  process.exitCode = 1;
}
