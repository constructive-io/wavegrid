import { parseSceneContent } from '@wavegrid/scene';
import { PerspectiveCamera, Scene } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import { mountSceneViewer } from '../src';
import { previewParsedScene } from '../src/preview';

const mockRendererDispose = jest.fn();
const mockContextLoss = jest.fn();
const mockCanvasRemove = jest.fn();
const mockComposerDispose = jest.fn();
const mockRender = jest.fn();

jest.mock('three', () => ({
  ...jest.requireActual('three'),
  WebGLRenderer: jest.fn(() => ({
    shadowMap: {},
    domElement: { remove: mockCanvasRemove },
    setPixelRatio: jest.fn(),
    setSize: jest.fn(),
    setScissorTest: jest.fn(),
    clear: jest.fn(),
    setViewport: jest.fn(),
    setScissor: jest.fn(),
    render: mockRender,
    dispose: mockRendererDispose,
    forceContextLoss: mockContextLoss
  }))
}));
jest.mock('three/examples/jsm/controls/OrbitControls.js', () => ({
  OrbitControls: jest.fn(() => ({
    target: new (jest.requireActual('three').Vector3)(),
    update: jest.fn(),
    addEventListener: jest.fn(),
    dispose: jest.fn()
  }))
}));
jest.mock('postprocessing', () => ({
  EffectComposer: jest.fn(() => ({
    addPass: jest.fn(), setSize: jest.fn(), render: jest.fn(), dispose: mockComposerDispose
  })),
  RenderPass: jest.fn(),
  BloomEffect: jest.fn(),
  EffectPass: jest.fn()
}));

it('mounts one canvas and frame loop, updates the preview and releases them on dispose', () => {
  const overlay = { style: {}, remove: jest.fn() };
  const context = new Proxy({}, {
    get: (_, key) => key === 'createRadialGradient' ? () => ({ addColorStop: jest.fn() }) : jest.fn()
  });
  const requestFrame = jest.fn((_draw: FrameRequestCallback) => 42);
  const cancelFrame = jest.fn();
  const disconnect = jest.fn();
  const globals = {
    window: { devicePixelRatio: 1 },
    document: { createElement: (tag: string) => tag === 'div' ? overlay : { getContext: () => context } },
    ResizeObserver: jest.fn(() => ({ observe: jest.fn(), disconnect })),
    requestAnimationFrame: requestFrame,
    cancelAnimationFrame: cancelFrame
  };
  const originals = Object.entries(globals).map(([key]) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const);
  Object.assign(globalThis, globals);
  const container = { clientWidth: 800, clientHeight: 600, appendChild: jest.fn() };
  const preview = (name: string) => previewParsedScene(parseSceneContent({
    name, camera: [{ name, position: [1, 2, 3], target: [0, 0, 0] }]
  }));

  try {
    const viewer = mountSceneViewer(container as unknown as HTMLElement, preview('Before'));
    expect(container.appendChild.mock.calls).toEqual([[{ remove: mockCanvasRemove }], [overlay]]);
    expect(requestFrame).toHaveBeenCalledTimes(1);
    expect(mockRender).toHaveBeenCalled();
    expect(viewer.presets[0].name).toBe('Before');

    viewer.update(preview('After'));
    expect(viewer.presets[0].name).toBe('After');
    expect(container.appendChild).toHaveBeenCalledTimes(2);
    expect(requestFrame).toHaveBeenCalledTimes(1);

    const playbackScene = new Scene();
    const playbackCamera = new PerspectiveCamera();
    playbackCamera.position.set(12, 5, 8);
    playbackCamera.lookAt(0, 1, 0);
    const onExplore = jest.fn();
    viewer.setPlaybackView({ scene: playbackScene, camera: playbackCamera, onExplore });
    mockRender.mockClear();
    requestFrame.mock.calls[0][0](16);
    expect(mockRender).toHaveBeenCalledTimes(1);
    expect(mockRender).toHaveBeenCalledWith(playbackScene, playbackCamera);
    expect(playbackCamera.aspect).toBe(800 / 600);

    const orbitConstructor = jest.mocked(OrbitControls);
    const [, orbit] = orbitConstructor.mock.results.map(result => result.value);
    const explorationCamera = orbitConstructor.mock.calls[1][0] as PerspectiveCamera;
    const [, beginOrbit] = orbit.addEventListener.mock.calls.find(([event]: [string]) => event === 'start');
    const [, moveOrbit] = orbit.addEventListener.mock.calls.find(([event]: [string]) => event === 'change');
    orbit.update.mockImplementation(moveOrbit);
    beginOrbit();
    // OrbitControls reads the local matrix axes before applying the first pan delta.
    playbackCamera.updateMatrixWorld(true);
    expect(explorationCamera.matrix.elements).toEqual(playbackCamera.matrix.elements);
    expect(explorationCamera.matrixWorld.elements).toEqual(playbackCamera.matrixWorld.elements);
    expect(onExplore).not.toHaveBeenCalled();
    requestFrame.mock.lastCall![0](18);
    expect(mockRender).toHaveBeenLastCalledWith(playbackScene, playbackCamera);

    moveOrbit();
    expect(onExplore).toHaveBeenCalledTimes(1);
    requestFrame.mock.lastCall![0](20);
    expect(explorationCamera).not.toBe(playbackCamera);
    expect(mockRender).toHaveBeenLastCalledWith(playbackScene, explorationCamera);
    expect(explorationCamera.position.toArray()).toEqual([12, 5, 8]);
    playbackCamera.position.set(7, 3, 4);
    requestFrame.mock.lastCall![0](24);
    expect(mockRender).toHaveBeenLastCalledWith(playbackScene, explorationCamera);
    expect(explorationCamera.position.toArray()).toEqual([12, 5, 8]);

    viewer.followPlaybackCamera();
    requestFrame.mock.lastCall![0](28);
    expect(mockRender).toHaveBeenLastCalledWith(playbackScene, playbackCamera);

    viewer.setPlaybackView(undefined);
    mockRender.mockClear();
    requestFrame.mock.lastCall![0](32);
    expect(mockRender).toHaveBeenCalled();
    expect(mockRender).not.toHaveBeenCalledWith(playbackScene, playbackCamera);
    expect(orbit.dispose).toHaveBeenCalledTimes(1);

    viewer.dispose();
    viewer.dispose();
    expect(cancelFrame).toHaveBeenCalledWith(42);
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(overlay.remove).toHaveBeenCalledTimes(1);
    expect(mockCanvasRemove).toHaveBeenCalledTimes(1);
    expect(mockComposerDispose).toHaveBeenCalledTimes(1);
    expect(mockRendererDispose).toHaveBeenCalledTimes(1);
    expect(mockContextLoss).toHaveBeenCalledTimes(1);
  } finally {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
