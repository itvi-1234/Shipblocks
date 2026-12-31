import { blocks } from '../../../src/labs/env.ts';
import type { Item } from '../../../src/labs/env.ts';
import { make } from '../../../src/labs/defs/attest.ts';
import type { BuilderPart } from '../../../src/labs/types.ts';
import { env } from '../env.ts';
import type { Cases } from '../env.ts';

const START: Item = ['start', { branches: 'main', onPR: true }], NODE: Item[] = [['checkout'], ['setupNode'], ['npmCi']], TESTS: Item[] = [START, ...NODE, ['runTests']];
const PACK: Item[] = [['runCommand', { name: 'Pack', command: 'npm pack', uses: 'deps' }], ['saveFiles', { artifact: 'package', path: '*.tgz' }]];
const GUIDE: Item = ['saveFiles', { artifact: 'guide', path: 'guide.pdf' }];
const sign = (p: Record<string, unknown> = {}): Item => ['attest', { artifact: 'package', ...p }];
const release = (p: Record<string, unknown> = {}, after?: string[]): Item => ['githubRelease', { tagFrom: 'version in package.json', attach: 'package', ...p }, after];
const flow = (...list: Item[]) => blocks(env, list);
export const cases: Cases = {
  right: [
    { name: 'the tests with npm', answers: [flow(...TESTS, ...PACK, sign(), release())] },
    { name: 'packed into a folder, and saved from there', answers: [flow(...TESTS, ['runCommand', { name: 'Pack', command: 'mkdir -p out\nnpm pack --pack-destination out', uses: 'deps' }], ['saveFiles', { artifact: 'package', path: 'out/*.tgz' }], sign(), release())] },
    { name: 'a build job where tests and lint meet', answers: [flow(...TESTS, ['checkout', {}, 'start'], ['setupNode'], ['npmCi'], ['checkCode'], ['checkout', {}, ['runTests', 'checkCode']], ['setupNode'], ['npmCi'], ...PACK, sign(), release())] },
    { name: 'one build job left, below Start and the tests', answers: [flow(...TESTS, ['checkout', {}, ['start', 'runTests']], ['setupNode'], ['npmCi'], ...PACK, sign(), release())] },
    { name: 'sign and release side by side', answers: [flow(...TESTS, ...PACK, sign(), release({}, ['saveFiles']))] },
  ],
  wrong: [
    { name: 'the starter', answers: [(make(env).parts[0] as BuilderPart).start], fails: ['signed', 'released', 'pass'] },
    { name: 'packed two times, and the other file released', answers: [flow(...TESTS, ['checkout', {}, ['start', 'runTests']], ['setupNode'], ['npmCi'], ...PACK, sign(), ['checkout', {}, ['start', 'runTests']], ['setupNode'], ['npmCi'], PACK[0]!, ['saveFiles', { artifact: 'release-files', path: '*.tgz' }], release({ attach: 'release-files' }, ['attest', 'saveFiles2']))], fails: ['released'] },
    { name: 'packed two times in one job', answers: [flow(...TESTS, PACK[0]!, ...PACK, sign(), release())], fails: ['once'] },
    { name: 'sign another name', answers: [flow(...TESTS, ...PACK, sign({ artifact: 'dist' }), release())], fails: ['valid', 'signed'] },
    { name: 'the release adds nothing', answers: [flow(...TESTS, ...PACK, sign(), release({ attach: '' }))], fails: ['released'] },
    { name: 'signing never runs', answers: [flow(...TESTS, ...PACK, sign({ jobIf: 'false' }), release({}, ['saveFiles']))], fails: ['pass'] },
    { name: 'a release only for a pushed tag', answers: [flow(...TESTS, ...PACK, sign(), release({ tagFrom: 'the pushed tag' }))], fails: ['pass'] },
    { name: 'packed above the tests', answers: [flow(START, ...NODE, ...PACK, ['runTests'], sign(), release())], fails: ['order'] },
    { name: 'packed beside the tests', answers: [flow(...TESTS, ['checkout', {}, 'start'], ['setupNode'], ['npmCi'], ...PACK, sign({}), release())], fails: ['order', 'fail'] },
    { name: 'saved from the wrong folder', answers: [flow(...TESTS, PACK[0]!, ['saveFiles', { artifact: 'package', path: 'dist/*.tgz' }], sign(), release())], fails: ['signed'] },
    { name: 'packed with --dry-run, so there is no file', answers: [flow(...TESTS, ['runCommand', { name: 'Pack', command: 'npm pack --dry-run', uses: 'deps' }], PACK[1]!, sign(), release())], fails: ['signed'] },
    { name: 'the packed file is not saved', answers: [flow(...TESTS, PACK[0]!, ['saveFiles', { artifact: 'package', path: 'README.md' }], sign(), release())], fails: ['signed'] },
  ],
  learn: {
    0: { graph: flow(START, ['checkout'], GUIDE) }, 1: { graph: flow(START, ['checkout'], GUIDE, sign({ artifact: 'guide' })) },
    3: { graph: flow(START, ['checkout'], GUIDE, sign({ artifact: 'guide' }), release({ attach: 'guide' })) },
  },
};
