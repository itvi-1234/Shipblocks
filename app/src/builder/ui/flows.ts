// The other workflows of the user, kept in this browser beside the open one. No DOM in here.
import { oneLine } from '../core/yaml.ts';
import type { Graph } from '../core/types.ts';
import type { Edits } from './edits.ts';

export const FLOWS_KEY = 'flowshelf-flows-v1';
// data: the same save as the open workflow has.
export interface Flow { id: string; name: string; blocks: number; data: Record<string, unknown> }
export type FlowInfo = Pick<Flow, 'id' | 'name' | 'blocks'>;

export function readFlows(raw: string | null): Flow[] {
  let data: unknown;
  try { data = raw ? JSON.parse(raw) : []; } catch { return []; }
  if (!Array.isArray(data)) return [];
  const seen = new Set<string>();
  return (data as Partial<Flow>[]).filter((f): f is Flow => {
    if (!f || typeof f !== 'object' || typeof f.id !== 'string' || !f.id || seen.has(f.id) || typeof f.name !== 'string' || !f.data || typeof f.data !== 'object') return false;
    seen.add(f.id);
    return true;
  }).map((f) => ({ ...f, blocks: Number(f.blocks) || 0 }));
}

// The name in the file the user wrote, else the one in the Start block.
export function flowName(graph: Graph, edits: Edits): string {
  const own = /^name:[ \t]*(["']?)([^\n]*?)\1[ \t]*(?:#[^\n]*)?$/m.exec(edits.main?.text ?? '')?.[2];
  const start = graph.nodes.find((n) => n.type === 'start')?.props as { workflowName?: unknown } | undefined;
  return (own || oneLine(start?.workflowName) || 'Workflow').slice(0, 80);
}

// Two workflows with one name get a number.
export function numbered<T extends { name: string }>(list: T[]): T[] {
  const seen = new Map<string, number>();
  return list.map((f) => {
    const n = (seen.get(f.name) ?? 0) + 1;
    seen.set(f.name, n);
    return n > 1 ? { ...f, name: f.name + ' (' + n + ')' } : f;
  });
}
