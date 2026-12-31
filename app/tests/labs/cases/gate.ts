import { blocks } from '../../../src/labs/env.ts';
import type { Item } from '../../../src/labs/env.ts';
import { env } from '../env.ts';
import type { Cases } from '../env.ts';

const START: Item = ['start', { branches: 'main', onPR: true }], NODE: Item[] = [['checkout'], ['setupNode'], ['npmCi']];
const TWO: Item[] = [START, ...NODE, ['runTests'], ['checkout', {}, 'start'], ['setupNode'], ['npmCi']];
const SHORT: Item[] = [START, ['checkout'], ['runCommand', { name: 'Run the tests', command: './run-tests.sh', isTest: true }]];
const flow = (...list: Item[]) => blocks(env, list);
export const cases: Cases = {
  right: [
    { name: 'one job, with npm test', answers: [flow(START, ...NODE, ['checkCode'], ['runTests'], ['npmPublish'], ['notify'])] },
    { name: 'the order of the story, with a run by hand', answers: [flow(['start', { branches: 'main', onPR: true, onManual: true }], ...SHORT.slice(1), ['setupNode'], ['npmCi'], ['checkCode'], ['npmPublish'], ['notify'])] },
    { name: 'tests and lint side by side', answers: [flow(...TWO, ['checkCode'], ['npmPublish', {}, ['runTests', 'checkCode']], ['notify'])] },
    { name: 'alert beside publish', answers: [flow(...TWO, ['checkCode'], ['npmPublish', {}, ['runTests', 'checkCode']], ['notify', {}, ['runTests', 'checkCode']])] },
  ],
  wrong: [
    { name: 'lint beside publish', answers: [flow(...TWO, ['checkCode', { waits: false }], ['npmPublish', {}, 'runTests'], ['notify'])], fails: ['lint'] },
    { name: 'no lint', answers: [flow(...SHORT, ['npmPublish'], ['notify'])], fails: ['lint'] },
    { name: 'alert above the tests', answers: [flow(START, ...NODE, ['checkCode'], ['notify'], ...NODE, ['runTests'], ['npmPublish'])], fails: ['publish', 'fail', 'pr'] },
    { name: 'no tests', answers: [flow(START, ...NODE, ['checkCode'], ['npmPublish'], ['notify'])], fails: ['fail'] },
    { name: 'alert below the tests only', answers: [flow(...TWO, ['checkCode'], ['npmPublish', {}, ['runTests', 'checkCode']], ['notify', {}, 'runTests'])], fails: ['alert'] },
    { name: 'only when the docs change', answers: [flow(['start', { branches: 'main', onPR: true, paths: 'docs/**' }], ...NODE, ['checkCode'], ['runTests'], ['npmPublish'], ['notify'])], fails: ['publish'] },
    { name: 'publish to PyPI', answers: [flow(START, ...NODE, ['checkCode'], ['runTests'], ['pypiPublish'], ['notify'])], fails: ['publish', 'fail', 'pr'] },
    { name: 'alert to Slack', answers: [flow(START, ...NODE, ['checkCode'], ['runTests'], ['npmPublish'], ['notify', { tell: 'Slack' }])], fails: ['issues'] },
  ],
  learn: {
    0: { play: { event: 'pr', fail: false } },
    2: { play: { event: 'push', fail: true } },
    3: { graph: flow(...SHORT, ['npmPublish'], ['notify']), play: { event: 'push', fail: true } },
  },
};
