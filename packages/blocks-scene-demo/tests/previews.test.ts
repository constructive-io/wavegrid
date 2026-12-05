import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { createPreviews } from '../src/previews';

test('the two preview options retain the plaza and its camera, and only one includes the imported beacon', () => {
  const examples = new URL('../../../examples/blocks-scene-demo/', import.meta.url);
  const installation = JSON.parse(readFileSync(new URL('installation.scene.json', examples), 'utf8'));
  const beacon = readFileSync(new URL('beacon.vim3d', examples), 'utf8');
  const previews = createPreviews(installation, beacon);
  const shown = previews.get('with-beacon');
  const hidden = previews.get('installation-only');
  assert.ok(shown && hidden);

  for (const preview of [shown, hidden]) {
    assert.equal(preview.config.fixtures?.length, 4);
    assert.equal(preview.camera?.[0]?.name, 'Plaza overview');
    assert.equal(preview.nodes[0]?.children?.[0]?.name, 'installation:Plaza deck');
  }
  assert.equal(shown.nodes[1]?.children?.[0]?.name, 'beacon:Beacon');
  assert.equal(hidden.nodes.length, 1);
});
