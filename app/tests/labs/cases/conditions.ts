import { blocks } from '../../../src/labs/env.ts';
import type { Item } from '../../../src/labs/env.ts';
import { TESTS } from '../../../src/labs/job-checks.ts';
import { env } from '../env.ts';
import type { Cases } from '../env.ts';

const START: Item = ['start', { branches: 'main', onPR: true }], CLEAN: Item = ['runCommand', { name: 'Clean up', command: './scripts/clean-up.sh' }];
const SMALL: Item[] = [['checkout'], TESTS], NPM: Item[] = [['checkout'], ['setupNode'], ['npmCi'], ['runTests']];
const flow = (note: string, clean: string, after = 'runCommand', tests = SMALL) => blocks(env, [START, ...tests,
  ['checkout', { jobIf: note }, tests === NPM ? 'runTests' : 'runCommand'], ['runCommand', { name: 'Coverage note', command: './scripts/coverage-note.sh' }],
  ['checkout', { jobIf: clean }, after], CLEAN]);
const two = (jobIf: string) => blocks(env, [START, ...SMALL, ['checkout', { jobIf }, ['start', 'runCommand']], CLEAN]);
const PUSH = "github.event_name == 'push'";
// The note job has two lines, so it stays a job of its own. The clean-up has a line from Start only.
const beside = blocks(env, [START, ...SMALL, ['checkout', { jobIf: PUSH }, ['start', 'runCommand']], ['runCommand', { name: 'Coverage note', command: './scripts/coverage-note.sh' }], ['checkout', {}, 'start'], CLEAN]);
export const cases: Cases = {
  right: [
    { name: 'ref_name and !cancelled()', answers: [flow("github.ref_name == 'main' && " + PUSH, '!cancelled()')] },
    { name: 'success() || failure()', answers: [flow(PUSH, 'success() || failure()')] },
    { name: 'the tests with the blocks for npm', answers: [flow(PUSH, 'always()', 'runTests', NPM)] },
  ],
  wrong: [
    { name: 'always() on the note', answers: [flow('always()', 'always()')], fails: ['pr'] },
    { name: 'always() and a push on the note', answers: [flow('always() && ' + PUSH, 'always()')], fails: ['bad'] },
    { name: 'no condition on the clean-up', answers: [flow(PUSH, '')], fails: ['fail'] },
    { name: 'failure() on the clean-up', answers: [flow(PUSH, 'failure()')], fails: ['push'] },
    { name: 'only the branch', answers: [flow("github.ref == 'refs/heads/main'", 'always()')], fails: ['hand'] },
    { name: 'startsWith', answers: [flow("startsWith(github.ref, 'refs/heads/main')", 'always()')], fails: ['push'], cannot: true },
    { name: 'the clean-up beside the tests', answers: [beside], fails: ['order'] },
  ],
  learn: {
    0: { graph: blocks(env, [START, ['checkout', { jobIf: PUSH }]]), play: { event: 'pr', fail: false } },
    3: { graph: two('always()'), play: { event: 'push', fail: true } },
  },
};
