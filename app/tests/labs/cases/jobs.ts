import { blocks } from '../../../src/labs/env.ts';
import type { Item } from '../../../src/labs/env.ts';
import { CHECKS, TESTS } from '../../../src/labs/job-checks.ts';
import { env } from '../env.ts';
import type { Cases } from '../env.ts';

const START: Item = ['start', { branches: 'main', onPR: true }], CODE: Item = ['checkout', {}, 'start'];
const PACK = { name: 'Pack', command: './pack.sh' }, NPM = { name: 'Pack', command: 'npm pack' }, TGZ = { artifact: 'package', path: 'library.tgz' }, STAR = { artifact: 'package', path: '*.tgz' };
const LINT = 'runCommand', TEST = 'runCommand2';
const flow = (...rest: Item[]) => blocks(env, [START, CODE, CHECKS, CODE, TESTS, ...rest]);
// The longer way, with the blocks for npm.
const npm = (...rest: Item[]) => blocks(env, [START, CODE, ['setupNode'], ['npmCi'], ['checkCode'], CODE, ['setupNode'], ['npmCi'], ['runTests'], ...rest]);
const third = (after: string | string[], pack: Record<string, unknown>, save: Record<string, unknown> = TGZ): Item[] => [['checkout', {}, after, 'co3'], ['runCommand', pack], ['saveFiles', save]];
const waiting = (...rest: Item[]) => blocks(env, [START, CODE, TESTS, ['checkout', {}, ['start', 'runCommand']], ...rest]);
export const cases: Cases = {
  right: [
    { name: 'without a line from Start', answers: [flow(...third([LINT, TEST], PACK))] },
    { name: 'a star for the file', answers: [flow(...third(['start', LINT, TEST], PACK, STAR))] },
    { name: 'npm pack in place of the script', answers: [flow(...third([LINT, TEST], NPM, STAR))] },
    { name: 'the blocks for npm', answers: [npm(['checkout', {}, ['checkCode', 'runTests'], 'co3'], ['setupNode'], ['runCommand', { ...NPM, uses: 'node' }], ['saveFiles', STAR])] },
    { name: 'npm pack into a folder', answers: [npm(...third(['checkCode', 'runTests'], { ...NPM, command: 'mkdir out\nnpm pack --pack-destination out' }, { ...TGZ, path: './out/*.tgz' }))] },
  ],
  wrong: [
    { name: 'pack beside the tests', answers: [flow(...third('start', PACK))], fails: ['after'] },
    { name: 'pack waits only for the tests', answers: [flow(...third(['start', TEST], PACK))], fails: ['lint'] },
    { name: 'pack runs also after a problem', answers: [flow(['checkout', { jobIf: 'always()' }, [LINT, TEST], 'co3'], ['runCommand', PACK], ['saveFiles', TGZ])], fails: ['after'] },
    { name: 'pack waits only for the code check', answers: [flow(...third(['start', LINT], PACK))], fails: ['after'] },
    { name: 'the code check and the tests in one job', answers: [blocks(env, [START, CODE, CHECKS, TESTS, ...third(['start', TEST], PACK)])], fails: ['beside'] },
    { name: 'no code check', answers: [waiting(['runCommand', PACK], ['saveFiles', TGZ])], fails: ['beside', 'after'] },
    { name: 'file saved in a later job', answers: [flow(['checkout', {}, [LINT, TEST], 'co3'], ['runCommand', PACK, undefined, 'pack'], ['checkout', {}, ['pack', 'start'], 'co4'], ['saveFiles', TGZ])], fails: ['saved'] },
    { name: 'saves dist/', answers: [flow(...third([LINT, TEST], PACK, {}))], fails: ['file'] },
    { name: 'looks in dist', answers: [flow(...third([LINT, TEST], PACK, { ...TGZ, path: 'dist/library.tgz' }))], fails: ['file'] },
    { name: 'another file', answers: [flow(...third([LINT, TEST], PACK, { ...TGZ, path: 'report.tgz' }))], fails: ['file'] },
    { name: 'takes the file out', answers: [flow(...third([LINT, TEST], PACK, { ...TGZ, path: '!*.tgz' }))], fails: ['file'] },
    { name: 'a dry run', answers: [flow(...third([LINT, TEST], { ...NPM, command: 'npm pack --dry-run' }, STAR))], fails: ['file'] },
  ],
  learn: {
    0: { graph: blocks(env, [START, CODE, TESTS]) },
    1: { graph: blocks(env, [START, CODE, TESTS, CODE, CHECKS]) },
    3: { graph: waiting() },
    5: { graph: blocks(env, [START, CODE, TESTS, ['saveFiles', { path: 'report.txt' }], ['checkout', {}, ['start', 'saveFiles']]]) },
  },
};
