import { pickPane, type PixelPane, pixelPanes, renderPanes } from '@wavegrid/multiview';
import { BloomEffect, EffectComposer, EffectPass,RenderPass } from 'postprocessing';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import { type BeamFixture, DEFAULT_CONFIG, getBeamFixtures, type InstallationState, type TimeOfDay } from '../installation/BeamState';
import { LaserArray } from '../installation/LaserArray';
import { createTrussGrid } from '../installation/TrussGrid';
import { type CameraPreset, getCameraPresets, getSiteCameraPresets, getTabletPreset } from '../ui/CameraPresets';
import { DEFAULT_VIEW_LAYOUTS, type ViewLayouts } from '../ui/ViewLayouts';
import { createBenFigure, updateBenIPad } from './BenFigure';
import { createCityHall, updateCityHallLighting } from './CityHall';
import { createCivicBuildings } from './CivicBuildings';
import { createPlaza, createStreetLamps } from './Plaza';
import { createSceneModels } from './SceneModels';
import type { PreviewScene } from './SceneSource';
import { createHumanSilhouettes } from './Silhouettes';
import { createTrees } from './Trees';

const FT = 0.3048;
const TABLET_LAYER = 1;

export interface SceneOptions {
  container: HTMLElement;
  views?: ViewLayouts;
}

interface Rig {
  support: THREE.Group;
  setDevicePower?: ReturnType<typeof createSceneModels>['setDevicePower'];
  lasers: LaserArray;
  footprintFt: number;
  fixtures: BeamFixture[];
  bounds: THREE.Box3;
}

/**
 * Main 3D scene: Civic Center Plaza with the laser installation.
 */
export class CivicCenterScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly composer: EffectComposer;
  presets: CameraPreset[] = [];

  private rig: Rig;
  private activePreset: string | null | undefined;
  private split = true;
  private panes: PixelPane[] = [];
  private secondaryCameras = new Map<string, THREE.PerspectiveCamera>();
  private readonly orbitSurface: HTMLDivElement;
  private viewWidth = 0;
  private viewHeight = 0;
  private readonly resizeObserver: ResizeObserver;
  private civicBackdrop = new THREE.Group();
  private siteGround: THREE.Mesh;
  private cityHall: THREE.Group;
  private streetLamps: THREE.Group;
  private civicBuildings: THREE.Group;
  private fog: THREE.FogExp2;
  private ambientLight: THREE.AmbientLight;
  private sunLight: THREE.DirectionalLight;
  private animFrameId = 0;
  private debugGroup: THREE.Group | null = null;
  private ben: ReturnType<typeof createBenFigure>;

  constructor(private readonly options: SceneOptions) {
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
    options.container.appendChild(this.orbitSurface);
    this.controls = new OrbitControls(this.camera, this.orbitSurface);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.maxPolarAngle = Math.PI * 0.95;
    this.controls.addEventListener('start', () => { this.activePreset = null; });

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

    // Build scene elements
    // City Hall — positioned behind (negative Z) the installation, ~150 ft back
    this.cityHall = createCityHall('night');
    this.cityHall.position.set(0, 0, -150 * FT);
    this.civicBackdrop.add(this.cityHall);

    // Plaza
    const plaza = createPlaza();
    this.civicBackdrop.add(plaza);

    // Trees
    const trees = createTrees();
    this.civicBackdrop.add(trees);

    // Street lamps
    this.streetLamps = createStreetLamps('night');
    this.civicBackdrop.add(this.streetLamps);

    // Surrounding buildings
    this.civicBuildings = createCivicBuildings('night');
    this.civicBackdrop.add(this.civicBuildings);

    // Human silhouettes for scale
    const humans = createHumanSilhouettes(DEFAULT_CONFIG);
    this.civicBackdrop.add(humans);

    // Ben — figure holding iPad with 7×7 grid easter egg
    this.ben = createBenFigure(DEFAULT_CONFIG);
    this.scene.add(this.civicBackdrop);
    this.scene.add(this.ben.group);

    this.siteGround = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshStandardMaterial({ color: 0x7d858b, roughness: 0.9 })
    );
    this.siteGround.rotation.x = -Math.PI / 2;
    this.siteGround.receiveShadow = true;
    this.siteGround.visible = false;
    this.scene.add(this.siteGround);
    this.rig = this.createRig({ name: '', config: DEFAULT_CONFIG, nodes: [] });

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
    this.resizeViews();
    this.resizeObserver = new ResizeObserver(() => this.resizeViews());
    this.resizeObserver.observe(options.container);
  }

  get laserArray(): LaserArray {
    return this.rig.lasers;
  }

  setSplitView(split: boolean): void {
    this.split = split;
    this.resizeViews();
  }

  pickView(clientX: number, clientY: number) {
    const bounds = this.renderer.domElement.getBoundingClientRect();
    const hit = pickPane(this.panes, clientX - bounds.left, clientY - bounds.top);
    if (!hit) return;
    const camera = hit.pane.primary ? this.camera : this.secondaryCameras.get(hit.pane.id);
    if (camera) return { ...hit, camera };
  }

  private getPresets(aspect: number): CameraPreset[] {
    const presets = this.siteGround.visible
      ? getSiteCameraPresets(this.rig.bounds, aspect, this.camera.fov)
      : getCameraPresets(this.rig.footprintFt, this.ben.position);
    return [...presets, getTabletPreset(this.ben.ipadScreen, aspect, this.camera.fov)];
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
    this.orbitSurface.hidden = !primary;
    if (primary) {
      const rect = primary.rect;
      this.orbitSurface.style.inset = `${rect.y}px auto auto ${rect.x}px`;
      this.orbitSurface.style.width = `${rect.width}px`;
      this.orbitSurface.style.height = `${rect.height}px`;
      this.camera.aspect = rect.width / rect.height;
      this.camera.updateProjectionMatrix();
      this.presets = this.getPresets(this.camera.aspect);
      if (this.activePreset !== null) {
        const ref = this.activePreset ?? primary.cameraRef;
        this.aimPrimary(this.presets.find(p => p.ref === ref) ?? this.presets.find(p => p.ref === 'overview')!);
      }
      // Composer sizes its buffers from the renderer, so restore the full canvas below.
      this.composer.setSize(rect.width, rect.height, false);
    }

    for (const pane of this.panes) {
      if (pane.primary) continue;
      const aspect = pane.rect.width / pane.rect.height;
      const presets = this.getPresets(aspect);
      const preset = presets.find(p => p.ref === pane.cameraRef) ?? presets.find(p => p.ref === 'overview')!;
      const camera = new THREE.PerspectiveCamera(this.camera.fov, aspect, this.camera.near, this.camera.far);
      camera.position.copy(preset.position);
      camera.lookAt(preset.target);
      if (preset.ref === 'tablet') camera.layers.enable(TABLET_LAYER);
      this.secondaryCameras.set(pane.id, camera);
    }

    this.renderer.setSize(width, height);
  }

  private createRig({ config, nodes }: PreviewScene): Rig {
    const fixtures = getBeamFixtures(config);
    const models = config.fixtures ? createSceneModels(nodes) : undefined;
    const support = models?.group ?? createTrussGrid(config);
    const lasers = new LaserArray(config);
    this.scene.add(support, lasers.group);
    const bounds = new THREE.Box3().setFromObject(support);
    for (const { x, y, z } of fixtures) bounds.expandByPoint(new THREE.Vector3(x, y, z));
    return { support, setDevicePower: models?.setDevicePower, lasers, fixtures, bounds, footprintFt: config.footprintFt };
  }

  setProject(project: PreviewScene): void {
    const next = this.createRig(project);
    this.disposeRig();
    this.rig = next;
    const isGridDefault = !project.config.fixtures;
    this.civicBackdrop.visible = isGridDefault;
    this.siteGround.visible = !isGridDefault;
    this.ben.group.traverse(object => object.layers.set(isGridDefault ? 0 : TABLET_LAYER));
    if (!isGridDefault && !next.bounds.isEmpty()) {
      const center = next.bounds.getCenter(new THREE.Vector3());
      const { x, z } = next.bounds.getSize(new THREE.Vector3());
      this.siteGround.position.set(center.x, 0, center.z);
      const diameter = 2 * this.camera.far;
      this.siteGround.scale.set(diameter + x, diameter + z, 1);
    }
    this.activePreset = undefined;
    this.resizeViews();
    if (this.debugGroup) {
      this.toggleDebug();
      this.toggleDebug();
    }
  }

  private disposeRig(): void {
    this.rig.lasers.group.removeFromParent();
    this.rig.lasers.dispose();
    disposeModel(this.rig.support);
  }

  /**
   * Update beam visuals from installation state.
   */
  updateState(state: InstallationState, activeDevices?: ReadonlySet<string>): void {
    this.laserArray.update(state.beams, state.globalBrightness);
    this.rig.setDevicePower?.(activeDevices);
    if (this.fog.density !== state.haze * 0.008) {
      this.fog.density = state.haze * 0.008;
    }
    // Update Ben's iPad screen to mirror the beam colors
    updateBenIPad(this.ben.ipadScreen, state.beams);
  }

  /**
   * Switch time of day: adjusts sky, lighting, fog, building windows.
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

    // Update building windows
    updateCityHallLighting(this.cityHall, tod);

    // Rebuild street lamps and civic buildings with new lighting
    // (simpler than updating materials in place)
    this.civicBackdrop.remove(this.streetLamps);
    this.streetLamps = createStreetLamps(tod);
    this.civicBackdrop.add(this.streetLamps);

    this.civicBackdrop.remove(this.civicBuildings);
    this.civicBuildings = createCivicBuildings(tod);
    this.civicBackdrop.add(this.civicBuildings);

  }

  /**
   * Move to a camera preset.
   */
  goToPreset(ref: string): void {
    const preset = this.presets.find(preset => preset.ref === ref);
    if (!preset) return;
    this.activePreset = ref;
    this.aimPrimary(preset);
  }

  private aimPrimary(preset: CameraPreset): void {
    if (preset.ref === 'tablet') this.camera.layers.enable(TABLET_LAYER);
    else this.camera.layers.disable(TABLET_LAYER);
    this.camera.position.copy(preset.position);
    this.controls.target.copy(preset.target);
    this.controls.update();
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
      this.controls.update();
      if (!this.viewWidth || !this.viewHeight) return;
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
    this.resizeObserver.disconnect();
    this.stop();
    this.controls.dispose();
    this.orbitSurface.remove();
    this.disposeRig();
    this.siteGround.geometry.dispose();
    (this.siteGround.material as THREE.Material).dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

function disposeModel(group: THREE.Group): void {
  group.removeFromParent();
  const materials = new Set<THREE.Material>();
  group.traverse(object => {
    if (!(object instanceof THREE.Mesh || object instanceof THREE.Line)) return;
    object.geometry.dispose();
    for (const material of [object.material].flat()) materials.add(material);
  });
  for (const material of materials) material.dispose();
}
