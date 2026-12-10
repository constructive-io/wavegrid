import {
  beyondColorSettings,
  calibrate,
  createDemoCamera,
  DEMO_FIXTURES,
  REFERENCE_DRIVE,
  renderCalibrationPreview
} from '@wavegrid/calibration';
import { writeFileSync } from 'fs';

import type { Flags } from '../project';

const USAGE = 'Usage: wavegrid calibrate --simulate [--preview <file.svg>]';

export async function runCalibrate(args: string[], flags: Flags): Promise<void> {
  if (flags.help || flags.h) {
    console.log(USAGE);
    return;
  }
  const preview = flags.preview;
  if (args.length || flags.simulate !== true || Object.keys(flags).some(key => key !== 'simulate' && key !== 'preview') ||
      (preview !== undefined && (typeof preview !== 'string' || !preview.toLowerCase().endsWith('.svg')))) {
    throw new Error(`Only simulated calibration is available. ${USAGE}`);
  }

  const camera = createDemoCamera();
  const fixtureIds = DEMO_FIXTURES.map(f => f.id);
  const profile = await calibrate(camera, camera, { fixtureIds });
  if (typeof preview === 'string') {
    const before = camera.renderScene(new Map(fixtureIds.map(id => [id, REFERENCE_DRIVE])));
    const after = camera.renderScene(new Map(profile.fixtures.map(f => [f.id, f.gains])));
    writeFileSync(preview, renderCalibrationPreview(before, after, profile.fixtures));
  }
  console.log(JSON.stringify({ profile, beyondColorSettings: beyondColorSettings(profile) }, null, 2));
}
