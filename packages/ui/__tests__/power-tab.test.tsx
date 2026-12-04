import { presets } from '@wavegrid/layout/client';
import { renderToStaticMarkup } from 'react-dom/server';

import { PowerTab } from '@/components/power-tab';
import { applySocketMessage, beginConnection, createSocketSnapshot } from '@/lib/socket-state';
import { registryFor, tabsFor } from '@/lib/tab-registry';

const payload = {
  type: 'shelly_status',
  running: null,
  plugs: [
    { id: 'a', label: 'First plug', group: 'Frame  1', online: true, busy: false, on: true },
    { id: 'b', label: 'Second plug', online: false, busy: false, on: null }
  ]
};

it('registers Power only for a configured installation', () => {
  const layout = presets['grid-7x7']();
  expect(tabsFor(layout, registryFor([])).map(tab => tab.id)).not.toContain('power');
  expect(tabsFor(layout, registryFor([], true)).map(tab => tab.id)).toContain('power');
});

it('renders online/offline controls, bursts and waves, and collapsed timing preferences', () => {
  const snapshot = applySocketMessage(createSocketSnapshot(), payload);
  const html = renderToStaticMarkup(<PowerTab status={snapshot.shelly} connected send={jest.fn()} />);
  expect(html).toContain('>Burst</button>');
  expect(html).toContain('>Wave</button>');
  expect(html).toContain('>Stop all plugs</button>');
  expect(html).toContain('Frame  1 · Online');
  expect(html).toContain('<option value="Frame  1">Frame  1</option>');
  expect(html).toMatch(/aria-label="First plug" aria-checked="true"[^>]*>On<\/button>/);
  expect(html).toMatch(/aria-label="Second plug" aria-checked="false"[^>]*disabled=""[^>]*>—<\/button>/);
  expect(html).toMatch(/<details class="[^"]+"><summary[^>]*>Advanced<\/summary>/);
  expect(html).toContain('Step delay (seconds)');
  expect(html).toContain('Wave direction');
  expect(beginConnection(snapshot).shelly).toBeUndefined();
  const offline = renderToStaticMarkup(<PowerTab status={snapshot.shelly} connected={false} send={jest.fn()} />);
  expect(offline).toMatch(/disabled="">Stop all plugs/);
  expect(offline).toContain('Disconnected');
});
