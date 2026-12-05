import { renderToStaticMarkup } from 'react-dom/server';

import { jetstreamTab, parseJetstreamStatus } from '../src';

test('renders touch controls and available meter values, without revealing configuration secrets', () => {
  const jetstream = parseJetstreamStatus({
    type: 'jetstream_status',
    plugs: [{ id: 'foh', label: 'Front of house', on: true, online: true, busy: false, transport: 'tuya',
      version: '3.4', watts: 0, volts: 120.3, amps: 0.4, localKey: 'fixture-not-for-clients', kWh: Infinity }]
  });
  expect(jetstream?.plugs[0]).not.toHaveProperty('localKey');
  const render = (connected: boolean) => renderToStaticMarkup(jetstreamTab.render({ jetstream, connected, send: jest.fn() }));
  const online = render(true);
  expect(online).toContain('0 W · 120.3 V · 0.4 A');
  expect(online).toContain('min-h-12');
  expect(online).toContain('aria-label="Front of house on" aria-pressed="true"');
  expect(online).toMatch(/<details class="[^"]+"><summary[^>]*>Advanced<\/summary>/);
  expect(online).toContain('Tuya LAN 3.4');
  expect(online).not.toContain('fixture-not-for-clients');
  const offline = render(false);
  expect(offline).toContain('Disconnected');
  expect(offline.match(/disabled=""/g)).toHaveLength(3);
  expect(offline).not.toContain('120.3 V');
});

test.each([true, false])('gives only the selected relay button an emerald highlight when on=%s', on => {
  const html = renderToStaticMarkup(jetstreamTab.render({
    jetstream: { type: 'jetstream_status', plugs: [{ id: 'plug', label: 'Plug', on, online: true, busy: false, transport: 'tasmota' }] },
    connected: true,
    send: jest.fn()
  }));
  const button = (label: string, pressed: boolean) =>
    html.match(new RegExp(`class="([^"]+)" aria-label="Plug ${label}" aria-pressed="${pressed}"`))?.[1].split(' ');
  const active = button(on ? 'on' : 'off', true);
  const inactive = button(on ? 'off' : 'on', false);
  expect(active).toContain('bg-emerald-500/20');
  expect(active).not.toContain('bg-white/5');
  expect(inactive).toContain('bg-white/5');
  expect(inactive).not.toContain('bg-emerald-500/20');
});
