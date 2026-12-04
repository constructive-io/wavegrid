import { BloomEffect, EffectComposer, EffectPass, RenderPass } from 'postprocessing';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import { type BeamFixture, getBeamFixtures, type InstallationState, type TimeOfDay } from '../installation/BeamState';
import { LaserArray } from '../installation/LaserArray';
import { createTrussGrid } from '../installation/TrussGrid';
import { type CameraPreset, getCameraPresets, getPresetPolarLimit, getSiteCameraPresets } from '../ui/CameraPresets';
import { createBenFigure, updateBenIPad } from './BenFigure';
import { createSceneModels } from './SceneModels';
import type { PreviewScene } from './SceneSource';

const DEFAULT_GROUND_COLOR = 0x7d858b;

export interface SceneOptions {
  container: HTMLElement;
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
  private activePreset?: number;
  private readonly resizeObserver: ResizeObserver;
  private ground: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private fog: THREE.FogExp2;
  private ambientLight: THREE.AmbientLight;
  private sunLight: THREE.DirectionalLight;
  private animFrameId = 0;
  private debugGroup: THREE.Group | null = null;
  private ben: ReturnType<typeof createBenFigure>;
  private project: PreviewScene;

  constructor(options: SceneOptions, project: PreviewScene) {
    this.project = project;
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
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.addEventListener('start', () => { this.activePreset = undefined; });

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

    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshStandardMaterial({ roughness: 0.9 })
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);
    this.rig = this.createRig(project);
    this.updateSceneSettings();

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
    this.resizeObserver = new ResizeObserver(() => {
      const w = options.container.clientWidth;
      const h = options.container.clientHeight;
      if (!w || !h) return;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.composer.setSize(w, h);
      if (!this.project.camera && this.project.config.fixtures) {
        this.presets = getSiteCameraPresets(this.rig.bounds, this.camera.aspect, this.camera.fov);
        if (this.activePreset !== undefined) this.goToPreset(this.activePreset);
      }
    });
    this.resizeObserver.observe(options.container);
  }

  get laserArray(): LaserArray {
    return this.rig.lasers;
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

  setProject(project: PreviewScene): void {
    const next = this.createRig(project);
    this.disposeRig();
    this.rig = next;
    this.project = project;
    this.updateSceneSettings();
    if (this.debugGroup) {
      this.toggleDebug();
      this.toggleDebug();
    }
  }

  private updateSceneSettings(): void {
    const { camera, config, environment } = this.project;
    this.ben.group.visible = !config.fixtures;
    const center = this.rig.bounds.getCenter(new THREE.Vector3());
    const { x, z } = this.rig.bounds.getSize(new THREE.Vector3());
    this.ground.position.set(center.x, 0, center.z);
    const diameter = 2 * this.camera.far;
    this.ground.scale.set(diameter + x, diameter + z, 1);
    this.ground.material.color.setHex(environment?.groundColor ?? DEFAULT_GROUND_COLOR);
    this.presets = camera ? camera.map(({ name, position, target }) => ({
      name, position: new THREE.Vector3(...position), target: new THREE.Vector3(...target)
    })) : config.fixtures
      ? getSiteCameraPresets(this.rig.bounds, this.camera.aspect, this.camera.fov)
      : getCameraPresets(config.footprintFt, this.ben.position);
    this.goToPreset(camera || config.fixtures ? 0 : 4);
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
    if (this.ben.group.visible) {
      updateBenIPad(this.ben.ipadScreen, state.beams);
    }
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
  goToPreset(index: number): void {
    const preset = this.presets[index];
    if (!preset) return;
    this.activePreset = index;
    this.controls.maxPolarAngle = getPresetPolarLimit(preset);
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
    const animate = () => {
      this.animFrameId = requestAnimationFrame(animate);
      this.controls.update();
      this.composer.render();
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
    this.disposeRig();
    this.ground.geometry.dispose();
    this.ground.material.dispose();
    this.renderer.dispose();
    this.composer.dispose();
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
