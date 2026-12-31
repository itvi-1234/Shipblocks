import { uses } from '../env.ts';
import { all, cannot, no, PASS, validFile, when } from '../checks.ts';
import { cancelsOnlyPulls, groupPerPull, jobRuns, jobsIn, jobWith, lineOf, stopsOldPull, topLine } from '../file-checks.ts';
import { matchList } from '../../builder/play/patterns.ts';
import type { Env, FileCase, Lab, Line } from '../types.ts';

const CHECK = ['actions/checkout', './check-code.sh'], TEST = ['actions/checkout', './run-tests.sh'], MAX = 15;
const limitOf = (c: FileCase, id: string): unknown => c.doc.jobs?.[id]?.['timeout-minutes'];
const good = (v: unknown): boolean => typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= MAX;

function limits(c: FileCase, jobs = jobsIn(c)): Line {
  if (!jobs.length) return no('There is no job that gets the code and runs `./check-code.sh`.');
  for (const j of jobs) {
    const v = limitOf(c, j.id);
    if (v === undefined || v === null) return no(`The job \`${j.id}\` has no time limit, so it can work for six hours.`);
    if (typeof v === 'string' && v.includes('${{')) return cannot(`The preview cannot read the time limit of the job \`${j.id}\`. It can read numbers.`);
    if (!good(v)) return no(`The time limit of the job \`${j.id}\` is \`${String(v)}\`. That is not a whole number from 1 to ${MAX}.`);
  }
  return PASS;
}
// Do the pushes to main, and the open pull requests to main, still start every job?
const list = (v: unknown): string[] => (v === undefined || v === null ? [] : [v].flat().map(String));
function hits(event: any): boolean | null {
  const only = list(event?.branches), not = list(event?.['branches-ignore']);
  return only.length ? matchList(only, 'main') : not.length ? ((x) => (x === null ? null : !x))(matchList(not, 'main')) : true;
}
function starts(c: FileCase): Line {
  const push = c.doc.on?.push, pull = c.doc.on?.pull_request, types = list(pull?.types), onMain = hits(push), onPull = hits(pull);
  if (onMain === false || (!push?.branches && !push?.['branches-ignore'] && (push?.tags || push?.['tags-ignore']))) return no('A push to **main** does not start the file any more.');
  if (onPull === false || (types.length && !['opened', 'synchronize'].every((t) => types.includes(t)))) return no('Some pull requests, or new pushes to them, do not start the file any more.');
  if ([push, pull].some((e) => e?.paths || e?.['paths-ignore'])) return no('The file starts only when some files change.');
  if (onMain === null || onPull === null) return cannot('The preview cannot read the list of branches. It can read plain names and names with stars.');
  for (const j of jobsIn(c)) for (const on of ['pull', 'main'] as const) {
    const runs = jobRuns(c, j, on), what = on === 'pull' ? 'a pull request' : 'a push to **main**';
    if (runs === false) return no(`The job \`${j.id}\` does not run for ${what} any more.`);
    if (runs === null) return cannot(`The preview cannot read the \`if\` of the job \`${j.id}\`, so it cannot tell if the job runs for ${what}.`);
  }
  return PASS;
}
function keeps(c: FileCase): Line {
  const events = c.report.workflow.events.map((e) => e.key), check = jobWith(c, CHECK), test = jobWith(c, TEST);
  return all(
    when(!!check, 'There is no job that gets the code and runs `./check-code.sh`.'),
    when(!!test, 'There is no job that gets the code and runs `./run-tests.sh`.'),
    when(check !== test, 'The two jobs are now one job.'),
    when(events.includes('pull_request'), 'A pull request does not start the file any more.'),
    when(events.includes('push'), 'A push to **main** does not start the file any more.'),
    () => starts(c),
  );
}

export function make(env: Env): Lab {
  const job = (id: string, cmd: string, limit: string): string => `  ${id}:
    runs-on: ubuntu-latest
${limit}    steps:
      - uses: ${uses(env, 'actions/checkout')}
      - run: ${cmd}
`;
  const one = (top: string, limit: string): string => `name: CI
on: [push, pull_request]
${top}jobs:
${job('test', './run-tests.sh', limit)}`;
  const file = (top: string, limit = ''): string => `name: CI
on:
  pull_request:
  push:
    branches: [main]
${top}jobs:
${job('check', './check-code.sh', limit)}${job('test', './run-tests.sh', limit)}`;
  const LIMIT = '    timeout-minutes: 10\n', group = '  group: ${{ github.workflow }}-${{ github.ref }}\n';
  return {
    id: 'limits',
    why: 'You push new code, but GitHub still checks your old code. Or a job gets stuck and works for hours for nothing. In this lab you teach GitHub when to stop.',
    words: [
      { word: 'Run', means: 'One time that GitHub does all the things in your file.' },
      { word: 'Job', means: 'A part of a run. One job can look for mistakes, and another one can run the tests.' },
      { word: '**main**', means: 'The most important copy of your code. When you send new code to it, that is called a **push**.' },
      { word: 'Pull request', means: 'You ask: "please add my changes to main". You can push more changes to it later.' },
      { word: 'Time limit', means: 'The longest time that a job may work. In the file it is called `timeout-minutes`.' },
      { word: 'Group', means: 'A name that you give to runs. Only one run with that name works at a time. In the file it is below `concurrency`, a word for "at the same time".' },
    ],
    learn: [
      {
        text: 'On the right is a small file for GitHub.\nThe line with `on:` says when it runs. `test:` is the name of its one job. Below `steps:` is what the job does: it gets your code and runs the tests.\nThis job has no time limit. If it gets stuck, GitHub waits six hours before it stops it.\nFind the line `runs-on: ubuntu-latest`. Click at the end of it and press Enter. Now write `timeout-minutes: 10`. Put four spaces in front, the same as `runs-on`.\nNow GitHub stops the job after 10 minutes.',
        work: { kind: 'file', name: 'ci.yml', text: one('', '') },
        show: [{ text: 'runs-on:' }],
        look: 'add `timeout-minutes: 10` below `runs-on`.',
        sees: (c) => !!c.file && !c.file.report.unreadable && jobsIn(c.file).length > 0 && jobsIn(c.file).every((j) => good(limitOf(c.file!, j.id))),
      },
      {
        text: 'This is the same file with your time limit. Two lines are new. They begin at `concurrency:`.\nBelow it, `group` gives every run a name.\nGitHub fills in the parts between `${{` and `}}`. For `github.workflow` it writes the name from the first line, here CI. For `github.ref` it writes where the code comes from. That is **main**, or a pull request with its number.\nRuns with the same name are in the same group. Only one of them works at a time.',
        work: { kind: 'file', name: 'ci.yml', text: one('concurrency:\n' + group, LIMIT) },
        show: [{ text: 'concurrency:' }],
        pick: { ask: 'Which two runs are in the same group?', options: ['Two runs of pull request 7.', 'A run of pull request 7 and a run of pull request 8.', 'A run of pull request 7 and a run on **main**.'], right: 0, why: 'Yes. Both get the name `CI-refs/pull/7/merge`. Pull request 8 and **main** get other names.' },
      },
      {
        text: 'You push three times to the same pull request, very quickly. Each push starts a run.\nRun 1 works. Run 2 must wait for run 1. Now run 3 comes. But with this file, only one run of a group can wait.',
        pick: { ask: 'What happens to run 2?', options: ['It goes first, and run 3 waits behind it.', 'It waits together with run 3.', 'GitHub cancels it, and run 3 waits in its place.'], right: 2, why: 'Yes. The newest run takes the place of the one that waits. Run 1 still works to its end.' },
      },
      {
        text: 'Run 1 checks your old code. Nobody needs that any more. Let us stop it too.\nFind the line that begins with `group:`. Click at the end of it and press Enter. Write `cancel-in-progress: true`. Put two spaces in front, the same as `group`.\nCancel means stop. In progress means that it works now. So a new run now also stops the run that works.',
        show: [{ text: 'group:' }],
        look: 'add `cancel-in-progress: true` below `group`.',
        sees: (c) => c.file?.doc.concurrency?.['cancel-in-progress'] === true && !!c.file.doc.concurrency.group,
      },
      {
        text: "In your file, `cancel-in-progress` is `true`. That means always, for every group. The runs on **main** are a group too.\nYou can also write a condition there, between `${{` and `}}`. That is a small question. The answer is `true` (yes) or `false` (no).\nFor example, `${{ github.event_name == 'push' }}` asks: did a push start this run? The two signs `==` mean \"is the same as\".\nBut now your file still says `true`. You push to **main** two times, very quickly.",
        show: [{ text: 'cancel-in-progress:' }],
        pick: { ask: 'What happens to the first run?', options: ['It works to its end. Then the second run starts.', 'It is stopped in the middle.', 'Both runs work at the same time.'], right: 1, why: 'Yes. Both runs are in the group of **main**, so the new one stops the old one. For **main** you often do not want that.' },
      },
    ],
    goodToKnow: ['You can let more runs wait. With `queue: max` below `group`, up to 100 runs can wait. You cannot use it together with `cancel-in-progress: true`.'],
    parts: [{
      kind: 'file', name: 'ci.yml',
      story: 'Your team has a file with two jobs. The job `check` looks for mistakes in the code. The job `test` runs the tests. Both run for every pull request and for every push to **main**.\nThere are two problems. When you push again to a pull request, the old run still goes on. And last week a job got stuck and worked for six hours.\nThis is what you want:\nA new run of a pull request stops the old run of the same pull request.\nA run on **main** that has started is never stopped by a new one.\nNo job works longer than 15 minutes.\nEverything else stays as it is.',
      text: file(''),
      answer: file("concurrency:\n" + group + "  cancel-in-progress: ${{ github.event_name == 'pull_request' }}\n", LIMIT),
      reqs: [
        { id: 'valid', kind: 'valid', text: 'GitHub can read the file.', check: validFile, hints: ['The spaces at the start of a line are important. They say what belongs together.', 'If the check names a line number, look at that line and the one above it.', 'Write `concurrency:` at the very start of a line. Put two spaces in front of the lines below it.'] },
        { id: 'stop', kind: 'file', text: 'When you push again to a pull request, the old run stops.', check: stopsOldPull, where: (c) => topLine(c, 'concurrency'), hints: ['Runs with the same group name can stop each other. This file has no group yet.', 'Look above the line `jobs:`. The group belongs there. In the Learn steps you saw how it looks.', "Above `jobs:` write `concurrency:`. Below it write `group: ${{ github.workflow }}-${{ github.ref }}` and `cancel-in-progress: ${{ github.event_name == 'pull_request' }}`, both with two spaces in front."] },
        { id: 'time', kind: 'file', text: 'The job `check` stops after 15 minutes or less.', check: (c) => limits(c, jobsIn(c).filter((j) => j === jobWith(c, CHECK))), where: (c) => lineOf(c, jobWith(c, CHECK)), hints: ['A time limit belongs to one job.', 'Look at the line `runs-on` in the job `check`. The limit goes below it.', 'Below `runs-on` write `timeout-minutes: 15`, with four spaces in front.'] },
        { id: 'keeps', kind: 'keeps', text: 'Both jobs still do all their work, for every pull request and every push to **main**.', check: keeps, where: (c) => topLine(c, 'jobs'), hints: ['A faster file must still check everything.', 'Look at the lines below `on:` and at the two jobs. Is something gone, or is something new that stops them?', 'Put back what is gone. If you do not remember it, press **Start again** below the task. That gives you the first file.'] },
        { id: 'group', hidden: true, kind: 'file', text: 'Two people have a pull request each. One must not stop the run of the other.', check: groupPerPull, where: (c) => topLine(c, 'concurrency'), hints: ['Runs with the same group name can stop each other. So two pull requests need two names.', 'Look at the line `group:`. Its name needs a part that is different for each pull request.', 'Write `group: ${{ github.workflow }}-${{ github.ref }}`.'] },
        { id: 'main', hidden: true, kind: 'file', text: 'You push to **main** two times, very quickly. The first run must work to its end.', check: cancelsOnlyPulls, where: (c) => topLine(c, 'concurrency'), hints: ['`true` stops old runs everywhere. You want that only for pull requests.', 'Look at the line `cancel-in-progress:`. In the last Learn step you saw a condition that you can change.', "Write `cancel-in-progress: ${{ github.event_name == 'pull_request' }}`."] },
        { id: 'every', hidden: true, kind: 'file', text: 'The tests get stuck. The job `test` must stop too, after 15 minutes or less.', check: (c) => limits(c), where: (c) => lineOf(c, jobsIn(c).find((j) => !good(limitOf(c, j.id)))), hints: ['The time limit of one job does nothing for another job.', 'Look at the line `runs-on` in the job `test`. The limit goes below it.', 'Below `runs-on` write `timeout-minutes: 15`, with four spaces in front. Every job needs this line.'] },
      ],
    }],
  };
}
