import { make } from '../../../src/labs/defs/forks.ts';
import type { FilePart } from '../../../src/labs/types.ts';
import { env } from '../env.ts';
import type { Cases } from '../env.ts';

const lab = make(env), part = lab.parts[1] as FilePart, start = part.text, good = part.answer;
const SECRET = '        env:\n          API_TOKEN: ${{ secrets.API_TOKEN }}\n', REF = /        with:\n(?: {10}.*\n)+/;
const onPull = start.replace('pull_request_target', 'pull_request');
const withCheckout = (...lines: string[]): string => good.replace(/( {6}- uses: .*\n)/, (m) => `${m}        with:\n${lines.map((l) => `          ${l}\n`).join('')}`);
const learn = (i: number): string => (lab.learn[i]!.work as { text: string }).text;
export const cases: Cases = {
  right: [
    { name: 'the head commit is still named', answers: [null, onPull.replace(SECRET, '').replace(/ +allow-unsafe.*\n/, '')] },
    { name: 'the list form, picks in another order', answers: [['run', 'gh', 'git'], good.replace('on: pull_request', 'on: [pull_request]')] },
    { name: 'the branch in the repo of the fork', answers: [null, withCheckout('repository: ${{ github.event.pull_request.head.repo.full_name }}', 'ref: ${{ github.head_ref }}')] },
  ],
  wrong: [
    { name: 'the code of another repo', answers: [null, withCheckout('repository: other/repo')], fails: ['code'] },
    { name: 'the default branch of the fork', answers: [null, withCheckout('repository: ${{ github.event.pull_request.head.repo.full_name }}')], fails: ['code'] },
    { name: 'only the name of the branch', answers: [null, withCheckout('ref: ${{ github.head_ref }}')], fails: ['code'] },
    { name: 'other code before the tests', answers: [null, good.replace('      - run: ./run-tests.sh', '      - run: git checkout origin/main\n      - run: ./run-tests.sh')], fails: ['code'], cannot: true },
    { name: 'a safe file ticked', answers: [['gh', 'git', 'run', 'label'], null], fails: ['files'] },
    { name: 'a dangerous file left out', answers: [['gh', 'run'], null], fails: ['files'] },
    { name: 'nothing ticked', answers: [[], null], fails: ['files'] },
    { name: 'only ref removed', answers: [null, start.replace(REF, '')], fails: ['event', 'secret'] },
    { name: 'the event changed, the secret kept', answers: [null, onPull.replace(REF, '')], fails: ['secret'] },
    { name: 'the secret at the top', answers: [null, good.replace('jobs:\n', 'env:\n  API_TOKEN: ${{ secrets.API_TOKEN }}\njobs:\n')], fails: ['near'] },
    { name: 'the secret in another job', answers: [null, good.trimEnd() + '\n  other:\n    runs-on: ubuntu-latest\n    steps:\n      - run: ./other.sh\n        env:\n          API_TOKEN: ${{ secrets.API_TOKEN }}\n'], fails: ['near'] },
    { name: 'the secret on the job', answers: [null, good.replace('    steps:\n', '    env:\n      API_TOKEN: ${{ secrets.API_TOKEN }}\n    steps:\n')], fails: ['near'] },
    { name: 'the checkout deleted', answers: [null, good.replace(/ {6}- uses: .*\n/, '')], fails: ['keeps'] },
    { name: 'both events', answers: [null, start.replace('on: pull_request_target', 'on: [pull_request, pull_request_target]')], fails: ['event', 'secret'] },
    { name: 'the code of the base branch', answers: [null, good.replace(/( {6}- uses: .*\n)/, '$1        with:\n          ref: ${{ github.event.pull_request.base.sha }}\n')], fails: ['code'] },
  ],
  learn: {
    1: { text: learn(0).replace('on: pull_request', 'on: pull_request_target') },
    4: { text: learn(4).replace('node send.js', 'cat result.txt') },
  },
};
