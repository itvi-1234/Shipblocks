// Lab id -> its content, in the order of the list.
import type { Env, Lab } from '../types.ts';

type Load = () => Promise<{ make(env: Env): Lab }>;
export const DEFS: Record<string, Load> = {
  blocks: () => import('./blocks.ts'),
  events: () => import('./events.ts'),
  file: () => import('./file.ts'),
  'read-a-log': () => import('./read-a-log.ts'),
  jobs: () => import('./jobs.ts'),
  matrix: () => import('./matrix.ts'),
  cache: () => import('./cache.ts'),
  database: () => import('./database.ts'),
  conditions: () => import('./conditions.ts'),
  limits: () => import('./limits.ts'),
  rights: () => import('./rights.ts'),
  secrets: () => import('./secrets.ts'),
  'untrusted-text': () => import('./untrusted-text.ts'),
  forks: () => import('./forks.ts'),
  pins: () => import('./pins.ts'),
  'trusted-publishing': () => import('./trusted-publishing.ts'),
  gate: () => import('./gate.ts'),
  'release-twice': () => import('./release-twice.ts'),
  attest: () => import('./attest.ts'),
  image: () => import('./image.ts'),
  'final-pipeline': () => import('./final-pipeline.ts'),
  'final-incident': () => import('./final-incident.ts'),
};
