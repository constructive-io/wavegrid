import { CORE_LIBRARY } from '@constructive-3d/core';
import { check, expand, type ExpandedLine, findCommand, type ParseOptions, type Problem } from '@constructive-3d/parser';
import { type ParsedSceneContent, type ParsedSceneFile, parseSceneContent, parseSceneFile, type SceneFileV1, type SceneNode, type SceneView, type Vector3 } from '@wavegrid/scene';

export type { AimForClearance, AimForClearanceInput, AimForClearanceResult, ResolvedFixtureAim, ResolveFixtureAimOptions } from './fixture-aim';
export { resolveFixtureAim } from './fixture-aim';

type Basis = [Vector3, Vector3, Vector3];
type Mesh = NonNullable<SceneNode['mesh']>;
interface Geometry {
  kind: 'geometry';
  node: SceneNode;
  basis: Basis;
  parent?: Geometry;
  material?: SceneNode;
}
interface Camera {
  kind: 'camera';
  view: SceneView;
  authored: boolean;
}
type Entity = Camera | Geometry;
const DEFAULT_MAX_INSTANTIATED_NODES = 2048;

function decode(word: string): string {
  return new TextDecoder().decode(Uint8Array.from(word, byte => byte.charCodeAt(0)));
}

function diagnostic({ file, line, message }: Problem): string {
  return `${decode(file)}:${line}: ${decode(message)}`;
}

function newCamera(name: string): Camera {
  return { kind: 'camera', view: { name, position: [-16, 10, -16], target: [0, 1, 0] }, authored: false };
}

function newGeometry(shape?: Mesh['shape'], position?: Vector3): Geometry {
  const material = shape ? { position, mesh: { shape, color: 0xcccccc, doubleSided: shape.kind === 'ring' } } : undefined;
  return {
    kind: 'geometry', basis: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], material,
    node: { position: [0, 0, 0], scale: [1, 1, 1], children: material ? [material] : [] }
  };
}

function add(a: Vector3, b: Vector3): Vector3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function rotate(basis: Basis, degrees: number, axis: Vector3): Basis {
  const length = Math.hypot(...axis);
  if (!length) throw new Error('rotate needs a nonzero axis.');
  const [x, y, z] = axis.map(n => n / length);
  const angle = degrees * (Math.PI / 180);
  const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  function turn([a, b, d]: Vector3): Vector3 {
    const dot = x * a + y * b + z * d;
    return [
      c * a + s * (y * d - z * b) + t * dot * x,
      c * b + s * (z * a - x * d) + t * dot * y,
      c * d + s * (x * b - y * a) + t * dot * z
    ];
  }
  return [turn(basis[0]), turn(basis[1]), turn(basis[2])];
}

function euler([x, y, z]: Basis): Vector3 {
  const pitch = Math.asin(Math.max(-1, Math.min(1, z[0])));
  return Math.abs(z[0]) < 1 - 1e-12
    ? [Math.atan2(-z[1], z[2]), pitch, Math.atan2(-y[0], x[0])]
    : [Math.atan2(y[2], y[1]), pitch, 0];
}

function ring(args: string[]): Geometry {
  if (args.length > 4) throw new Error('Unsupported ring arguments.');
  const [x = 10, second = 32, third, thickness] = args.map(Number);
  const elliptical = third !== undefined;
  const y = elliptical ? second : x;
  const segments = elliptical ? third : second;
  const halfWidth = thickness === undefined ? 0.5 : thickness * 2;
  if (!Number.isFinite(x) || !Number.isFinite(halfWidth) || halfWidth <= 0 || x <= halfWidth) {
    throw new Error('Ring radii must be finite, positive and increasing.');
  }
  if (x !== y) throw new Error('Elliptical rings are not supported.');
  if (!Number.isInteger(segments) || segments < 3 || segments > 256) throw new Error('Ring segments must be 3–256.');
  return newGeometry({ kind: 'ring', innerRadius: x - halfWidth, outerRadius: x + halfWidth });
}

export interface C3dSceneOptions extends ParseOptions {
  metadata?: Pick<SceneFileV1, 'name' | 'layout' | 'environment'>;
  maxInstantiatedNodes?: number;
}

function enforceNodeBudget(path: string, roots: SceneNode[], limit: number): void {
  let count = roots.length;
  const checkCount = () => {
    if (count > limit) {
      throw new Error(`${decode(path)}: Constructive 3D scene exceeds the limit of ${limit} instantiated nodes.`);
    }
  };
  checkCount();
  const pending = [...roots];
  while (pending.length) {
    const { children = [] } = pending.pop()!;
    count += children.length;
    checkCount();
    for (const child of children) pending.push(child);
  }
}

export function parseC3dScene(path: string, options: C3dSceneOptions & { metadata: NonNullable<C3dSceneOptions['metadata']> }): ParsedSceneFile;
export function parseC3dScene(path: string, options: C3dSceneOptions): ParsedSceneContent | ParsedSceneFile;
export function parseC3dScene(path: string, {
  readFile, metadata, maxInstantiatedNodes = DEFAULT_MAX_INSTANTIATED_NODES
}: C3dSceneOptions): ParsedSceneContent | ParsedSceneFile {
  if (!Number.isSafeInteger(maxInstantiatedNodes) || maxInstantiatedNodes < 1) {
    throw new Error('maxInstantiatedNodes must be a positive safe integer.');
  }
  const options = { readFile, expandDirectives: true, reservedCommands: ['parent'] };
  const problems = check(path, options).filter(({ message }) => message !== "'parent' is not a command");
  if (problems.length) throw new Error(problems.map(diagnostic).join('\n'));
  const { lines, problems: expansionProblems } = expand(path, options);
  if (expansionProblems.length) throw new Error(expansionProblems.map(diagnostic).join('\n'));

  const initial = newCamera('Cam0');
  let active = initial;
  let current: Entity | undefined;
  const cameras = [initial];
  const geometry: Geometry[] = [];
  let geometrySequence = 0;
  const names = new Map<string, Entity>([['Cam0', initial]]);
  const explicitlyNamed = new Set<Entity>();
  const parenting: { childName: string; parentName: string; source: ExpandedLine }[] = [];

  function requireCurrent<T extends Entity['kind']>(kind: T): Extract<Entity, { kind: T }> {
    if (current?.kind !== kind) throw new Error(`Select a ${kind} first.`);
    return current as Extract<Entity, { kind: T }>;
  }

  function find(name: string): Entity {
    const entity = names.get(name.startsWith('/obj/') ? name.slice('/obj/'.length) : name);
    if (!entity) throw new Error(`Unknown object "${name}".`);
    return entity;
  }

  function execute(source: ExpandedLine): void {
    const [command, ...args] = source.words.map(decode);
    const unsupported = () => new Error(`Unsupported Constructive 3D construct: ${command}${args.length ? ' ' + args[0] : ''}.`);
    function numbers(): number[] {
      const result = args.map(Number);
      if (!result.every(Number.isFinite)) throw new Error('Expected finite decimal numbers.');
      return result;
    }
    function vector(): Vector3 {
      const [x, y, z] = numbers();
      return [x, y, z];
    }
    switch (findCommand(command)?.name ?? command) {
    case 'strict':
      return;
    case 'use':
      if (args.length === 1 && args[0] === CORE_LIBRARY) return;
      throw unsupported();
    case 'add': {
      if (args[0] === 'cam' || args[0] === 'camera') {
        let cameraSequence = 0;
        while (names.has(`Cam${cameraSequence}`)) cameraSequence++;
        current = newCamera(`Cam${cameraSequence}`);
        active = current;
        names.set(current.view.name, current);
        cameras.push(current);
        return;
      }
      if (args[0] === 'cube') current = newGeometry({ kind: 'box', size: [10, 10, 10] }, [5, 5, 5]);
      else if (args[0] === 'geo') current = newGeometry();
      else if (args[0] === 'ring') current = ring(args.slice(1));
      else throw unsupported();
      let name: string;
      do name = `geo${++geometrySequence}`; while (names.has(name));
      current.node.name = name;
      names.set(name, current);
      geometry.push(current);
      return;
    }
    case 's':
      current = find(args[0]);
      return;
    case 'name': {
      if (!current) throw new Error('Select an object first.');
      const [name] = args;
      if (names.has(name) && names.get(name) !== current) throw new Error(`Duplicate object name "${name}".`);
      if (current.kind === 'camera') {
        names.delete(current.view.name);
        current.view.name = name;
        current.authored = true;
      } else {
        if (current.node.name !== undefined) names.delete(current.node.name);
        current.node.name = name;
      }
      names.set(name, current);
      explicitlyNamed.add(current);
      return;
    }
    case 'position':
    case 'm': {
      if (!current) throw new Error('Select an object first.');
      const offset = vector();
      const absolute = command === 'position';
      if (current.kind === 'camera') {
        current.authored = true;
        current.view.position = absolute ? offset : add(current.view.position, offset);
        if (!absolute) current.view.target = add(current.view.target, offset);
      } else {
        current.node.position = absolute ? offset : add(current.node.position!, offset);
      }
      return;
    }
    case 'scale': {
      const node = requireCurrent('geometry').node;
      const [x, y, z] = vector();
      if (!x || !y || !z) throw new Error('Scale must be nonzero on every axis.');
      const [a, b, c] = node.scale!;
      node.scale = [a * x, b * y, c * z];
      return;
    }
    case 'rotate': {
      const object = requireCurrent('geometry');
      const [angle, x, y, z] = numbers();
      object.basis = rotate(object.basis, angle, [x, y, z]);
      object.node.rotation = euler(object.basis);
      return;
    }
    case 'diffuse': {
      const material = requireCurrent('geometry').material?.mesh;
      if (!material) throw new Error('Diffuse requires a mesh.');
      const [r, g, b, alpha] = numbers();
      if (alpha !== 1 || [r, g, b].some(n => n < 0 || n > 1)) {
        throw new Error('Only opaque diffuse colors with channels in [0, 1] are supported.');
      }
      material.color = (Math.round(255 * r) << 16) | (Math.round(255 * g) << 8) | Math.round(255 * b);
      return;
    }
    case 'camera': {
      if (args[0] !== 'lookat') throw unsupported();
      const camera = requireCurrent('camera');
      camera.authored = true;
      camera.view.target = [Number(args[1]), Number(args[2]), Number(args[3])];
      return;
    }
    case 'view': {
      if (args[0] !== 'cam' && args[0] !== 'camera') throw unsupported();
      const camera = find(args[1]);
      if (camera.kind !== 'camera') throw new Error(`"${args[1]}" is not a camera.`);
      active = camera;
      camera.authored = true;
      return;
    }
    case 'parent': {
      if (args.length !== 2) throw new Error('Expected parent CHILD PARENT.');
      const [childName, parentName] = args;
      parenting.push({ childName, parentName, source });
      return;
    }
    default:
      throw unsupported();
    }
  }

  function atSource({ file, line }: ExpandedLine, run: () => void): void {
    try {
      run();
    } catch (error) {
      throw new Error(`${decode(file)}:${line}: ${(error as Error).message}`);
    }
  }

  for (const source of lines) atSource(source, () => execute(source));
  const parentSources = new Map<Geometry, ExpandedLine>();
  for (const { childName, parentName, source } of parenting) {
    atSource(source, () => {
      const child = find(childName), parent = parentName === '/obj' ? undefined : find(parentName);
      if (child.kind !== 'geometry' || (parent && parent.kind !== 'geometry')) {
        throw new Error(`Unsupported Constructive 3D construct: parent ${childName}.`);
      }
      child.parent = parent;
      parentSources.delete(child);
      parentSources.set(child, source);
    });
  }

  const checked = new Set<Geometry>();
  for (const child of [...parentSources.keys()].reverse()) {
    const path = new Set<Geometry>();
    for (let ancestor: Geometry | undefined = child; ancestor && !checked.has(ancestor); ancestor = ancestor.parent) {
      if (path.has(ancestor)) {
        atSource(parentSources.get(ancestor)!, () => { throw new Error('Object parenting would form a cycle.'); });
      }
      path.add(ancestor);
    }
    for (const ancestor of path) checked.add(ancestor);
  }
  for (const child of parentSources.keys()) {
    child.parent?.node.children!.push(child.node);
  }

  const base = { wavegrid: 'scene', version: 1, name: metadata?.name, layout: metadata?.layout, environment: metadata?.environment };
  const layout = metadata && parseSceneFile(base).layout;
  const fixtureMarkers = layout ? layout.fixtures.map(({ label }) => {
    const entity = names.get(label);
    return entity && explicitlyNamed.has(entity) ? entity : undefined;
  }) : [];
  let fixturePositions: Vector3[] | undefined;
  if (layout && fixtureMarkers.some(Boolean)) {
    fixturePositions = fixtureMarkers.map((entity, i) => {
      if (entity?.kind !== 'geometry' || entity.material || entity.parent || entity.node.children!.length) {
        throw new Error(`Fixture "${layout.fixtures[i].label}" needs a top-level empty geometry marker.`);
      }
      return entity.node.position!;
    });
  }
  const nodes = geometry
    .filter(object => !object.parent && !fixtureMarkers.includes(object))
    .map(object => object.node);
  enforceNodeBudget(path, nodes, maxInstantiatedNodes);
  const views = [active, ...cameras.filter(camera => camera !== active)]
    .filter(camera => camera !== initial || camera.authored)
    .map(camera => camera.view);
  const content = { nodes, camera: views.length ? views : undefined };
  return metadata
    ? parseSceneFile({ ...base, ...content, fixturePositions })
    : parseSceneContent({ ...content, name: decode(path).split('/').pop()!.replace(/\.c3d$/i, '') });
}
