import { type CalibrationEmitter, type CameraFrame, type CameraSource, type Roi } from './camera';
import { clamp, linearToSrgb, type Rgb } from './color';

export interface SimulatedFixture {
  id: string;
  roi: Roi;
  efficiency: Rgb;
  /** Drive-to-light exponents; 1 means linear. */
  gamma?: Rgb;
}

export interface SimulatedScene {
  width: number;
  height: number;
  fixtures: readonly SimulatedFixture[];
  ambient?: Rgb;
  /** Linear sensor RGB recorded for unit light from each primary. */
  cameraPrimaries?: readonly [Rgb, Rgb, Rgb];
  /** Maximum independent per-channel noise in linear RGB. */
  noise?: number;
  seed?: number;
}

const IDENTITY = [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const;

export class SimulatedCamera implements CameraSource, CalibrationEmitter {
  readonly kind = 'simulated';
  private drives = new Map<string, Rgb>();
  private state: number;

  constructor(private readonly scene: SimulatedScene) {
    this.state = (scene.seed ?? 1) >>> 0 || 1;
  }

  async show(fixtureId: string, drive: Rgb): Promise<void> {
    if (!this.scene.fixtures.some(fixture => fixture.id === fixtureId)) {
      throw new Error(`Unknown simulated fixture: ${fixtureId}`);
    }
    this.drives = new Map([[fixtureId, drive]]);
  }

  async blank(): Promise<void> {
    this.drives.clear();
  }

  async capture(): Promise<CameraFrame> {
    return this.renderScene(this.drives);
  }

  /** Render a composite preview without changing the simulated emitter state. */
  renderScene(drives: ReadonlyMap<string, Rgb>): CameraFrame {
    const { width, height, fixtures, ambient = [0.025, 0.022, 0.02], noise = 0.001,
      cameraPrimaries = IDENTITY } = this.scene;
    const light = new Float64Array(width * height * 3);
    for (const { id, roi, efficiency, gamma = [1, 1, 1] } of fixtures) {
      const drive = drives.get(id);
      if (!drive) continue;
      const response = drive.map((value, c) => clamp(value) ** gamma[c] * efficiency[c]);
      const sensor = ambient.map((_, c) => response.reduce((sum, v, i) => sum + v * cameraPrimaries[i][c], 0));
      for (let y = Math.max(0, roi.y); y < Math.min(height, roi.y + roi.height); y++) {
        for (let x = Math.max(0, roi.x); x < Math.min(width, roi.x + roi.width); x++) {
          const i = (y * width + x) * 3;
          for (let c = 0; c < 3; c++) light[i + c] += sensor[c];
        }
      }
    }
    const pixels = new Uint8Array(light.length);
    for (let i = 0; i < light.length; i++) {
      this.state ^= this.state << 13;
      this.state ^= this.state >>> 17;
      this.state ^= this.state << 5;
      const jitter = (2 * (this.state >>> 0) / 0x100000000 - 1) * noise;
      pixels[i] = Math.round(255 * linearToSrgb(clamp(light[i] + ambient[i % 3] + jitter)));
    }
    return { width, height, pixels };
  }
}

export const DEMO_FIXTURES: readonly SimulatedFixture[] = [
  { id: 'projector-1', roi: { x: 9, y: 13, width: 16, height: 15 }, efficiency: [0.75, 0.42, 0.67], gamma: [1.1, 1, 1.25] },
  { id: 'projector-2', roi: { x: 35, y: 8, width: 16, height: 15 }, efficiency: [0.49, 0.78, 0.56], gamma: [1, 1.15, 1] },
  { id: 'projector-3', roi: { x: 62, y: 16, width: 16, height: 15 }, efficiency: [0.57, 0.64, 0.80], gamma: [1.17, 1.25, 1] }
];

export function createDemoCamera(): SimulatedCamera {
  return new SimulatedCamera({
    width: 87,
    height: 42,
    fixtures: DEMO_FIXTURES,
    cameraPrimaries: [[0.92, 0.025, 0.015], [0.045, 0.94, 0.03], [0.015, 0.025, 0.90]]
  });
}
