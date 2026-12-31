import { blocks } from '../../../src/labs/env.ts';
import type { Item } from '../../../src/labs/env.ts';
import { env } from '../env.ts';
import type { Cases } from '../env.ts';

const TESTS: Item = ['runCommand', { command: 'npm test' }], OWN: Item = ['runCommand', { command: './run-tests.sh' }];
const flow = (...list: Item[]) => blocks(env, [['start', { branches: 'main', onPR: true, onManual: true }], ['checkout'], ...list]);
export const cases: Cases = {
  right: [{ name: 'another name for the step', answers: [flow(['setupNode'], ['npmCi'], ['runCommand', { name: 'Tests', command: 'npm test -- --ci' }])] }],
  wrong: [
    { name: 'no Node.js', answers: [flow(['npmCi'], TESTS)], fails: ['valid'] },
    { name: 'a block left loose', answers: [flow(['setupNode'], ['npmCi'], ['runCommand', { command: 'npm test' }, []])], fails: ['joined', 'command'] },
    { name: 'the old command', answers: [flow(['setupNode'], ['npmCi'], ['runCommand', { command: 'echo npm test' }])], fails: ['command'] },
    { name: 'tests before the packages', answers: [flow(['setupNode'], TESTS, ['npmCi'])], fails: ['order'] },
    { name: 'a second block with the tests', answers: [flow(['setupNode'], ['npmCi'], TESTS, TESTS)], fails: ['once'] },
  ],
  learn: {
    0: { screen: { block: 'checkout', undone: false, card: true } },
    2: { graph: flow(['runCommand']) },
    3: { graph: flow(OWN) },
    4: { graph: flow(OWN), play: { event: 'push', fail: false } },
    5: { graph: flow(['runCommand', { command: './run-tests.sh' }, []]) },
    6: { graph: flow(OWN) },
    8: { graph: flow(OWN), screen: { block: null, undone: true, card: false } },
    9: { graph: flow(['setupNode'], ['npmCi']) },
  },
};
