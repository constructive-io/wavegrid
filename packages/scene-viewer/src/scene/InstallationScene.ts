import { type CameraRef, pickPane, type PixelPane, pixelPanes, renderPanes } from '@wavegrid/multiview';
import { BloomEffect, EffectComposer, EffectPass, RenderPass } from 'postprocessing';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import { type BeamFixture, createDefaultState, getBeamFixtures, type InstallationState, type TimeOfDay } from '../installation/BeamState';
import { LaserArray } from '../installation/LaserArray';
import { createTrussGrid } from '../installation/TrussGrid';
import { type CameraPreset, findCameraPreset, getCameraPresets, getSceneCameraPresets, getSiteCameraPresets, getTabletPreset, resolveCameraPreset } from '../ui/CameraPresets';
import { DEFAULT_VIEW_LAYOUTS, type ViewLayouts } from '../ui/ViewLayouts';
import { createBenFigure, updateBenIPad } from './BenFigure';
import { createSceneModels } from './SceneModels';
import type { PreviewScene } from './ScenePreview';
import { drawTabletScreen, type TabletScreen } from './TabletScreen';
import { TabletTap } from './TabletTap';

const DEFAULT_GROUND_COLOR = 0x7d858b;
const TABLET_LAYER = 1;
const DEFAULT_ORBIT = {
  floorY: 0,
  minDistanceRatio: 0.02,
  maxDistanceRatio: 1.25,
  dampingFactor: 0.18
};

export interface SceneOptions {
  container: HTMLElement;
  views?: ViewLayouts;
  pickTabletAction?: (u: number, v: number) => (() => void) | undefined;
  orbit?: Partial<typeof DEFAULT_ORBIT>;
}

interface Rig {
  support: THREE.Group;
  setDevicePower?: ReturnType<typeof createSceneModels>['setDevicePower'];
  lasers: LaserArray;
  fixtures: BeamFixture[];
  bounds: THREE.Box3;
}

export class InstallationScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly composer: EffectComposer;
  presets: CameraPreset[] = [];

  private rig: Rig;
  private activePreset: CameraRef | null | undefined;
  private split = true;
  private panes: PixelPane[] = [];
  private secondaryCameras = new Map<string, THREE.PerspectiveCamera>();
  private readonly orbitSurface: HTMLDivElement;
  private viewWidth = 0;
  private viewHeight = 0;
  private readonly resizeObserver: ResizeObserver;
  private ground: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private fog: THREE.FogExp2;
  private ambientLight: THREE.AmbientLight;
  private sunLight: THREE.DirectionalLight;
  private animFrameId = 0;
  private debugGroup: THREE.Group | null = null;
  private ben: ReturnType<typeof createBenFigure>;
  private project: PreviewScene;
  private playbackView?: { scene: THREE.Scene; camera: THREE.PerspectiveCamera; onExplore?: () => void };
  private playbackOrbit?: OrbitControls;
  private readonly explorationCamera = new THREE.PerspectiveCamera();
  private followingPlayback = true;
  private readonly orbitOptions: typeof DEFAULT_ORBIT;
  private readonly orbitTargetHeights = new WeakMap<OrbitControls, number>();
  private readonly tabletRaycaster = new THREE.Raycaster();
  private readonly tabletTap = new TabletTap();
  private readonly beamRaycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private previousTouchAction?: string;
  private disposed = false;

  constructor(private readonly options: SceneOptions, project: PreviewScene) {
    this.project = project;
    this.orbitOptions = { ...DEFAULT_ORBIT, ...options.orbit };
    // Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(options.container.clientWidth, options.container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    options.container.appendChild(this.renderer.domElement);

    // Scene
    this.scene = new THREE.Scene();

    // Fog
    this.fog = new THREE.FogExp2(0x050510, 0.003);
    this.scene.fog = this.fog;

    // Camera
    this.camera = new THREE.PerspectiveCamera(
      55,
      options.container.clientWidth / options.container.clientHeight,
      0.1,
      2000
    );
    // Camera position set after presets are built (see below)

    // Controls
    this.orbitSurface = document.createElement('div');
    this.orbitSurface.className = 'orbit-surface';
    this.orbitSurface.style.position = 'absolute';
    options.container.appendChild(this.orbitSurface);
    this.controls = new OrbitControls(this.camera, this.orbitSurface);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = this.orbitOptions.dampingFactor;
    this.controls.addEventListener('start', () => { this.activePreset = null; });
    this.controls.addEventListener('change', () => {
      if (this.activePreset === null) this.constrainOrbit(this.controls, this.camera);
    });

    // Lighting
    this.ambientLight = new THREE.AmbientLight(0x334466, 0.3);
    this.scene.add(this.ambientLight);

    this.sunLight = new THREE.DirectionalLight(0xffeedd, 0.5);
    this.sunLight.position.set(100, 200, 50);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.left = -100;
    this.sunLight.shadow.camera.right = 100;
    this.sunLight.shadow.camera.top = 100;
    this.sunLight.shadow.camera.bottom = -100;
    this.scene.add(this.sunLight);

    this.ben = createBenFigure(project.config);
    this.scene.add(this.ben.group);
    if (options.pickTabletAction) {
      this.previousTouchAction = options.container.style.touchAction;
      options.container.style.touchAction = 'none';
      options.container.addEventListener('pointerdown', this.startTabletTap, true);
      options.container.addEventListener('pointermove', this.moveTabletTap, true);
      options.container.addEventListener('pointerup', this.tapTablet, true);
      options.container.addEventListener('pointercancel', this.cancelTabletTap, true);
      options.container.addEventListener('pointerleave', this.cancelTabletTap);
    }

    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshStandardMaterial({ roughness: 0.9 })
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);
    this.rig = this.createRig(project);

    // Post-processing (bloom for laser glow)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    const bloom = new BloomEffect({
      intensity: 1.5,
      luminanceThreshold: 0.2,
      luminanceSmoothing: 0.3,
      mipmapBlur: true
    });
    this.composer.addPass(new EffectPass(this.camera, bloom));

    // Set initial night scene
    this.setTimeOfDay('night');

    // Handle resize
    this.updateSceneSettings();
    this.resizeObserver = new ResizeObserver(() => this.resizeViews());
    this.resizeObserver.observe(options.container);
  }

  private get laserArray(): LaserArray {
    return this.rig.lasers;
  }

  setSplitView(split: boolean): void {
    this.split = split;
    this.resizeViews();
  }

  setPlaybackView(view: typeof this.playbackView): void {
    this.playbackOrbit?.dispose();
    this.playbackOrbit = undefined;
    this.playbackView = view;
    this.controls.enabled = !view;
    this.orbitSurface.style.touchAction = 'none';
    this.followPlaybackCamera();
    this.layoutOrbitSurface(this.panes.find(pane => pane.primary));
    if (!view) return;

    const bounds = new THREE.Box3().setFromObject(view.scene);
    const camera = this.explorationCamera;
    const orbit = new OrbitControls(this.explorationCamera, this.orbitSurface);
    orbit.enableDamping = true;
    orbit.dampingFactor = this.orbitOptions.dampingFactor;
    let syncingOrbit = false;
    orbit.addEventListener('start', () => {
      if (!this.followingPlayback) return;
      syncingOrbit = true;
      orbit.enableDamping = false;
      orbit.update();
      const authored = view.camera;
      camera.position.copy(authored.position);
      camera.quaternion.copy(authored.quaternion);
      camera.fov = authored.fov;
      camera.near = authored.near;
      camera.far = authored.far;
      camera.aspect = authored.aspect;
      camera.updateProjectionMatrix();
      const forward = authored.getWorldDirection(new THREE.Vector3());
      const distance = Math.max(2, -camera.position.dot(forward));
      orbit.target.copy(camera.position).addScaledVector(forward, distance);
      this.syncOrbit(orbit, camera, bounds);
      orbit.enableDamping = true;
      syncingOrbit = false;
    });
    orbit.addEventListener('change', () => {
      if (syncingOrbit) return;
      this.constrainOrbit(orbit, camera);
      if (!this.followingPlayback) return;
      this.followingPlayback = false;
      view.onExplore?.();
    });
    this.playbackOrbit = orbit;
  }

  private syncOrbit(orbit: OrbitControls, camera: THREE.PerspectiveCamera, bounds: THREE.Box3): void {
    const diameter = bounds.getSize(new THREE.Vector3()).length() || 1;
    const distance = camera.position.distanceTo(orbit.target);
    orbit.minDistance = Math.min(diameter * this.orbitOptions.minDistanceRatio, distance);
    orbit.maxDistance = Math.max(diameter * this.orbitOptions.maxDistanceRatio, distance);
    orbit.maxPolarAngle = Math.PI;
    orbit.update();
    camera.updateMatrixWorld(true);
    this.limitPolarAngle(orbit, camera, true);
    this.orbitTargetHeights.set(orbit, orbit.target.y);
  }

  private limitPolarAngle(orbit: OrbitControls, camera: THREE.PerspectiveCamera, preservePose = false): void {
    const distance = camera.position.distanceTo(orbit.target);
    if (distance === 0) {
      orbit.maxPolarAngle = Math.PI / 2;
      return;
    }
    const polarAtHeight = (height: number) =>
      Math.acos(THREE.MathUtils.clamp((height - orbit.target.y) / distance, -1, 1));
    const floorAngle = polarAtHeight(this.orbitOptions.floorY);
    orbit.maxPolarAngle = preservePose ? Math.max(floorAngle, polarAtHeight(camera.position.y)) : floorAngle;
  }

  private constrainOrbit(orbit: OrbitControls, camera: THREE.PerspectiveCamera): void {
    if (camera.position.y < this.orbitOptions.floorY) {
      const previousTargetY = this.orbitTargetHeights.get(orbit) ?? orbit.target.y;
      const downwardPan = Math.max(0, previousTargetY - orbit.target.y);
      if (downwardPan > 0) {
        orbit.target.y += Math.min(downwardPan, this.orbitOptions.floorY - camera.position.y);
      }
      camera.position.y = this.orbitOptions.floorY;
      camera.lookAt(orbit.target);
      camera.updateMatrixWorld(true);
    }
    this.orbitTargetHeights.set(orbit, orbit.target.y);
    this.limitPolarAngle(orbit, camera);
  }

  followPlaybackCamera(): void {
    this.followingPlayback = true;
  }

  setBeamHeight(height: number): void {
    this.laserArray.setBeamHeight(height);
  }

  setBeamWidth(width: number): void {
    this.laserArray.setBeamWidth(width);
  }

  pickBeam(clientX: number, clientY: number): number | undefined {
    const view = this.pickView(clientX, clientY);
    if (!view) return;
    this.beamRaycaster.setFromCamera(this.pointer.set(view.x, view.y), view.camera);
    const [hit] = this.beamRaycaster.intersectObjects(this.laserArray.group.children, false);
    return hit?.object.userData.beamId;
  }

  private pickView(clientX: number, clientY: number) {
    if (this.playbackView) return;
    const bounds = this.renderer.domElement.getBoundingClientRect();
    const hit = pickPane(this.panes, clientX - bounds.left, clientY - bounds.top);
    if (!hit) return;
    const camera = hit.pane.primary ? this.camera : this.secondaryCameras.get(hit.pane.id);
    if (camera) return { ...hit, camera };
  }

  private readonly startTabletTap = (event: PointerEvent) => this.tabletTap.down(event, this.pickTabletAction);
  private readonly moveTabletTap = (event: PointerEvent) => this.tabletTap.move(event);
  private readonly cancelTabletTap = (event: PointerEvent) => this.tabletTap.cancel(event);

  private readonly tapTablet = (event: PointerEvent) => this.tabletTap.up(event);

  private readonly pickTabletAction = ({ clientX, clientY }: Pick<PointerEvent, 'clientX' | 'clientY'>) => {
    const view = this.pickView(clientX, clientY);
    if (!view) return;
    const { camera, x, y } = view;
    const raycaster = this.tabletRaycaster;
    camera.updateMatrixWorld();
    this.scene.updateMatrixWorld();
    raycaster.layers.mask = camera.layers.mask;
    raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
    const { ipadScreen, ipadBackScreen } = this.ben;
    const hit = raycaster.intersectObjects([ipadScreen, ipadBackScreen])[0];
    if (!hit?.uv) return;
    const hidden = raycaster.intersectObject(this.scene, true).some(other => {
      if (other.distance >= hit.distance || !(other.object instanceof THREE.Mesh)) return false;
      const materials = other.object.material;
      const material = Array.isArray(materials) ? materials[other.face?.materialIndex ?? 0] : materials;
      return other.object.visible && material?.visible && !material.transparent && material.depthWrite;
    });
    if (!hidden) return this.options.pickTabletAction?.(hit.uv.x, hit.uv.y);
  };

  private getPresets(aspect: number): CameraPreset[] {
    const { camera, config } = this.project;
    const presets = camera ? getSceneCameraPresets(camera)
      : config.fixtures ? getSiteCameraPresets(this.rig.bounds, aspect, this.camera.fov)
        : getCameraPresets(config.footprintFt, this.ben.position);
    const tablet = getTabletPreset(this.ben.ipadScreen, aspect, this.camera.fov);
    while (presets.some(p => p.ref === tablet.ref)) tablet.ref = `builtin:${tablet.ref}`;
    return [...presets, tablet];
  }

  private panePreset(pane: PixelPane, presets: CameraPreset[]): CameraPreset {
    if (!this.options.views) {
      if (pane.id === 'tablet') return presets.find(p => p.tablet)!;
      if (this.project.camera) return presets[0];
    }
    return resolveCameraPreset(presets, pane.cameraRef);
  }

  private resizeViews(): void {
    const { clientWidth: width, clientHeight: height } = this.options.container;
    if (!width || !height) return;
    this.viewWidth = width;
    this.viewHeight = height;
    const views = this.options.views ?? DEFAULT_VIEW_LAYOUTS;
    const layout = width >= height ? views.landscape : views.portrait ?? views.landscape;
    this.panes = pixelPanes(this.split ? layout : [
      { id: 'main', cameraRef: layout[0]?.cameraRef ?? 'overview', rect: { x: 0, y: 0, width: 1, height: 1 } }
    ], width, height);
    this.secondaryCameras.clear();
    const primary = this.panes.find(pane => pane.primary);
    this.layoutOrbitSurface(primary);
    if (primary) {
      const rect = primary.rect;
      this.camera.aspect = rect.width / rect.height;
      this.camera.updateProjectionMatrix();
      this.presets = this.getPresets(this.camera.aspect);
      if (this.activePreset !== null) {
        const preset = this.activePreset === undefined ? this.panePreset(primary, this.presets)
          : resolveCameraPreset(this.presets, this.activePreset);
        this.aimPrimary(preset);
      }
      // Composer sizes its buffers from the renderer, so restore the full canvas below.
      this.composer.setSize(rect.width, rect.height, false);
    }

    for (const pane of this.panes) {
      if (pane.primary) continue;
      const aspect = pane.rect.width / pane.rect.height;
      const presets = this.getPresets(aspect);
      const preset = this.panePreset(pane, presets);
      const camera = new THREE.PerspectiveCamera(this.camera.fov, aspect, this.camera.near, this.camera.far);
      camera.position.copy(preset.position);
      camera.lookAt(preset.target);
      if (preset.tablet) camera.layers.enable(TABLET_LAYER);
      this.secondaryCameras.set(pane.id, camera);
    }

    this.renderer.setSize(width, height);
  }

  private layoutOrbitSurface(primary: PixelPane | undefined): void {
    const rect = this.playbackView
      ? { x: 0, y: 0, width: this.viewWidth, height: this.viewHeight }
      : primary?.rect;
    this.orbitSurface.hidden = !rect;
    if (!rect) return;
    this.orbitSurface.style.inset = `${rect.y}px auto auto ${rect.x}px`;
    this.orbitSurface.style.width = `${rect.width}px`;
    this.orbitSurface.style.height = `${rect.height}px`;
  }

  private createRig({ config, nodes }: PreviewScene): Rig {
    const fixtures = getBeamFixtures(config);
    const models = config.fixtures ? createSceneModels(nodes) : undefined;
    const support = models?.group ?? createTrussGrid(config);
    const lasers = new LaserArray(config);
    this.scene.add(support, lasers.group);
    const bounds = new THREE.Box3().setFromObject(support);
    for (const { x, y, z } of fixtures) bounds.expandByPoint(new THREE.Vector3(x, y, z));
    return { support, setDevicePower: models?.setDevicePower, lasers, fixtures, bounds };
  }

  update(project: PreviewScene): void {
    const next = this.createRig(project);
    this.disposeRig();
    this.rig = next;
    this.project = project;
    this.updateSceneSettings();
    if (this.debugGroup) {
      this.toggleDebug();
      this.toggleDebug();
    }
    this.updateState(createDefaultState(project.config));
  }

  private updateSceneSettings(): void {
    const { config, environment } = this.project;
    this.ben.group.traverse(object => object.layers.set(config.fixtures ? TABLET_LAYER : 0));
    const center = this.rig.bounds.getCenter(new THREE.Vector3());
    const { x, z } = this.rig.bounds.getSize(new THREE.Vector3());
    this.ground.position.set(center.x, 0, center.z);
    const diameter = 2 * this.camera.far;
    this.ground.scale.set(diameter + x, diameter + z, 1);
    this.ground.material.color.setHex(environment?.groundColor ?? DEFAULT_GROUND_COLOR);
    this.activePreset = undefined;
    this.resizeViews();
  }

  private disposeRig(): void {
    this.rig.lasers.group.removeFromParent();
    this.rig.lasers.dispose();
    disposeModel(this.rig.support);
  }

  /**
   * Update beam visuals from installation state.
   */
  updateState(state: InstallationState, activeDevices?: ReadonlySet<string>, tablet?: TabletScreen): void {
    this.laserArray.update(state.beams, state.globalBrightness);
    this.rig.setDevicePower?.(activeDevices);
    if (this.fog.density !== state.haze * 0.008) {
      this.fog.density = state.haze * 0.008;
    }
    if (tablet) {
      drawTabletScreen(this.ben.ipadScreen, tablet);
      return;
    }
    const { layout } = this.project;
    const grid = layout?.topology === 'grid' && layout.cols > 0 && layout.rows > 0
      ? { columns: layout.cols, rows: layout.rows }
      : undefined;
    updateBenIPad(this.ben.ipadScreen, state.beams, grid);
  }

  /**
   * Switch time of day: adjusts sky, lighting and fog.
   */
  setTimeOfDay(tod: TimeOfDay): void {
    switch (tod) {
    case 'day':
      this.scene.background = new THREE.Color(0x87ceeb);
      this.ambientLight.intensity = 1.0;
      this.ambientLight.color.set(0xeeeeff);
      this.sunLight.intensity = 1.5;
      this.fog.density = 0.001;
      this.renderer.toneMappingExposure = 1.2;
      break;
    case 'dusk':
      this.scene.background = new THREE.Color(0x3a2a50);
      this.ambientLight.intensity = 0.4;
      this.ambientLight.color.set(0x886644);
      this.sunLight.intensity = 0.6;
      this.sunLight.color.set(0xff8844);
      this.sunLight.position.set(200, 30, 0);
      this.fog.density = 0.003;
      this.renderer.toneMappingExposure = 0.9;
      break;
    case 'night':
      this.scene.background = new THREE.Color(0x050510);
      this.ambientLight.intensity = 0.15;
      this.ambientLight.color.set(0x334466);
      this.sunLight.intensity = 0.1;
      this.sunLight.color.set(0x8888cc);
      this.sunLight.position.set(100, 200, 50);
      this.fog.density = 0.004;
      this.renderer.toneMappingExposure = 0.8;
      break;
    }
  }

  /**
   * Move to a camera preset.
   */
  goToPreset(ref: CameraRef): void {
    const preset = findCameraPreset(this.presets, ref);
    if (!preset) return;
    this.activePreset = ref;
    this.aimPrimary(preset);
  }

  private aimPrimary(preset: CameraPreset): void {
    if (preset.tablet) this.camera.layers.enable(TABLET_LAYER);
    else this.camera.layers.disable(TABLET_LAYER);
    this.controls.enableDamping = false;
    this.controls.update();
    this.camera.position.copy(preset.position);
    this.controls.target.copy(preset.target);
    this.syncOrbit(this.controls, this.camera, this.rig.bounds);
    this.controls.enableDamping = true;
  }

  /**
   * Toggle debug overlay: beam IDs, row/col labels, footprint dimensions.
   */
  toggleDebug(): void {
    if (this.debugGroup) {
      disposeModel(this.debugGroup);
      this.debugGroup = null;
      return;
    }
    if (this.rig.bounds.isEmpty()) return;

    this.debugGroup = new THREE.Group();
    this.debugGroup.name = 'DebugOverlay';

    // Footprint outline
    const { min, max } = this.rig.bounds;
    const footprintGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(min.x - 1, 0.1, min.z - 1),
      new THREE.Vector3(max.x + 1, 0.1, min.z - 1),
      new THREE.Vector3(max.x + 1, 0.1, max.z + 1),
      new THREE.Vector3(min.x - 1, 0.1, max.z + 1),
      new THREE.Vector3(min.x - 1, 0.1, min.z - 1)
    ]);
    const footprintLine = new THREE.Line(
      footprintGeo,
      new THREE.LineBasicMaterial({ color: 0xff4444 })
    );
    this.debugGroup.add(footprintLine);

    // Beam position markers
    for (const { x, y, z } of this.rig.fixtures) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.3, 0.4, 16),
        new THREE.MeshBasicMaterial({ color: 0xff4444, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, y + 0.2, z);
      this.debugGroup.add(ring);
    }

    this.scene.add(this.debugGroup);
  }

  /**
   * Start the render loop.
   */
  start(): void {
    if (this.animFrameId) return;
    const animate = () => {
      this.animFrameId = requestAnimationFrame(animate);
      if (!this.viewWidth || !this.viewHeight) return;
      if (this.playbackView) {
        const camera = this.followingPlayback ? this.playbackView.camera : this.explorationCamera;
        if (!this.followingPlayback) this.playbackOrbit?.update();
        const aspect = this.viewWidth / this.viewHeight;
        if (camera.aspect !== aspect) {
          camera.aspect = aspect;
          camera.updateProjectionMatrix();
        }
        this.renderer.render(this.playbackView.scene, camera);
        return;
      }
      this.controls.update();
      renderPanes(this.renderer, this.panes, this.viewWidth, this.viewHeight, pane => {
        if (pane.primary) this.composer.render();
        else {
          const camera = this.secondaryCameras.get(pane.id);
          if (camera) this.renderer.render(this.scene, camera);
        }
      });
    };
    animate();
  }

  /**
   * Stop the render loop.
   */
  stop(): void {
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = 0;
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.resizeObserver.disconnect();
    if (this.options.pickTabletAction) {
      this.options.container.removeEventListener('pointerdown', this.startTabletTap, true);
      this.options.container.removeEventListener('pointermove', this.moveTabletTap, true);
      this.options.container.removeEventListener('pointerup', this.tapTablet, true);
      this.options.container.removeEventListener('pointercancel', this.cancelTabletTap, true);
      this.options.container.removeEventListener('pointerleave', this.cancelTabletTap);
      this.options.container.style.touchAction = this.previousTouchAction ?? '';
    }
    this.stop();
    this.playbackOrbit?.dispose();
    this.controls.dispose();
    this.orbitSurface.remove();
    this.disposeRig();
    if (this.debugGroup) disposeModel(this.debugGroup);
    disposeModel(this.ben.group);
    this.ben.texture.dispose();
    this.sunLight.shadow.dispose();
    this.ground.geometry.dispose();
    this.ground.material.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}

function disposeModel(group: THREE.Group): void {
  group.removeFromParent();
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  group.traverse(object => {
    if (!(object instanceof THREE.Mesh || object instanceof THREE.Line)) return;
    geometries.add(object.geometry);
    for (const material of [object.material].flat()) materials.add(material);
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
}
