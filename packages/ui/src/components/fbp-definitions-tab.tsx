import { type BlockProps, DocumentRenderer, type DocumentRendererProps, useBlockField } from 'blocks-renderer';
import { useEffect, useState } from 'react';

interface DefinitionInstance {
  path: string;
  title: string;
  source?: string;
  active: boolean;
  form?: { document: DocumentRendererProps['document']; values: Record<string, unknown> };
}

export interface DefinitionsSnapshot {
  project: string;
  scene?: string;
  sceneUnavailable: boolean;
  pluginsUnavailable: boolean;
  definitions: { context: string; type: string; instances: DefinitionInstance[] }[];
}

function displayValue(value: unknown): string {
  if (Array.isArray(value)) return value.join(', ');
  if (typeof value === 'boolean') return value ? 'On' : 'Off';
  if (value == null) return '—';
  return String(value);
}

function Parameter({ props }: BlockProps) {
  const { value } = useBlockField(props.name);
  const options = Array.isArray(props.options) ? props.options : [];
  const selected = options.find(option => option.value === value);
  return (
    <div className="flex items-start justify-between gap-4 rounded-md bg-zinc-900 px-3 py-2 text-sm">
      <span className="text-zinc-300">{props.label ?? props.name}</span>
      <span className="min-w-0 break-words text-right font-mono text-zinc-100">{selected?.label ?? displayValue(value)}</span>
    </div>
  );
}

function Section({ node, props, children }: BlockProps) {
  const { value } = useBlockField(node.key);
  if (!props.repeatable) return <section>{children}</section>;
  return (
    <div className="space-y-1 rounded-md bg-zinc-900 px-3 py-2 text-sm">
      <span className="text-zinc-300">{props.label ?? node.key}</span>
      <div className="break-words font-mono text-zinc-100">{displayValue(value)}</div>
    </div>
  );
}

const registry: DocumentRendererProps['registry'] = {
  Page: ({ children }) => <div>{children}</div>,
  Form: ({ children }) => <div className="space-y-1.5">{children}</div>,
  Section,
  Input: Parameter,
  NumberInput: Parameter,
  Switch: Parameter,
  Select: Parameter,
  RadioGroup: Parameter
};

export function DefinitionsView({ snapshot }: { snapshot: DefinitionsSnapshot }) {
  return (
    <section aria-label="FBP definitions" className="space-y-4">
      <header className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-widest text-cyan-300">Project storage · Read only</p>
        <h2 className="text-lg font-semibold text-zinc-100">FBP definitions</h2>
        <p className="break-words text-sm text-zinc-400">{snapshot.project}{snapshot.scene && ` · Scene: ${snapshot.scene}`}</p>
        <p className="text-xs text-zinc-400">Stored light maps and plugin cards with forms generated from their promoted parameters.</p>
      </header>
      {snapshot.sceneUnavailable && <p className="text-sm text-amber-300">The linked scene could not be loaded.</p>}
      {snapshot.pluginsUnavailable && <p className="text-sm text-amber-300">Some plugin cards could not be loaded.</p>}
      {snapshot.definitions.length === 0 && <p className="text-sm text-zinc-400">No light maps or plugin cards in this project.</p>}
      {snapshot.definitions.map(def => (
        <section key={`${def.context}:${def.type}`} className="space-y-2">
          <h3 className="break-words font-mono text-sm text-cyan-300">{def.type} <span className="text-xs text-zinc-400">· {def.instances.length}</span></h3>
          {def.instances.map(instance => (
            <article key={instance.path} className="space-y-2 rounded-xl border border-zinc-700 bg-zinc-950/50 p-3">
              <div>
                <h4 className="break-words font-medium text-zinc-100">{instance.title}
                  {instance.active && <span className="ml-2 text-xs font-normal text-emerald-300">Active</span>}
                </h4>
                <p className="break-words font-mono text-xs text-zinc-400">{instance.path}{instance.source && ` · ${instance.source}`}</p>
              </div>
              {instance.form
                ? <DocumentRenderer document={instance.form.document} initialValues={instance.form.values} registry={registry} />
                : <p className="text-sm text-zinc-400">No promoted parameters.</p>}
            </article>
          ))}
        </section>
      ))}
    </section>
  );
}

export function FbpDefinitionsTab({ token }: { token: string }) {
  const [snapshot, setSnapshot] = useState<DefinitionsSnapshot>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/admin/fbp-definitions', { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Could not load FBP definitions');
        return response.json() as Promise<DefinitionsSnapshot>;
      })
      .then(value => { if (!controller.signal.aborted) setSnapshot(value); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [token]);
  if (failed) return <p role="alert" className="text-sm text-amber-300">Could not load the current project definitions.</p>;
  return snapshot ? <DefinitionsView snapshot={snapshot} /> : <p role="status" className="text-sm text-zinc-400">Loading project definitions…</p>;
}
