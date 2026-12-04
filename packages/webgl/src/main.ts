import { applyTabletAction, createTabletState } from '@wavegrid/tablet-controller';
import * as THREE from 'three';

import example from '../../../examples/civic-center.scene.json';
import { liveSocketUrl, MessageReceiver } from './control/MessageReceiver';
import { StateController } from './control/StateController';
import type { TimeOfDay } from './installation/BeamState';
import { DEFAULT_PROJECT, wavegridSceneSource } from './installation/ProjectLayout';
import { InstallationScene } from './scene/InstallationScene';
import { resolveSceneFile, sceneFileSource } from './scene/SceneFile';
import { previewOpenError, type PreviewScene, readSelectedScene, type SceneSource } from './scene/SceneSource';
import { tabletActionAtUv, tabletScreen } from './scene/TabletScreen';
import { createVim3dSceneSource, createVim3dWorkerConverter } from './scene/Vim3dScene';

// ── State ──
const controller = new StateController(DEFAULT_PROJECT.config, DEFAULT_PROJECT.layout);
const container = document.getElementById('viewer')!;
const interactiveTablet = new URLSearchParams(window.location.search).get('interactiveTablet') === '1';
let tablet = createTabletState();
let receiver: MessageReceiver | undefined;
let liveToken: string | undefined;

function canUseTablet() {
  return interactiveTablet && liveToken && receiver?.connected && controller.canPaintFixtures;
}

function activeTablet() {
  if (canUseTablet()) {
    return tabletScreen(tablet, controller.state.beams, controller.targetRefs);
  }
}

const scene = new InstallationScene({
  container,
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
}, DEFAULT_PROJECT);

// ── State → render ──
function renderState() {
  scene.updateState(controller.state, controller.activeDevices, activeTablet());
}
controller.onChange(renderState);
renderState();

// ── Render loop ──
scene.start();

// ── UI ──
// Connection status
const statusDot = document.getElementById('status-dot')!;
const connectionStatus = document.getElementById('connection-status')!;
const loginForm = document.querySelector<HTMLFormElement>('#live-login')!;
const connectButton = loginForm.querySelector<HTMLButtonElement>('[type="submit"]')!;
const disconnectButton = document.querySelector<HTMLButtonElement>('#live-disconnect')!;
const loginError = document.getElementById('live-error')!;

function updateConnectionStatus() {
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
let beamHeight = DEFAULT_PROJECT.config.beamHeightFt;
let beamWidth = 1;
let fileRequest = 0;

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
  tablet = { ...tablet, page: 0 };
  scene.setProject(project);
  scene.laserArray.setBeamHeight(beamHeight);
  scene.laserArray.setBeamWidth(beamWidth);
  controller.setConfig(project.config, project.layout);
  renderProjectDetails(project);
}

async function openPreview(read: () => PreviewScene | Promise<PreviewScene>) {
  const request = ++fileRequest;
  projectError.textContent = '';
  try {
    const project = await read();
    if (request === fileRequest) showProject(project);
  } catch (error) {
    if (request === fileRequest) {
      projectError.textContent = previewOpenError(error);
      projectFile.value = '';
    }
  }
}

projectFile.onchange = () => {
  const files = Array.from(projectFile.files ?? []);
  if (files.length) void openPreview(() => readSelectedScene(sceneSources, files));
};
exampleButton.textContent = `Example: ${example.name}`;
exampleButton.hidden = false;
exampleButton.onclick = () => {
  projectFile.value = '';
  void openPreview(() => resolveSceneFile(example));
};
resetProject.onclick = () => {
  fileRequest++;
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
  scene.laserArray.setBeamHeight(v);
});
bindSlider('beam-width', v => {
  beamWidth = v;
  scene.laserArray.setBeamWidth(v);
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
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

container.addEventListener('mousemove', (e) => {
  const hit = scene.pickView(e.clientX, e.clientY);
  if (!hit) {
    infoEl.style.display = 'none';
    return;
  }

  raycaster.setFromCamera(mouse.set(hit.x, hit.y), hit.camera);
  const intersects = raycaster.intersectObjects(scene.laserArray.group.children, false);

  const beam = controller.state.beams[intersects[0]?.object.userData.beamId];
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
