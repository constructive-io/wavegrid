import { parseSceneContent } from '@wavegrid/scene';
import { BoxGeometry, Mesh, PerspectiveCamera, Scene, Spherical, Vector3 } from 'three';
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
    name,
    camera: [{ name, position: [1, 2, 3], target: [0, 0, 0] },
      { name: 'Steep', position: [0, 1, 0], target: [0, 100, 1] }],
    nodes: [{ mesh: { color: 0, shape: { kind: 'box', size: [30, 4, 40] } } }]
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

    const orbitConstructor = jest.mocked(OrbitControls);
    const staticOrbit = orbitConstructor.mock.results[0].value;
    const staticCamera = orbitConstructor.mock.calls[0][0] as PerspectiveCamera;
    const sceneDiameter = Math.hypot(30, 4, 40);
    expect(staticOrbit.minDistance).toBeCloseTo(sceneDiameter * 0.02);
    expect(staticOrbit.maxDistance).toBeCloseTo(sceneDiameter * 1.25);
    expect(staticOrbit.dampingFactor).toBe(0.18);
    viewer.goToPreset('Steep');
    expect(staticCamera.position.toArray()).toEqual([0, 1, 0]);
    expect(staticOrbit.target.toArray()).toEqual([0, 100, 1]);
    const steepDistance = staticCamera.position.distanceTo(staticOrbit.target);
    expect(staticOrbit.maxDistance).toBeCloseTo(steepDistance);
    expect(staticOrbit.maxPolarAngle).toBeGreaterThan(Math.PI * 0.95);
    expect(staticOrbit.target.y + steepDistance * Math.cos(staticOrbit.maxPolarAngle)).toBeGreaterThanOrEqual(0);
    const [, beginStaticOrbit] = staticOrbit.addEventListener.mock.calls.find(([event]: [string]) => event === 'start');
    const [, changeStaticOrbit] = staticOrbit.addEventListener.mock.calls.find(([event]: [string]) => event === 'change');
    beginStaticOrbit();
    staticCamera.position.y = -1;
    changeStaticOrbit();
    expect(staticCamera.position.y).toBe(0);
    expect(staticOrbit.target.toArray()).toEqual([0, 100, 1]);

    const playbackScene = new Scene();
    const venue = new Mesh(new BoxGeometry(30, 4, 40));
    playbackScene.add(venue);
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

    const [, orbit] = orbitConstructor.mock.results.map(result => result.value);
    const explorationCamera = orbitConstructor.mock.calls[1][0] as PerspectiveCamera;
    const [, beginOrbit] = orbit.addEventListener.mock.calls.find(([event]: [string]) => event === 'start');
    const [, moveOrbit] = orbit.addEventListener.mock.calls.find(([event]: [string]) => event === 'change');
    orbit.update.mockImplementation(moveOrbit);
    beginOrbit();
    expect(orbit.minDistance).toBeCloseTo(sceneDiameter * 0.02);
    expect(orbit.maxDistance).toBeCloseTo(sceneDiameter * 1.25);
    expect(orbit.dampingFactor).toBe(0.18);
    const radius = explorationCamera.position.distanceTo(orbit.target);
    expect(orbit.target.y + radius * Math.cos(orbit.maxPolarAngle)).toBeCloseTo(0);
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

    playbackCamera.position.set(0, 0.5, 2);
    playbackCamera.lookAt(0, 8, 0);
    viewer.setPlaybackView({ scene: playbackScene, camera: playbackCamera, onExplore });
    const steepOrbit = orbitConstructor.mock.results[2].value;
    const [, beginSteepOrbit] = steepOrbit.addEventListener.mock.calls.find(([event]: [string]) => event === 'start');
    const [, changeSteepOrbit] = steepOrbit.addEventListener.mock.calls.find(([event]: [string]) => event === 'change');
    onExplore.mockClear();
    beginSteepOrbit();
    expect(explorationCamera.position.toArray()).toEqual(playbackCamera.position.toArray());
    expect(explorationCamera.quaternion.toArray()).toEqual(playbackCamera.quaternion.toArray());
    const authoredAngle = Math.acos((explorationCamera.position.y - steepOrbit.target.y) /
      explorationCamera.position.distanceTo(steepOrbit.target));
    expect(steepOrbit.maxPolarAngle).toBeGreaterThan(authoredAngle);
    expect(onExplore).not.toHaveBeenCalled();
    const focus = steepOrbit.target.clone();
    explorationCamera.position.y = 0;
    explorationCamera.position.sub(focus).multiplyScalar(2).add(focus);
    expect(explorationCamera.position.y).toBeLessThan(0);
    changeSteepOrbit();
    expect(explorationCamera.position.y).toBe(0);
    expect(steepOrbit.target.toArray()).toEqual(focus.toArray());
    const towardFocus = focus.clone().sub(explorationCamera.position).normalize();
    expect(explorationCamera.getWorldDirection(towardFocus.clone()).dot(towardFocus)).toBeCloseTo(1);
    const floorOffset = new Spherical().setFromVector3(explorationCamera.position.clone().sub(focus));
    floorOffset.phi += 0.1;
    explorationCamera.position.setFromSpherical(floorOffset).add(focus);
    expect(explorationCamera.position.y).toBeLessThan(0);
    changeSteepOrbit();
    expect(explorationCamera.position.y).toBe(0);
    expect(steepOrbit.target.toArray()).toEqual(focus.toArray());
    explorationCamera.position.sub(focus).multiplyScalar(0.5).add(focus);
    changeSteepOrbit();
    expect(steepOrbit.target.toArray()).toEqual(focus.toArray());
    expect(onExplore).toHaveBeenCalledTimes(1);

    viewer.setPlaybackView(undefined);
    viewer.goToPreset('After');
    beginStaticOrbit();
    const offset = staticCamera.position.clone().sub(staticOrbit.target);
    const pan = new Vector3(3, -3, 0);
    staticCamera.position.add(pan);
    staticOrbit.target.add(pan);
    changeStaticOrbit();
    expect(staticCamera.position.toArray()).toEqual([4, 0, 3]);
    expect(staticOrbit.target.toArray()).toEqual([3, -2, 0]);
    expect(staticCamera.position.clone().sub(staticOrbit.target).toArray()).toEqual(offset.toArray());
    staticCamera.position.y -= 1;
    staticOrbit.target.y -= 1;
    changeStaticOrbit();
    expect(staticCamera.position.toArray()).toEqual([4, 0, 3]);
    expect(staticOrbit.target.toArray()).toEqual([3, -2, 0]);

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
