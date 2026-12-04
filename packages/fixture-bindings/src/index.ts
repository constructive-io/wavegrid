export interface FixtureBindings {
  layout: string;
  targets: { ref: string; fixtures: number | number[] }[];
}

interface BindingLayout {
  id: string;
  topology: string;
  fixtures: readonly {
    index: number;
    x: number;
    y: number;
    kind: string;
    label: string;
  }[];
}

export type BindingIndex = ReadonlyMap<string, readonly number[]>;
export type TargetColor = { h: number; s: number; b: number };
export type TargetMessage = { type: 'target'; ref: string } & TargetColor;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRef(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function bindingLayoutKey(layout: BindingLayout): string {
  return JSON.stringify([
    layout.id,
    layout.topology,
    layout.fixtures.map(({ index, x, y, kind, label }) => [index, x, y, kind, label])
  ]);
}

export function resolveBindings(value: unknown, layout: BindingLayout, placements?: ReadonlySet<string>): BindingIndex {
  const bindings = new Map<string, readonly number[]>();
  if (value === undefined) return bindings;
  if (!isRecord(value) || !Array.isArray(value.targets)) {
    throw new Error('Bindings need a layout revision and a targets array.');
  }
  if (value.layout !== bindingLayoutKey(layout)) {
    throw new Error('Bindings do not match the layout revision.');
  }
  for (const target of value.targets) {
    if (!isRecord(target) || !isRef(target.ref)) throw new Error('Each binding needs a non-empty name.');
    if (placements && !placements.has(target.ref)) throw new Error(`Unknown scene placement "${target.ref}".`);
    if (bindings.has(target.ref)) throw new Error(`Duplicate binding "${target.ref}".`);
    const indices: unknown[] = Array.isArray(target.fixtures) ? target.fixtures : [target.fixtures];
    const fixtures = new Set<number>();
    for (const index of indices) {
      if (typeof index !== 'number' || !Number.isInteger(index) ||
          layout.fixtures[index]?.index !== index || layout.fixtures[index].kind !== 'cannon') {
        throw new Error(`Binding "${target.ref}" needs logical cannon indices.`);
      }
      if (fixtures.has(index)) throw new Error(`Binding "${target.ref}" repeats fixture ${index}.`);
      fixtures.add(index);
    }
    if (!fixtures.size) throw new Error(`Binding "${target.ref}" has no fixtures.`);
    bindings.set(target.ref, [...fixtures]);
  }
  return bindings;
}

function inRange(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max;
}

export function targetMessage(ref: string, { h, s, b }: TargetColor): TargetMessage {
  return { type: 'target', ref, h, s, b };
}

export function resolveTarget(message: unknown, bindings: BindingIndex, allowed?: ReadonlySet<number>) {
  if (!isRecord(message) || message.type !== 'target') return;
  const { ref, h, s, b } = message;
  if (!isRef(ref) || !inRange(h, 360) || !inRange(s, 100) || !inRange(b, 100)) return;
  const indices = bindings.get(ref);
  if (!indices || (allowed && !indices.every(index => allowed.has(index)))) return;
  return { indices, color: { h, s, b } };
}

export function targetCatalog(bindings: BindingIndex, allowed?: ReadonlySet<number>) {
  const refs = [...bindings].filter(([, indices]) => !allowed || indices.every(index => allowed.has(index)))
    .map(([ref]) => ref);
  return { type: 'target_catalog' as const, refs };
}

export function readTargetCatalog(message: unknown): string[] | undefined {
  if (!isRecord(message) || message.type !== 'target_catalog' ||
      !Array.isArray(message.refs) || !message.refs.every(isRef)) return;
  return [...new Set(message.refs)];
}
