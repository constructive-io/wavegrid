import * as THREE from 'three';

import { type BeamFixture, type BeamState, FT, getBeamFixtures, type InstallationConfig } from './BeamState';

/**
 * Laser beam array rendered as glowing cylinders with additive blending.
 * Each beam has:
 *  - A volumetric cylinder (additive, transparent)
 *  - A core bright line (higher intensity)
 *  - A source glow sphere at the fixture
 *  - A small fixture box on the truss
 */
export class LaserArray {
  readonly group = new THREE.Group();
  private beamMeshes: (THREE.Mesh | undefined)[] = [];
  private coreMeshes: (THREE.Mesh | undefined)[] = [];
  private glowMeshes: THREE.Mesh[] = [];
  private fixtures: BeamFixture[];
  private baseBeamHeight: number;
  private beamHeight: number;
  private beamWidth = 1;

  constructor(config: InstallationConfig) {
    this.fixtures = getBeamFixtures(config);
    this.group.name = 'LaserArray';
    this.baseBeamHeight = this.beamHeight = config.beamHeightFt * FT;
    if (this.fixtures.length) this.buildBeams();
  }

  private buildBeams(): void {
    // Shared geometries (instanced later if perf needed)
    const beamGeo = new THREE.CylinderGeometry(0.06, 0.06, this.beamHeight, 8, 1, true);
    const coreGeo = new THREE.CylinderGeometry(0.015, 0.015, this.beamHeight, 4, 1, true);
    const glowGeo = new THREE.SphereGeometry(0.15, 8, 6);
    const fixtureGeo = new THREE.BoxGeometry(0.2, 0.12, 0.2);

    const fixtureMat = new THREE.MeshStandardMaterial({
      color: 0x222222,
      metalness: 0.8,
      roughness: 0.3
    });
    const beamMesh = (geometry: THREE.BufferGeometry, opacity: number, side: THREE.Side = THREE.FrontSide) =>
      new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity, blending: THREE.AdditiveBlending, side, depthWrite: false
      }));

    for (const [id, source] of this.fixtures.entries()) {
      const { x, y, z, kind, direction } = source;
      const projector = kind === 'projector';
      if (!projector) {
        const beam = beamMesh(beamGeo, 0.12, THREE.DoubleSide);
        const core = beamMesh(coreGeo, 0.5);
        for (const mesh of [beam, core]) {
          if (direction) mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...direction));
          this.positionBeam(mesh, source);
          mesh.userData.beamId = id;
          this.group.add(mesh);
        }
        this.beamMeshes[id] = beam;
        this.coreMeshes[id] = core;
      }

      const glow = beamMesh(projector ? fixtureGeo : glowGeo, 0.6);
      glow.position.set(x, y + 0.1, z);
      this.group.add(glow);
      this.glowMeshes.push(glow);

      // Fixture box
      const fixture = new THREE.Mesh(fixtureGeo, fixtureMat);
      fixture.position.set(x, y - 0.06, z);
      fixture.castShadow = true;
      this.group.add(fixture);
      for (const mesh of [glow, fixture]) mesh.userData.beamId = id;
    }
    if (!this.beamMeshes.length) {
      beamGeo.dispose();
      coreGeo.dispose();
      glowGeo.dispose();
    }
  }

  private positionBeam(mesh: THREE.Mesh, { x, y, z, direction }: BeamFixture): void {
    const [dx, dy, dz] = direction ?? [0, 1, 0];
    const halfLength = this.beamHeight / 2;
    mesh.position.set(x + dx * halfLength, y + dy * halfLength, z + dz * halfLength);
  }

  /**
   * Update beam visuals from current beam state.
   */
  update(beams: BeamState[], globalBrightness: number): void {
    for (let i = 0; i < beams.length && i < this.glowMeshes.length; i++) {
      const b = beams[i];
      const brightness = b.intensity * globalBrightness;
      const color = new THREE.Color(b.color[0], b.color[1], b.color[2]);

      const beam = this.beamMeshes[i];
      const core = this.coreMeshes[i];
      if (beam && core) {
        const beamMat = beam.material as THREE.MeshBasicMaterial;
        beamMat.color.copy(color);
        beamMat.opacity = b.enabled ? 0.08 + brightness * 0.15 : 0;

        const coreMat = core.material as THREE.MeshBasicMaterial;
        coreMat.color.copy(color);
        coreMat.opacity = b.enabled ? 0.3 + brightness * 0.5 : 0;
      }

      const glowMat = this.glowMeshes[i].material as THREE.MeshBasicMaterial;
      glowMat.color.copy(color);
      glowMat.opacity = b.enabled ? 0.4 + brightness * 0.4 : 0;

      // Scale beam width
      const s = this.beamWidth * b.width * (0.5 + brightness * 0.5);
      const heightScale = this.beamHeight / this.baseBeamHeight;
      beam?.scale.set(s, heightScale, s);
      core?.scale.set(s, heightScale, s);
      this.glowMeshes[i].scale.set(s * 2, s * 2, s * 2);
    }
  }

  /**
   * Update beam height (visual length).
   */
  setBeamHeight(heightFt: number): void {
    this.beamHeight = heightFt * FT;
    for (let i = 0; i < this.beamMeshes.length; i++) {
      const scale = this.beamHeight / this.baseBeamHeight;
      for (const mesh of [this.beamMeshes[i], this.coreMeshes[i]]) {
        if (!mesh) continue;
        mesh.scale.y = scale;
        this.positionBeam(mesh, this.fixtures[i]);
      }
    }
  }

  /**
   * Update beam width globally.
   */
  setBeamWidth(width: number): void {
    this.beamWidth = width;
  }

  dispose(): void {
    this.group.traverse(child => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (child.material instanceof THREE.Material) child.material.dispose();
      }
    });
  }
}
