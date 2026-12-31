import { blocks } from '../../../src/labs/env.ts';
import type { Item } from '../../../src/labs/env.ts';
import { make, NODES } from '../../../src/labs/defs/matrix.ts';
import { CHECKS, TESTS } from '../../../src/labs/job-checks.ts';
import type { BuilderPart } from '../../../src/labs/types.ts';
import { env } from '../env.ts';
import type { Cases } from '../env.ts';

const NODE: Item[] = [['setupNode'], ['npmCi']], CODE: Item = ['checkout', {}, 'start'];
const mx = (p: Record<string, unknown> = {}): Item => ['matrix', { matrixLang: 'node', versions: NODES.join(', '), onWindows: true, stopEarly: false, ...p }];
const START: Item = ['start', { branches: 'main', onPR: true }], LINT: Item[] = [['checkout'], CHECKS];
const flow = (m: Item) => blocks(env, [START, ...LINT, CODE, ['setupNode'], TESTS, m]);
const one = (...m: Item[]) => blocks(env, [START, ['checkout'], ['setupNode'], TESTS, ...m]);
const start = (make(env).parts[0] as BuilderPart).start;
export const cases: Cases = {
  right: [
    { name: 'the matrix last, versions in another order', answers: [flow(mx({ versions: [...NODES].reverse().join(',') }))] },
    { name: 'the matrix first in the test job', answers: [blocks(env, [START, ...LINT, ['matrix', mx()[1], 'start'], ['checkout'], ['setupNode'], TESTS])] },
    { name: 'the blocks for npm', answers: [blocks(env, [START, ['checkout'], ...NODE, ['checkCode'], CODE, ...NODE, ['runTests'], mx()])] },
  ],
  wrong: [
    { name: 'the starter', answers: [start], fails: ['versions', 'systems', 'lint'] },
    { name: 'macOS left ticked', answers: [flow(mx({ onMac: true }))], fails: ['extra'] },
    { name: 'no Windows', answers: [flow(mx({ onWindows: false }))], fails: ['systems'] },
    { name: 'stop left on', answers: [flow(mx({ stopEarly: true }))], fails: ['finish'] },
    { name: 'lint deleted', answers: [one(mx())], fails: ['lint'] },
    { name: 'lint in the test job', answers: [one(CHECKS, mx())], fails: ['lint'] },
    { name: 'a Check code block in the test job', answers: [blocks(env, [START, ['checkout'], ...NODE, ['checkCode'], ['runTests'], mx()])], fails: ['lint'] },
    { name: 'a matrix in both jobs', answers: [blocks(env, [START, ['checkout'], ['setupNode'], CHECKS, mx(), CODE, ['setupNode'], TESTS, mx()])], fails: ['lint'] },
    { name: 'versions with .x', answers: [flow(mx({ versions: NODES.map((v) => v + '.x').join(', ') }))], fails: ['versions'] },
    { name: 'two versions', answers: [flow(mx({ versions: NODES.slice(1).join(', ') }))], fails: ['versions'] },
  ],
  learn: { 0: { graph: one() }, 1: { graph: one(['matrix']) }, 3: { graph: one(['matrix', { onWindows: true, stopEarly: false }]) } },
};
