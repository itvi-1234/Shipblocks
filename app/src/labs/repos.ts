// The actions the blocks can write that no guide file pins. The build looks their versions up.
import type { Builder } from '../builder/core/compile.ts';
import type { BlockType } from '../builder/core/types.ts';
import { repoOf } from '../builder/core/more-blocks.ts';

// Settings that make a block use one more action.
const MORE: Record<string, Record<string, unknown>[]> = {
  attest: [{ sbom: true }], notify: [{ tell: 'Slack' }], buildImage: [{ registry: 'docker.io', imageName: 'me/app' }],
  cloudLogin: [{ cloud: 'Google Cloud' }, { cloud: 'Azure' }],
};
export function looseRepos(b: Pick<Builder, 'BLOCKS' | 'lookups'>): string[] {
  const types = Object.keys(b.BLOCKS) as BlockType[];
  return [...new Set(types.flatMap((type) => [{}, ...(MORE[type] ?? [])].flatMap((props) => b.lookups({ id: 'x', type, x: 0, y: 0, props }).map((u) => repoOf(u.action)))))].sort();
}
// 'owner/repo@<commit id> # <version>', as the guide files write it.
export function pinned(actions: Record<string, string>): Record<string, { ref: string; sha: string }> {
  return Object.fromEntries(Object.entries(actions).map(([repo, uses]) => { const m = /@(\S+) # (\S+)$/.exec(uses)!; return [repo, { sha: m[1]!, ref: m[2]! }]; }));
}
