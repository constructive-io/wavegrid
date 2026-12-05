import { Vim3DThreeScene } from '@vim3d/threejs';
import type { SceneViewer } from '@wavegrid/scene-viewer';
import { Color } from 'three';

import type { DemoFrames } from './DemoFrames';
import { DemoPlayer } from './DemoPlayer';
import type { IlluminateDemo } from './IlluminateDemos';

export function bindIlluminatePlayback(panel: HTMLElement, viewer: Pick<SceneViewer, 'setPlaybackView' | 'followPlaybackCamera'>) {
  const playButton = panel.querySelector<HTMLButtonElement>('#demo-play')!;
  const pauseButton = panel.querySelector<HTMLButtonElement>('#demo-pause')!;
  const restartButton = panel.querySelector<HTMLButtonElement>('#demo-restart')!;
  const followButton = panel.querySelector<HTMLButtonElement>('#demo-follow')!;
  const scrubber = panel.querySelector<HTMLInputElement>('#demo-frame')!;
  const frameLabel = panel.querySelector<HTMLOutputElement>('#demo-frame-number')!;
  let player: DemoPlayer | undefined;
  let renderScene: Vim3DThreeScene | undefined;
  let tickId: number | undefined;

  function stopTick() {
    if (tickId !== undefined) cancelAnimationFrame(tickId);
    tickId = undefined;
  }

  function updateButtons() {
    playButton.disabled = !!player?.playing;
    pauseButton.disabled = !player?.playing;
  }

  function scheduleTick() {
    if (tickId !== undefined || !player?.playing) return;
    tickId = requestAnimationFrame(time => {
      tickId = undefined;
      player?.advance(time);
      updateButtons();
      scheduleTick();
    });
  }

  playButton.onclick = () => {
    player?.play(performance.now());
    updateButtons();
    scheduleTick();
  };
  pauseButton.onclick = () => {
    player?.pause();
    stopTick();
    updateButtons();
  };
  restartButton.onclick = () => {
    player?.restart(performance.now());
    updateButtons();
    scheduleTick();
  };
  followButton.onclick = () => {
    viewer.followPlaybackCamera();
    followButton.disabled = true;
  };
  scrubber.oninput = () => {
    player?.seek(scrubber.valueAsNumber);
    stopTick();
    updateButtons();
  };

  function clear() {
    stopTick();
    player = undefined;
    viewer.setPlaybackView(undefined);
    renderScene?.dispose();
    renderScene = undefined;
    panel.hidden = true;
  }

  function show(demo: IlluminateDemo, frames: DemoFrames) {
    const next = new Vim3DThreeScene();
    next.scene.background = new Color(0x050510);
    const lastFrame = frames.frames.length - 1;
    scrubber.max = String(lastFrame);
    let nextPlayer: DemoPlayer;
    try {
      nextPlayer = new DemoPlayer(frames, snapshot => {
        next.applyFrameSnapshot(snapshot);
        scrubber.value = String(snapshot.frame);
        frameLabel.value = `${snapshot.frame} / ${lastFrame}`;
      });
    } catch (error) {
      next.dispose();
      throw error;
    }
    const camera = next.getCamera(frames.camera);
    if (!camera) {
      next.dispose();
      throw new Error(`${demo.entry}: renderer could not find camera ${frames.camera}.`);
    }
    clear();
    renderScene = next;
    player = nextPlayer;
    followButton.disabled = true;
    viewer.setPlaybackView({ scene: next.scene, camera, onExplore: () => { followButton.disabled = false; } });
    panel.hidden = false;
    updateButtons();
  }

  return { show, clear };
}
