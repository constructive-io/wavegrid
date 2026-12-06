import type { JetstreamStatusMessage } from '@wavegrid/jetstream-ui';
import type { OutletPanelConfig } from '@wavegrid/layout/client';
import type { ShellyStatusMessage } from '@wavegrid/shelly-ui';
import { renderToStaticMarkup } from 'react-dom/server';

import { outletCommands, OutletPanels } from '../src/components/outlet-panels';

const panel: OutletPanelConfig = {
  id: 'bubbles',
  label: 'Bubble machines',
  outlets: [
    { label: 'Frame 1', driver: 'shelly', plugId: 'one' },
    { label: 'Frame 2', driver: 'jetstream', plugId: 'two' }
  ]
};
const shelly: ShellyStatusMessage = { type: 'shelly_status', running: null, plugs: [
  { id: 'one', label: 'Shelly', on: true, online: true, busy: false }
] };
const jetstream: JetstreamStatusMessage = { type: 'jetstream_status', plugs: [
  { id: 'two', label: 'Jetstream', transport: 'tasmota', on: false, online: true, busy: false }
] };

it('renders configured switches and their confirmed outlet states', () => {
  const html = renderToStaticMarkup(<OutletPanels panels={[panel]} connected shelly={shelly} jetstream={jetstream} send={jest.fn()} />);
  expect(html).toContain('Bubble machines');
  expect(html).toContain('1 on · 2 outlets');
  expect(html).toContain('aria-label="Frame 1" aria-checked="true"');
  expect(html).toContain('aria-label="Frame 2" aria-checked="false"');
  expect(html).not.toContain('disabled=""');
});

it('preserves the full accessible label while letting long words yield space to the outlet status', () => {
  const label = 'SupercalifragilisticexpialidociousBubbleStation';
  const longLabelPanel = { ...panel, outlets: [{ ...panel.outlets[0], label }] };
  const html = renderToStaticMarkup(<OutletPanels panels={[longLabelPanel]} connected shelly={shelly} send={jest.fn()} />);
  expect(html).toContain(`aria-label="${label}" aria-checked="true"`);
  expect(html).toContain(`<span class="min-w-0 grow [overflow-wrap:anywhere] short-phone:truncate">${label}</span><span class="shrink-0 text-xs">On</span>`);
  expect(html).toContain('short-phone:max-w-48');
});

it('disables unavailable or sequence-controlled outlets without blocking a ready individual switch', () => {
  const html = renderToStaticMarkup(<OutletPanels panels={[panel]} connected shelly={{ ...shelly, running: 'wave' }}
    jetstream={jetstream} send={jest.fn()} />);
  expect(html).toContain('Sequence running');
  expect(html).toMatch(/aria-label="Frame 1"[^>]*disabled=""/);
  expect(html).not.toMatch(/aria-label="Frame 2"[^>]*disabled=""/);
  expect(html).toMatch(/disabled="">All on/);
  expect(html).toMatch(/disabled="">All off/);
  const disconnected = renderToStaticMarkup(<OutletPanels panels={[panel]} connected={false} shelly={shelly}
    jetstream={jetstream} send={jest.fn()} />);
  expect(disconnected).toContain('0 on · 2 unavailable');
  expect(disconnected).not.toContain('aria-checked="true"');
});

it('sends only the requested changes to the assigned drivers and never partially applies an unavailable group', () => {
  const outlets = [
    { ...panel.outlets[0], on: true, ready: true },
    { ...panel.outlets[1], on: false, ready: true }
  ];
  expect(outletCommands(outlets, false)).toEqual([{ type: 'shelly_control', action: 'set', id: 'one', on: false }]);
  expect(outletCommands(outlets, true)).toEqual([{ type: 'jetstream_control', action: 'set', id: 'two', on: true }]);
  expect(outletCommands([outlets[0], { ...outlets[1], ready: false }], false)).toEqual([]);
});
