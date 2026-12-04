import { renderToStaticMarkup } from 'react-dom/server';

import { parseShellyStatus, PowerTab, powerTab, type ShellyStatusMessage } from '../src';

const payload = {
  type: 'shelly_status',
  running: null,
  plugs: [
    { id: 'a', label: 'First plug', group: 'Frame  1', online: true, busy: false, on: true },
    { id: 'b', label: 'Second plug', online: false, busy: false, on: null }
  ]
} satisfies ShellyStatusMessage;

it('renders online/offline controls, bursts and waves, and collapsed timing preferences', () => {
  const status = parseShellyStatus(payload);
  const html = renderToStaticMarkup(powerTab.render({ shelly: status, connected: true, send: jest.fn() }));
  expect(html).toContain('>Burst</button>');
  expect(html).toContain('>Wave</button>');
  expect(html).toContain('>Stop all plugs</button>');
  expect(html).toContain('Frame  1 · Online');
  expect(html).toContain('<option value="Frame  1">Frame  1</option>');
  expect(html).toMatch(/aria-label="First plug" aria-checked="true"[^>]*>On<\/button>/);
  expect(html).toMatch(/aria-label="Second plug" aria-checked="false"[^>]*disabled=""[^>]*>—<\/button>/);
  expect(html).toMatch(/<details class="[^"]+"><summary[^>]*>Advanced<\/summary>/);
  expect(html).toContain('Step delay (seconds)');
  expect(html).toContain('grid min-w-0 grid-cols-1 gap-3 pb-3 @sm:grid-cols-2');
  expect(html.match(/class="min-h-11 w-full min-w-0[^"]*" type="number"/g)).toHaveLength(2);
  expect(html).toContain('Wave direction');
  const offline = renderToStaticMarkup(<PowerTab status={status} connected={false} send={jest.fn()} />);
  expect(offline).toMatch(/disabled="">Stop all plugs/);
  expect(offline).toContain('Disconnected');
});
