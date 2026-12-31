import { blocks } from '../../../src/labs/env.ts';
import type { Item } from '../../../src/labs/env.ts';
import { make } from '../../../src/labs/defs/rights.ts';
import type { BuilderPart } from '../../../src/labs/types.ts';
import { env } from '../env.ts';
import type { Cases } from '../env.ts';

const lab = make(env), work = lab.learn[3]!.work as { text: string };
const START: Item = ['start', { branches: 'main', onPR: true }], NODE: Item[] = [START, ['checkout'], ['setupNode'], ['npmCi'], ['runTests']];
const TESTS = (job = {}): Item[] => [START, ['checkout', job], ['runCommand', { name: 'Run the tests', command: './run-tests.sh', isTest: true }]];
const release = (p: Record<string, unknown> = {}): Item => ['githubRelease', { tagFrom: 'version in package.json', ...p }];
const flow = (...list: Item[]) => blocks(env, list);
export const cases: Cases = {
  right: [{ name: 'the alert beside the release', answers: [flow(...TESTS(), release(), ['notify', {}, 'runCommand'])] }, { name: 'the tests with npm', answers: [flow(...NODE, release(), ['notify'])] }],
  wrong: [
    { name: 'the starter', answers: [(lab.parts[0] as BuilderPart).start], fails: ['test'] },
    { name: 'one right left', answers: [flow(...TESTS({ jobPermissions: { 'id-token': 'write' } }), release(), ['notify'])], fails: ['test'] },
    { name: 'the release removed', answers: [flow(...TESTS(), ['notify'])], fails: ['pass'] },
    { name: 'the rights moved to the release', answers: [flow(...TESTS(), release({ jobPermissions: { packages: 'write', 'id-token': 'write' } }), ['notify'])], fails: ['release'] },
    { name: 'the alert removed', answers: [flow(...TESTS(), release())], fails: ['fail'] },
    { name: 'the alert with more rights', answers: [flow(...TESTS(), release(), ['notify', { jobPermissions: { contents: 'write' } }])], fails: ['alert'] },
    { name: 'the alert to Slack', answers: [flow(...TESTS(), release(), ['notify', { tell: 'Slack' }])], fails: ['alert'] },
    { name: 'one more job with a big key', answers: [flow(...TESTS(), release(), ['notify'], ['checkout', { jobPermissions: { packages: 'write' } }, 'start'], ['runCommand', { name: 'Build', command: 'make' }])], fails: ['rule'] },
    { name: 'the tests removed', answers: [flow(...TESTS().slice(0, 2), ['runCommand', { name: 'Build', command: 'make' }], release(), ['notify'])], fails: ['test', 'pass'] },
  ],
  learn: { 0: { graph: flow(START, ['checkout', { jobPermissions: { contents: 'write' } }]) }, 1: { graph: flow(START, ['checkout']) }, 3: { text: work.text.replace('contents: write', 'contents: read') } },
};
