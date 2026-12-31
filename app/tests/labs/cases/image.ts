import { blocks } from '../../../src/labs/env.ts';
import type { Item } from '../../../src/labs/env.ts';
import { make } from '../../../src/labs/defs/image.ts';
import type { BuilderPart } from '../../../src/labs/types.ts';
import { env } from '../env.ts';
import type { Cases } from '../env.ts';

const START: Item = ['start', { branches: 'main', onPR: true }], NODE: Item[] = [['checkout'], ['setupNode'], ['npmCi']], LONG: Item[] = [START, ...NODE, ['runTests']];
const TESTS: Item[] = [START, ['checkout'], ['runCommand', { name: 'Run the tests', command: './run-tests.sh', isTest: true }]];
const flow = (...list: Item[]) => blocks(env, list), after = (build: Record<string, unknown> = {}): Item[] => [['buildImage', build], ['scanImage'], ['signImage']];
export const cases: Cases = {
  right: [
    { name: 'a line from the build to the sign block too', answers: [flow(...TESTS, ['buildImage'], ['scanImage'], ['signImage', {}, ['buildImage', 'scanImage']])] },
    { name: 'Docker Hub, with lint beside the tests', answers: [flow(...LONG, ['checkout', {}, 'start'], ['setupNode'], ['npmCi'], ['checkCode'], ['buildImage', { registry: 'docker.io', imageName: 'me/app' }, ['runTests', 'checkCode']], ['scanImage'], ['signImage'])] },
  ],
  wrong: [
    { name: 'the starter', answers: [(make(env).parts[0] as BuilderPart).start], fails: ['order', 'fail'] },
    { name: 'sign beside scan', answers: [flow(...TESTS, ['buildImage'], ['scanImage'], ['signImage', {}, 'buildImage'])], fails: ['sign'] },
    { name: 'latest left ticked', answers: [flow(...TESTS, ...after({ latest: true }))], fails: ['latest'] },
    { name: 'the build never runs', answers: [flow(...TESTS, ...after({ jobIf: 'false' }))], fails: ['pass'] },
    { name: 'no scan', answers: [flow(...TESTS, ['buildImage'], ['signImage'])], fails: ['order', 'pass'] },
  ],
  learn: { 0: { play: { event: 'push', fail: false } }, 1: { graph: flow(START, ...after()) }, 3: { graph: flow(START, ...after({ latest: true })) } },
};
