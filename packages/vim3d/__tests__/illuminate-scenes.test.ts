import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { check, expand } from '@vim3d/parser';
import type { SceneFileV1 } from '@wavegrid/scene';

import civicMetadata from '../../../examples/civic-center.vim3d.scene.json';
import { parseVim3dScene } from '../src';

const examples = join(__dirname, '../../../examples');

test('the Illuminate static includes expand to the Civic Center fixtures and bubble outlets', () => {
  const entry = 'static.vim3d';
  const includes = new Map(['common', 'venue', 'rig', 'bubbles', 'cameras'].map(name => {
    const file = `civic-${name}.inc`;
    return [file, readFileSync(join(examples, 'illuminate', file), 'utf8')];
  }));
  const options = {
    readFile: (path: string) => {
      const text = path === entry ? 'include civic-common.inc\n' : includes.get(path);
      // The published parser needs the original expansion header; the demo files target core.
      return text === undefined ? null : Buffer.from(`vim3d 2\n${text}`);
    }
  };
  expect(check(entry, options)).toEqual([]);
  const expanded = expand(entry, options);
  expect(expanded.problems).toEqual([]);

  const civic = parseVim3dScene('civic-center.vim3d', {
    metadata: civicMetadata as Pick<SceneFileV1, 'name' | 'layout' | 'environment'>,
    readFile: path => path === 'civic-center.vim3d' ? readFileSync(join(examples, path)) : null
  });
  const mounts = expanded.lines.flatMap(({ words }, index) =>
    words[0] === 'name' && /^F[1-5]-[1-6]$/.test(words[1])
      ? [{ label: words[1], position: expanded.lines[index + 1].words.slice(1).map(Number) }]
      : []
  );
  expect(mounts).toHaveLength(30);
  expect(mounts).toEqual(civic.layout.fixtures.map(({ label }, index) => ({
    label, position: civic.fixturePositions?.[index]
  })));
  const outlets = expanded.lines.filter(({ words }) => words[0] === 'name' && words[1].endsWith(' outlet'))
    .map(({ words }) => words[1]);
  expect(outlets).toHaveLength(10);
  expect(outlets).toEqual(civic.nodes.filter(node => node.name?.endsWith(' outlet')).map(node => node.name));
});
