import { renderToStaticMarkup } from 'react-dom/server';

import { type DefinitionsSnapshot, DefinitionsView } from '@/components/fbp-definitions-tab';

it('renders real instance values and choice labels through the Blocks document', () => {
  const snapshot: DefinitionsSnapshot = {
    project: 'demo', scene: 'Stage', sceneUnavailable: false, pluginsUnavailable: false,
    definitions: [{ context: 'wavegrid', type: 'wavegrid-plugin-pulse-demo:pulse', instances: [{
      path: '/plugins/card-0', title: 'Pulse controls', source: 'pulse-demo · pulse', active: false,
      form: {
        values: { speed: 3, mode: 'tint' },
        document: { type: 'UISchema', formatVersion: '1.0', id: 'test', page: {
          type: 'Page', key: 'page', props: {}, children: [
            { type: 'Form', key: 'form', props: {}, children: [
              { type: 'NumberInput', key: 'speed', props: { name: 'speed', label: 'Speed', defaultValue: 1 }, children: [] },
              { type: 'Select', key: 'mode', props: { name: 'mode', options: [{ value: 'tint', label: 'Tint' }] }, children: [] }
            ] }
          ]
        } }
      }
    }] }]
  };
  const html = renderToStaticMarkup(<DefinitionsView snapshot={snapshot} />);
  expect(html).toContain('wavegrid-plugin-pulse-demo:pulse');
  expect(html).toContain('Pulse controls');
  expect(html).toContain('/plugins/card-0');
  expect(html).toContain('Speed');
  expect(html).toContain('>3<');
  expect(html).toContain('>Tint<');
  expect(html).not.toContain('<input');
});

it('reports an empty project and the unavailable linked scene', () => {
  const html = renderToStaticMarkup(<DefinitionsView snapshot={{
    project: 'demo', sceneUnavailable: true, pluginsUnavailable: false, definitions: []
  }} />);
  expect(html).toContain('No light maps or plugin cards');
  expect(html).toContain('The linked scene could not be loaded');
});
