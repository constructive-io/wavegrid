import type { CameraRef } from '@wavegrid/multiview';
import type { SceneView } from '@wavegrid/scene';
import * as THREE from 'three';

const FT = 0.3048;

export interface CameraPreset {
  ref: string;
  name: string;
  position: THREE.Vector3;
  target: THREE.Vector3;
  tablet?: true;
}

export function getPresetPolarLimit({ position, target }: Omit<CameraPreset, 'ref'>): number {
  const offset = new THREE.Vector3().subVectors(position, target);
  return Math.max(Math.PI * 0.95, new THREE.Spherical().setFromVector3(offset).phi);
}

export function getSceneCameraPresets(views: SceneView[]): CameraPreset[] {
  return views.map(({ name, position, target }) => ({
    ref: name, name, position: new THREE.Vector3(...position), target: new THREE.Vector3(...target)
  }));
}

export function findCameraPreset(presets: CameraPreset[], ref: CameraRef): CameraPreset | undefined {
  return typeof ref === 'number' ? presets[ref] : presets.find(p => p.ref === ref);
}

export function resolveCameraPreset(presets: CameraPreset[], ref: CameraRef): CameraPreset {
  return findCameraPreset(presets, ref) ?? presets.find(p => p.ref === 'overview') ?? presets[0];
}

export function getSiteCameraPresets(bounds: THREE.Box3, aspect: number, fov: number): CameraPreset[] {
  if (bounds.isEmpty()) bounds = new THREE.Box3(new THREE.Vector3(), new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const verticalSlope = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * 0.9;
  const horizontalSlope = verticalSlope * aspect;

  function fit(ref: string, name: string, backwards: THREE.Vector3, target = center): CameraPreset {
    backwards.normalize();
    const right = new THREE.Vector3(0, 1, 0).cross(backwards).normalize();
    const up = backwards.clone().cross(right);
    let distance = 1;
    const corner = new THREE.Vector3();
    for (const x of [bounds.min.x, bounds.max.x]) {
      for (const y of [bounds.min.y, bounds.max.y]) {
        for (const z of [bounds.min.z, bounds.max.z]) {
          corner.set(x, y, z).sub(target);
          const depth = corner.dot(backwards);
          distance = Math.max(distance, depth + Math.max(
            1, Math.abs(corner.dot(right)) / horizontalSlope,
            Math.abs(corner.dot(up)) / verticalSlope
          ));
        }
      }
    }
    return { ref, name, target, position: target.clone().addScaledVector(backwards, distance) };
  }

  return [
    fit('overview', 'Site overview', new THREE.Vector3(-0.82, 0.56, 0.27)),
    fit('top', 'Aerial top-down', new THREE.Vector3(-0.0001, 1, 0)),
    fit('plaza', 'Plaza level', new THREE.Vector3(-0.36, 0, 0.34), new THREE.Vector3(center.x, 1.7, center.z))
  ];
}

export function getTabletPreset(screen: THREE.Mesh, aspect: number, fov: number): CameraPreset {
  if (!screen.geometry.boundingBox) screen.geometry.computeBoundingBox();
  const size = screen.geometry.boundingBox!.getSize(new THREE.Vector3());
  const slope = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const distance = Math.max(0.16, Math.max(size.x / aspect, size.y) * 0.65 / slope);
  const target = screen.getWorldPosition(new THREE.Vector3());
  const backwards = new THREE.Vector3(0, 0, 1).applyQuaternion(screen.getWorldQuaternion(new THREE.Quaternion()));
  return { ref: 'tablet', name: 'Ben’s iPad', target, position: target.clone().addScaledVector(backwards, distance), tablet: true };
}

/**
 * Camera presets for key viewpoints around the installation.
 * `benPosition` is optional — when provided, adds Ben-centered presets.
 */
export function getCameraPresets(
  footprintFt: number,
  benPosition?: THREE.Vector3
): CameraPreset[] {
  const half = (footprintFt / 2) * FT;

  const presets: CameraPreset[] = [
    {
      ref: 'under-beams',
      name: 'Under the beams',
      position: new THREE.Vector3(0, 1.7, 0),
      target: new THREE.Vector3(0, 100, 0)
    },
    {
      ref: 'civic-axis',
      name: 'Front view',
      position: new THREE.Vector3(0, 6 * FT, -120 * FT),
      target: new THREE.Vector3(0, 14 * FT, 0)
    },
    {
      ref: 'reverse',
      name: 'Reverse view',
      position: new THREE.Vector3(0, 6 * FT, 80 * FT),
      target: new THREE.Vector3(0, 20 * FT, -60 * FT)
    },
    {
      ref: 'top',
      name: 'Aerial top-down',
      position: new THREE.Vector3(0, 200 * FT, 0),
      target: new THREE.Vector3(0, 0, 0)
    },
    {
      ref: 'overview',
      name: 'Drone oblique',
      position: new THREE.Vector3(120 * FT, 100 * FT, 120 * FT),
      target: new THREE.Vector3(0, 14 * FT, 0)
    },
    {
      ref: 'fixtures',
      name: 'Close-up fixtures',
      position: new THREE.Vector3(half * 0.5, 12 * FT, half + 5 * FT),
      target: new THREE.Vector3(0, 14 * FT, 0)
    },
    {
      ref: 'skyline',
      name: 'Skyline view',
      position: new THREE.Vector3(400 * FT, 50 * FT, 300 * FT),
      target: new THREE.Vector3(0, 50 * FT, 0)
    }
  ];

  if (benPosition) {
    const bx = benPosition.x;
    const bz = benPosition.z;
    const eyeH = 5.3 * FT;

    // Orbit around Ben
    presets.push({
      ref: 'ben',
      name: 'Ben (builder)',
      position: new THREE.Vector3(bx + 8 * FT, eyeH + 2 * FT, bz + 6 * FT),
      target: new THREE.Vector3(bx, eyeH, bz)
    });

    // Over-the-shoulder: camera behind Ben, looking past his iPad at the rig
    presets.push({
      ref: 'over-shoulder',
      name: 'Over Ben\u2019s shoulder',
      position: new THREE.Vector3(bx + 1.5 * FT, eyeH + 0.5 * FT, bz + 3 * FT),
      target: new THREE.Vector3(0, 14 * FT, 0)
    });
  }

  return presets;
}
