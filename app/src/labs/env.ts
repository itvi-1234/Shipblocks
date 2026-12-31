// Helpers to write the blocks of a lab.
import { repoOf } from '../builder/core/more-blocks.ts';
import type { Graph, GraphNode, Pin } from '../builder/core/types.ts';
import type { Env } from './types.ts';

// [type, settings, after, id]. after: the id or ids it runs after; without it, the block before.
// The id is the type, with a number from the second one on (checkout, checkout2).
export type Item = [type: string, props?: Record<string, unknown>, after?: string | string[], id?: string];

// The versions a block still needs, from the table. null when nothing is missing.
export function pinsFor(env: Env, node: GraphNode): Record<string, Pin> | null {
  const has = (node.props as { pins?: Record<string, Pin> } | undefined)?.pins ?? {};
  const more = env.b.lookups(node).map((u) => repoOf(u.action)).filter((r) => !has[r] && env.versions[r]);
  return more.length ? { ...has, ...Object.fromEntries(more.map((r) => [r, env.versions[r]!])) } : null;
}

export function blocks(env: Env, list: readonly Item[]): Graph {
  const nodes: GraphNode[] = [], edges: Graph['edges'] = [];
  for (const [type, props = {}, after, own] of list) {
    const same = nodes.filter((n) => n.type === type).length;
    const node: GraphNode = { id: own ?? type + (same ? same + 1 : ''), type, x: 0, y: 0, props };
    // The Dependabot file is joined to nothing. The block before it is still "the block before".
    const before = nodes.filter((n) => n.type !== 'dependabot').at(-1);
    if (before && type !== 'dependabot') for (const from of after === undefined ? [before.id] : [after].flat()) edges.push({ from, to: node.id });
    const pins = pinsFor(env, node);
    nodes.push(pins ? { ...node, props: { ...props, pins } } : node);
  }
  return env.b.layout({ nodes, edges });
}

// The commit id and the version a guide file or the table gives for an action.
export function pinOf(env: Env, repo: string): Pin {
  const v = env.versions[repo];
  if (!v) throw new Error('labs: no version of ' + repo);
  return v;
}
// "actions/checkout@<commit id> # v7.0.1"
export function uses(env: Env, repo: string): string { const p = pinOf(env, repo); return `${repo}@${p.sha} # ${p.ref}`; }
