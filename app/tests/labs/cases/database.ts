import { blocks } from '../../../src/labs/env.ts';
import type { Item } from '../../../src/labs/env.ts';
import { make, POSTGRES } from '../../../src/labs/defs/database.ts';
import { CHECKS, TESTS } from '../../../src/labs/job-checks.ts';
import type { BuilderPart } from '../../../src/labs/types.ts';
import { env } from '../env.ts';
import type { Cases } from '../env.ts';

const START: Item = ['start', { branches: 'main', onPR: true }], NODE: Item[] = [['setupNode'], ['npmCi']], LINT: Item[] = [['checkout'], CHECKS];
const db = (p: Record<string, unknown> = {}): Item => ['services', { pgVersion: POSTGRES, ...p }];
const flow = (d: Item[], job = {}, lint = LINT) => blocks(env, [START, ...lint, ['checkout', job, 'start'], TESTS, ...d]);
const one = (...d: Item[]) => blocks(env, [START, ['checkout'], TESTS, ...d]);
export const cases: Cases = {
  right: [
    { name: 'the name written out, a smaller image', answers: [flow([db({ envName: 'DATABASE_URL', pgVersion: POSTGRES + '-alpine' })])] },
    { name: 'the database first in the test job', answers: [blocks(env, [START, ...LINT, ['services', db()[1], 'start'], ['checkout'], TESTS])] },
    { name: 'the blocks for npm', answers: [blocks(env, [START, ['checkout'], ...NODE, ['checkCode'], ['checkout', {}, 'start'], ...NODE, ['runTests'], db()])] },
    { name: 'a full version', answers: [flow([db({ pgVersion: POSTGRES + '.2' })])] },
  ],
  wrong: [
    { name: 'the starter', answers: [(make(env).parts[0] as BuilderPart).start], fails: ['service', 'address'] },
    { name: 'the address typed by hand', answers: [flow([db({ envName: 'PG_URL' })], { jobEnv: { DATABASE_URL: 'postgres://db.example:5432/test' } })], fails: ['address'] },
    { name: 'another variable', answers: [flow([db({ envName: 'PG_URL' })])], fails: ['address'] },
    { name: 'a tag without a version', answers: [flow([db({ pgVersion: 'alpine' })])], fails: ['version'] },
    { name: 'a version that only starts the same', answers: [flow([db({ pgVersion: POSTGRES + '0' })])], fails: ['version'] },
    { name: 'a version like Node.js', answers: [flow([db({ pgVersion: POSTGRES + '.x' })])], fails: ['version'] },
    { name: 'MySQL', answers: [flow([db({ service: 'MySQL' })])], fails: ['service', 'address'] },
    { name: 'lint deleted', answers: [flow([db()], {}, [])], fails: ['lint'] },
    { name: 'the code check in the job with the tests', answers: [one(CHECKS, db())], fails: ['lint'] },
    { name: 'a database in both jobs', answers: [flow([db()], {}, [...LINT, db()])], fails: ['spare'] },
  ],
  learn: { 0: { graph: one() }, 1: { graph: one(['services']) }, 2: { graph: one(db({ pgVersion: '16' })) } },
};
