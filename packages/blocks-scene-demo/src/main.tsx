import './styles.css';

import { composeSceneRegistry } from '@wavegrid/blocks-scene';
import { type BlockProps, DocumentRenderer, useBlockField } from 'blocks-renderer';
import { createDocument } from 'blocks-schema';
import { createRoot } from 'react-dom/client';

import beaconSource from '../../../examples/blocks-scene-demo/beacon.c3d?raw';
import installation from '../../../examples/blocks-scene-demo/installation.scene.json';
import { createPreviews } from './previews';

const previews = createPreviews(installation, beaconSource);
const demo = createDocument({
  type: 'Page', key: 'plaza', props: {}, children: [
    {
      type: 'SceneViewport', key: 'preview',
      props: { height: 520, ariaLabel: 'Four-fixture plaza preview' },
      bindings: { sceneId: '{{ values.preview }}' },
      children: []
    },
    {
      type: 'Select', key: 'beacon-control',
      props: {
        name: 'preview',
        label: 'Constructive 3D beacon',
        defaultValue: 'with-beacon',
        options: [
          { value: 'with-beacon', label: 'Show beacon' },
          { value: 'installation-only', label: 'Hide beacon' }
        ]
      },
      children: []
    }
  ]
});

function Page({ children }: BlockProps) {
  return (
    <main>
      <header>
        <p className="eyebrow">WAVEGRID / BLOCKS DEMO</p>
        <h1>Scene composition</h1>
        <p>One viewport, two scene sources. The Wavegrid plaza owns the fixtures and camera; Constructive 3D adds the beacon.</p>
      </header>
      <div className="workspace">{children}</div>
    </main>
  );
}

function SelectBlock({ node, props }: BlockProps) {
  const field = useBlockField(props.name);
  const options: unknown[] = Array.isArray(props.options) ? props.options : [];
  return (
    <aside className="controls">
      <p className="eyebrow">IMPORTED PROP</p>
      <label htmlFor={node.key}>{props.label}</label>
      <select id={node.key} value={typeof field.value === 'string' ? field.value : ''} onChange={event => field.setValue(event.currentTarget.value)}>
        {options.map(option => {
          if (!option || typeof option !== 'object' || !('value' in option) || !('label' in option)) return null;
          const { value, label } = option;
          return typeof value === 'string' && typeof label === 'string'
            ? <option key={value} value={value}>{label}</option>
            : null;
        })}
      </select>
      <p>Show or hide the amber beacon. Both modes use the plaza’s overview camera.</p>
    </aside>
  );
}

const registry = composeSceneRegistry({ resolveScene: id => previews.get(id) }, { Page, Select: SelectBlock });

createRoot(document.getElementById('root')!).render(<DocumentRenderer document={demo} registry={registry} />);
