import { mountSceneViewer, type PreviewScene, type SceneViewer } from '@wavegrid/scene-viewer';
import { DocumentRenderer } from 'blocks-renderer';
import { createDocument } from 'blocks-schema';
import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { composeSceneRegistry } from '../src';

jest.mock('@wavegrid/scene-viewer', () => ({ mountSceneViewer: jest.fn() }));

const mount = jest.mocked(mountSceneViewer);
const preview = (name: string) => ({ name } as PreviewScene);
const installation = preview('Installation');
const composed = preview('Installation with prop');
const resolveScene = jest.fn((id: string) => new Map([['installation', installation], ['composed', composed]]).get(id));
const registry = composeSceneRegistry({ resolveScene }, {
  Page: ({ children }) => <main>{children}</main>,
  Text: () => <p>Preview controls</p>
});
const document = createDocument({
  type: 'Page', key: 'page', props: {},
  children: [
    { type: 'Text', key: 'controls', props: {}, children: [] },
    {
      type: 'SceneViewport', key: 'viewport',
      props: { ariaLabel: 'Installation preview' },
      bindings: { sceneId: '{{ selected }}', height: '{{ viewportHeight }}' },
      children: []
    }
  ]
});

let host: HTMLDivElement;
let root: Root;
const actEnvironment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean };

beforeEach(() => {
  actEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
  host = window.document.createElement('div');
  window.document.body.append(host);
  root = createRoot(host);
  mount.mockReset();
  resolveScene.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  actEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
});

function render(selected: unknown, viewportHeight: unknown = 320, strict = false) {
  const content = <DocumentRenderer document={document} registry={registry} scope={{ selected, viewportHeight }} />;
  act(() => root.render(strict ? <StrictMode>{content}</StrictMode> : content));
}

function fakeViewer() {
  const viewer = { update: jest.fn(), dispose: jest.fn(), setSplitView: jest.fn() };
  mount.mockImplementationOnce(() => viewer as unknown as SceneViewer);
  return viewer;
}

it('composes with host blocks, mounts on its region, updates without remounting and disposes on removal', () => {
  const viewer = fakeViewer();
  render('installation');

  const region = host.querySelector<HTMLElement>('[role="region"]')!;
  expect(host.querySelector('main')?.textContent).toContain('Preview controls');
  expect(region.getAttribute('aria-label')).toBe('Installation preview');
  expect(region.style.height).toBe('320px');
  expect(mount).toHaveBeenCalledWith(region, installation);
  expect(viewer.setSplitView).toHaveBeenCalledWith(false);

  render('installation', 360);
  expect(viewer.update).not.toHaveBeenCalled();
  expect(region.style.height).toBe('360px');

  render('composed');
  expect(mount).toHaveBeenCalledTimes(1);
  expect(viewer.update).toHaveBeenCalledWith(composed);

  act(() => root.render(null));
  expect(viewer.dispose).toHaveBeenCalledTimes(1);
});

it('rejects invalid or unknown scene selections before calling the viewer', () => {
  render(42);
  expect(host.querySelector('[role="alert"]')?.textContent).toContain('requires a non-empty sceneId');
  expect(resolveScene).not.toHaveBeenCalled();
  render('installation', -1);
  expect(host.querySelector('[role="alert"]')?.textContent).toContain('height must be a positive number');
  expect(resolveScene).not.toHaveBeenCalled();
  render('unknown');
  expect(host.querySelector('[role="alert"]')?.textContent).toBe('Unknown scene: unknown');
  expect(mount).not.toHaveBeenCalled();
});

it('releases both viewer instances across StrictMode setup and teardown', () => {
  const first = fakeViewer();
  const second = fakeViewer();
  render('installation', 320, true);

  expect(mount).toHaveBeenCalledTimes(2);
  expect(first.dispose).toHaveBeenCalledTimes(1);
  expect(second.dispose).not.toHaveBeenCalled();
  act(() => root.render(null));
  expect(second.dispose).toHaveBeenCalledTimes(1);
});
