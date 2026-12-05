/// <reference types="vite/client" />

import { mountSceneViewer, type PreviewScene } from '@wavegrid/scene-viewer';
import { DEFAULT_PROJECT, tabletActionAtUv, tabletScreen, type TimeOfDay } from '@wavegrid/scene-viewer/preview';
import { applyTabletAction, createTabletState } from '@wavegrid/tablet-controller';

import example from '../../../examples/civic-center.scene.json';
import { liveSocketUrl, MessageReceiver } from './control/MessageReceiver';
import { StateController } from './control/StateController';
import { wavegridSceneSource } from './installation/ProjectLayout';
import { createDemoFrameLoader } from './scene/DemoFrameLoader';
import { illuminateDemos } from './scene/IlluminateDemos';
import { bindIlluminatePlayback } from './scene/IlluminatePlayback';
import { resolveSceneFile, sceneFileSource } from './scene/SceneFile';
import { previewOpenError, readSelectedScene, type SceneSource } from './scene/SceneSource';
import { createVim3dSceneSource, createVim3dWorkerConverter } from './scene/Vim3dScene';

// ── State ──
const controller = new StateController(DEFAULT_PROJECT.config, DEFAULT_PROJECT.layout);
const container = document.getElementById('viewer')!;
const interactiveTablet = new URLSearchParams(window.location.search).get('interactiveTablet') === '1';
let tablet = createTabletState();
let receiver: MessageReceiver | undefined;
let liveToken: string | undefined;
let demoActive = false;

function canUseTablet() {
  return !demoActive && interactiveTablet && liveToken && receiver?.connected && controller.canPaintFixtures;
}

function activeTablet() {
  if (canUseTablet()) {
    return tabletScreen(tablet, controller.state.beams, controller.targetRefs);
  }
}

const scene = mountSceneViewer(container, DEFAULT_PROJECT, {
  pickTabletAction: interactiveTablet ? (u, v) => {
    const screen = activeTablet();
    const action = screen && tabletActionAtUv(screen, u, v);
    if (!action) return;
    const pressed = { tablet, beams: controller.state.beams, refs: controller.targetRefs, receiver };
    return () => {
      if (!canUseTablet() || pressed.tablet !== tablet || pressed.beams !== controller.state.beams ||
          pressed.refs !== controller.targetRefs || pressed.receiver !== receiver) return;
      const result = applyTabletAction(tablet, action);
      tablet = result.state;
      if (result.message) receiver?.sendPaint(result.message);
      else renderState();
    };
  } : undefined
});

// ── State → render ──
function renderState() {
  scene.updateState(controller.state, controller.activeDevices, activeTablet());
}
controller.onChange(renderState);

// ── UI ──
// Connection status
const statusDot = document.getElementById('status-dot')!;
const connectionStatus = document.getElementById('connection-status')!;
const loginForm = document.querySelector<HTMLFormElement>('#live-login')!;
const connectButton = loginForm.querySelector<HTMLButtonElement>('[type="submit"]')!;
const disconnectButton = document.querySelector<HTMLButtonElement>('#live-disconnect')!;
const loginError = document.getElementById('live-error')!;

function updateConnectionStatus() {
  if (demoActive) {
    statusDot.style.background = '#4a7cff';
    connectionStatus.textContent = 'Simulation only';
    return;
  }
  const count = controller.liveFixtureCount;
  const expected = controller.state.beams.length;
  const layoutStatus = controller.liveLayoutStatus;
  const live = receiver?.connected && count === expected && layoutStatus === 'matched';
  statusDot.style.background = live ? '#4f4' : '#fa4';
  connectionStatus.textContent = live ? 'Live animation' : !receiver ? 'Static preview'
    : !receiver.connected ? 'Connecting to Wavegrid server…'
      : count !== null && count !== expected ? `Fixture count mismatch: server has ${count}, preview has ${expected}`
        : layoutStatus === 'mismatch' ? 'Fixture layout mismatch: open a scene or project matching the server'
          : layoutStatus === 'waiting' ? 'Connected — waiting for fixture layout'
            : 'Connected — waiting for fixture state';
}
setInterval(updateConnectionStatus, 500);

function disconnectLive() {
  receiver?.disconnect();
  receiver = undefined;
  liveToken = undefined;
  loginForm.hidden = false;
  disconnectButton.hidden = true;
  controller.resetLiveState();
  updateConnectionStatus();
}

loginForm.onsubmit = async event => {
  event.preventDefault();
  connectButton.disabled = true;
  loginError.textContent = '';
  const fields = new FormData(loginForm);
  try {
    const response = await fetch('/wavegrid-api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: fields.get('username')?.toString().trim(), password: fields.get('password') })
    });
    const result = await response.json() as { token?: string; error?: string };
    if (!response.ok || typeof result.token !== 'string' || !result.token) {
      loginError.textContent = result.error ?? 'Sign-in failed.';
      return;
    }
    liveToken = result.token;
    receiver = new MessageReceiver(liveSocketUrl(window.location.origin, liveToken), controller, () => {
      disconnectLive();
      loginError.textContent = 'Your session ended. Sign in again.';
    });
    receiver.connect();
    loginForm.reset();
    loginForm.hidden = true;
    disconnectButton.hidden = false;
    updateConnectionStatus();
  } catch {
    loginError.textContent = 'Could not reach the Wavegrid server.';
  } finally {
    connectButton.disabled = false;
  }
};

connectButton.disabled = false;
disconnectButton.onclick = () => {
  const token = liveToken;
  disconnectLive();
  if (token) {
    void fetch('/wavegrid-api/logout', { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
  }
};

// Camera presets
const presetContainer = document.getElementById('presets')!;
function renderPresets() {
  presetContainer.replaceChildren(...scene.presets.map((p, index) => {
    const btn = document.createElement('button');
    btn.className = 'btn';
    btn.textContent = p.name;
    btn.onclick = () => scene.goToPreset(index);
    if (p.name.startsWith('Ben')) btn.classList.add('ben-preset');
    return btn;
  }));
}

const splitButton = document.querySelector<HTMLButtonElement>('#split-view')!;
splitButton.onclick = () => {
  const split = splitButton.getAttribute('aria-pressed') !== 'true';
  scene.setSplitView(split);
  splitButton.setAttribute('aria-pressed', String(split));
};

const projectName = document.getElementById('project-name')!;
const previewDetails = document.getElementById('preview-details')!;
const projectFile = document.querySelector<HTMLInputElement>('#project-file')!;
const vim3dSceneSource = createVim3dSceneSource(createVim3dWorkerConverter(
  () => new Worker(new URL('./scene/Vim3dWorker.ts', import.meta.url), { type: 'module' })
));
const sceneSources: SceneSource[] = [wavegridSceneSource, sceneFileSource, vim3dSceneSource];
projectFile.accept = sceneSources.flatMap(source => source.extensions).join(',');
const projectError = document.getElementById('project-error')!;
const projectNotice = document.getElementById('project-notice')!;
const resetProject = document.querySelector<HTMLButtonElement>('#reset-project')!;
const exampleButton = document.querySelector<HTMLButtonElement>('#example-scene')!;
const demoControls = document.querySelectorAll<HTMLElement>('[data-installation-control]');
const playback = bindIlluminatePlayback(document.getElementById('demo-playback')!, scene);
const readDemoFrames = createDemoFrameLoader(
  () => new Worker(new URL('./scene/DemoFrameWorker.ts', import.meta.url), { type: 'module' })
);
const bundledAssets = import.meta.glob<string>('../../../examples/illuminate/*.{vim3d,inc,chan,json}', {
  eager: true, query: '?raw', import: 'default'
});
const demoFiles = Object.fromEntries(Object.entries(bundledAssets).map(([path, text]) => [path.split('/').pop()!, text]));
let beamHeight = DEFAULT_PROJECT.config.beamHeightFt;
let beamWidth = 1;
let previewRequest: AbortController | undefined;

function setDemoMode(active: boolean) {
  demoActive = active;
  demoControls.forEach(control => { control.hidden = active; });
}

function renderProjectDetails(project: PreviewScene) {
  const frameCount = project.frameCount ?? 0;
  projectName.textContent = project.name;
  previewDetails.textContent = `${project.config.numCannons} fixtures${frameCount ? ` · ${frameCount} frames` : ''}`;
  projectNotice.textContent = project.notice ?? '';
  resetProject.hidden = project === DEFAULT_PROJECT;
  updateConnectionStatus();
  renderPresets();
}

function showProject(project: PreviewScene) {
  if (demoActive) {
    playback.clear();
    setDemoMode(false);
  }
  tablet = { ...tablet, page: 0 };
  scene.update(project);
  scene.setBeamHeight(beamHeight);
  scene.setBeamWidth(beamWidth);
  controller.setConfig(project.config, project.layout);
  renderProjectDetails(project);
}

async function openPreview<T>(read: (signal: AbortSignal) => T | Promise<T>, show: (preview: T) => void) {
  previewRequest?.abort();
  const request = new AbortController();
  previewRequest = request;
  projectError.textContent = '';
  try {
    const preview = await read(request.signal);
    if (!request.signal.aborted) show(preview);
  } catch (error) {
    if (!request.signal.aborted) {
      projectError.textContent = previewOpenError(error);
      projectFile.value = '';
    }
  }
}

document.getElementById('illuminate-demos')!.replaceChildren(...illuminateDemos.map(demo => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn';
  button.textContent = demo.title;
  button.onclick = () => {
    projectFile.value = '';
    void openPreview(signal => readDemoFrames({ demo, files: demoFiles }, signal), frames => {
      playback.show(demo, frames);
      setDemoMode(true);
      document.getElementById('beam-info')!.style.display = 'none';
      projectName.textContent = demo.title;
      previewDetails.textContent = `${frames.frames.length} frames · ${frames.fps} fps`;
      projectNotice.textContent = '';
      resetProject.hidden = false;
      updateConnectionStatus();
    });
  };
  return button;
}));

projectFile.onchange = () => {
  const files = Array.from(projectFile.files ?? []);
  if (files.length) void openPreview(() => readSelectedScene(sceneSources, files), showProject);
};
exampleButton.textContent = `Example: ${example.name}`;
exampleButton.hidden = false;
exampleButton.onclick = () => {
  projectFile.value = '';
  void openPreview(() => resolveSceneFile(example), showProject);
};
resetProject.onclick = () => {
  previewRequest?.abort();
  projectFile.value = '';
  projectError.textContent = '';
  showProject(DEFAULT_PROJECT);
};
renderProjectDetails(DEFAULT_PROJECT);

// Time of day
const todBtns = document.querySelectorAll<HTMLButtonElement>('[data-tod]');
todBtns.forEach(btn => {
  btn.onclick = () => {
    const tod = btn.dataset.tod as TimeOfDay;
    controller.setTimeOfDay(tod);
    scene.setTimeOfDay(tod);
    todBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  };
});

// Sliders
function bindSlider(id: string, cb: (v: number) => void) {
  const el = document.getElementById(id) as HTMLInputElement | null;
  if (!el) return;
  const valEl = document.getElementById(id + '-val');
  el.addEventListener('input', () => {
    const v = parseFloat(el.value);
    cb(v);
    if (valEl) valEl.textContent = v.toFixed(2);
  });
}

bindSlider('brightness', v => controller.setGlobalBrightness(v));
bindSlider('haze', v => controller.setHaze(v));
bindSlider('beam-height', v => {
  beamHeight = v;
  scene.setBeamHeight(v);
});
bindSlider('beam-width', v => {
  beamWidth = v;
  scene.setBeamWidth(v);
  renderState();
});

// Debug toggle
const debugBtn = document.getElementById('debug-btn');
if (debugBtn) {
  debugBtn.onclick = () => {
    scene.toggleDebug();
    debugBtn.classList.toggle('active');
  };
}

// Beam info on hover
const infoEl = document.getElementById('beam-info')!;

container.addEventListener('mousemove', (e) => {
  const index = scene.pickBeam(e.clientX, e.clientY);
  const beam = index === undefined ? undefined : controller.state.beams[index];
  if (beam) {
    const [r, g, b] = beam.color.map(channel => Math.floor(channel * 255));
    const label = beam.label ? ` ${beam.label}` : '';
    const gridPosition = beam.row >= 0 && beam.col >= 0 ? ` [${beam.row},${beam.col}]` : '';
    infoEl.textContent = `${beam.kind === 'projector' ? 'Projector' : 'Beam'} #${beam.id}${label}${gridPosition} rgb(${r},${g},${b}) intensity:${beam.intensity.toFixed(2)}`;
    infoEl.style.display = 'block';
  } else {
    infoEl.style.display = 'none';
  }
});
container.addEventListener('mouseleave', () => { infoEl.style.display = 'none'; });
