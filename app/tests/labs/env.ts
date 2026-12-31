// The labs in Node: the real builder and checker, and made-up versions of the actions.
import * as Y from 'yaml';
import { createBuilder } from '../../src/builder/core/compile.ts';
import { looseRepos, pinned } from '../../src/labs/repos.ts';
import type { Answer } from '../../src/labs/grade.ts';
import type { Env, LivePlay, Screen } from '../../src/labs/types.ts';
import { loadData } from '../core/guide-files.ts';

const data = loadData(), b = createBuilder(data);
const sha = (repo: string): string => [...repo].reduce((s, c) => (s * 33n + BigInt(c.charCodeAt(0))) % (1n << 160n), 5381n).toString(16).padStart(40, '7').slice(0, 40);
export const env: Env = { b, Y: Y as unknown as Env['Y'], versions: { ...Object.fromEntries(looseRepos(b).map((r) => [r, { ref: 'v9.9.9', sha: sha(r) }])), ...pinned(data.actions) } };

// answers: one for each part; null is the stored right answer. fails: the requirements it must fail, without the part.
export interface Cases {
  right?: { name: string; answers: Array<Answer | null> }[];
  // cannot: the requirement must say "cannot tell".
  wrong: { name: string; answers: Array<Answer | null>; fails: string[]; cannot?: boolean }[];
  // By step: a state that ends it. Only for steps with something to see.
  learn?: Record<number, { graph?: Answer; text?: string; play?: Omit<LivePlay, 'status' | 'done'>; screen?: Screen }>;
}
export const steps = (text: string): string[] => text.split('\n');
