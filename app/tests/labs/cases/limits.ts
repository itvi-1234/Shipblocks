import { make } from '../../../src/labs/defs/limits.ts';
import type { FilePart } from '../../../src/labs/types.ts';
import { env } from '../env.ts';
import type { Cases } from '../env.ts';

const lab = make(env), part = lab.parts[0] as FilePart, IF_PR = "${{ github.event_name == 'pull_request' }}";
const LIMIT = '    timeout-minutes: 10\n', timed = part.answer.replace(/concurrency:\n(?: {2}.*\n)+/, '');
const flow = (group: string, cancel: string, text = timed) => text.replace('jobs:\n', `concurrency:\n  group: ${group}\n  cancel-in-progress: ${cancel}\njobs:\n`);
const REF = 'ci-${{ github.ref }}';
const learn = (i: number): string => (lab.learn[i]!.work as { text: string }).text;
export const cases: Cases = {
  right: [
    { name: 'a group that falls back to the run id', answers: [flow('${{ github.head_ref || github.run_id }}', 'true')] },
    { name: 'the number, else the run id', answers: [flow('ci-${{ github.event.pull_request.number || github.run_id }}', 'true')] },
    { name: 'not on main, by ref', answers: [flow(REF, "${{ github.ref != 'refs/heads/main' }}")] },
    { name: 'not on main, by name', answers: [flow(REF, "${{ github.ref_name != 'main' }}")] },
    { name: 'two limits, format()', answers: [flow("${{ format('ci-{0}', github.ref) }}", IF_PR).replace('minutes: 10', 'minutes: 15')] },
    { name: 'a job with an if for both, and stars', answers: [part.answer.replace('  test:\n', '  test:\n    if: always()\n').replace('[main]', "['ma*']")] },
  ],
  wrong: [
    { name: 'main is stopped too', answers: [flow(REF, 'true')], fails: ['main'] },
    { name: 'a limit on the tests only', answers: [flow(REF, IF_PR).replace(LIMIT, '')], fails: ['time'] },
    { name: 'a limit on the code check only', answers: [flow(REF, IF_PR).replace(new RegExp(LIMIT + '(?![^]*' + LIMIT + ')'), '')], fails: ['every'] },
    { name: 'no group', answers: [timed], fails: ['stop'] },
    { name: 'a limit of an hour', answers: [flow(REF, IF_PR).replace('minutes: 10', 'minutes: 60')], fails: ['time'] },
    { name: 'a fixed word', answers: [flow('ci', IF_PR)], fails: ['group'] },
    { name: 'a job deleted', answers: [flow(REF, IF_PR).replace(/ {2}check:[\s\S]*?(?= {2}test:)/, '')], fails: ['keeps'] },
    { name: 'pushes left out', answers: [flow(REF, IF_PR).replace('  push:\n    branches: [main]\n', '')], fails: ['keeps'] },
    { name: 'nothing is stopped', answers: [flow(REF, 'false')], fails: ['stop'] },
    { name: 'a group for each run', answers: [flow('${{ github.run_id }}', IF_PR)], fails: ['stop'] },
    { name: 'a job of its own that stops main', answers: [flow(REF, IF_PR).replace('  test:\n', '  test:\n    concurrency:\n      group: tests\n      cancel-in-progress: true\n')], fails: ['main'] },
    { name: 'a job group that a pull request shares with main', answers: [part.answer.replace('  test:\n', `  test:\n    concurrency:\n      group: tests\n      cancel-in-progress: ${IF_PR}\n`)], fails: ['main'] },
    { name: 'main left out by branches-ignore', answers: [part.answer.replace('branches: [main]', 'branches-ignore: [main]')], fails: ['keeps'] },
    { name: 'only tags', answers: [part.answer.replace('branches: [main]', 'tags: [v1]')], fails: ['keeps'] },
    { name: 'only closed pull requests', answers: [part.answer.replace('  pull_request:\n', '  pull_request:\n    types: [closed]\n')], fails: ['keeps'] },
    { name: 'a job only for pushes', answers: [part.answer.replace('  test:\n', "  test:\n    if: github.event_name == 'push'\n")], fails: ['keeps'] },
    { name: 'startsWith in the condition', answers: [flow(REF, "${{ startsWith(github.ref, 'refs/pull/') }}")], fails: ['stop'], cannot: true },
    { name: 'a group from a variable', answers: [flow('${{ vars.GROUP }}', IF_PR)], fails: ['stop'], cannot: true },
  ],
  learn: {
    0: { text: learn(0).replace('ubuntu-latest\n', 'ubuntu-latest\n' + LIMIT) },
    3: { text: learn(1).replace('github.ref }}\n', 'github.ref }}\n  cancel-in-progress: true\n') },
  },
};
