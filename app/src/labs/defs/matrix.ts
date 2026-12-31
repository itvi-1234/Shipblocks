import { LINUX, WINDOWS } from '../../builder/core/more-blocks.ts';
import { blocks } from '../env.ts';
import type { Item } from '../env.ts';
import { above, find, jobYaml, no, valid, when } from '../checks.ts';
import { at, CHECK, CHECKS, eachJob, lintApart, lintOf, matrixVersions, quoted, TESTS } from '../job-checks.ts';
import type { BuilderCase, Env, Lab, Line } from '../types.ts';

// The Node.js lines that still get fixes. A new matrix block starts with only two of them.
export const NODES = ['22', '24', '26'];
const LIST = NODES.join(', ');
const START: Item = ['start', { workflowName: 'CI', fileName: 'ci.yml', branches: 'main', onPR: true, defaultBranch: 'main' }];
const SYSTEMS = [LINUX, WINDOWS];
const matrixAt = at({ type: 'matrix' });

// The systems in the matrix of the job with the tests.
const systems = (c: BuilderCase, ask: (has: unknown[]) => Line): Line => eachJob(c, 'test', (job) => {
  const has = job?.strategy?.matrix?.system;
  return Array.isArray(has) ? ask(has) : no('The tests run on Linux only.');
});

export function make(env: Env): Lab {
  const plan = (c: BuilderCase | undefined): any => { const n = c && find(c, 'test')[0]; return n ? jobYaml(c, n.id)?.strategy : undefined; };
  return {
    id: 'matrix',
    why: 'Your code works on your computer. But other people have an older Node.js, or Windows. Think of a key: you try it in every door, not only in your own. GitHub can run the same tests on many versions for you. In this lab you make that list.',
    words: [
      { word: 'Node.js', means: 'The program that runs your JavaScript code. It has many versions, such as 22 and 24.' },
      { word: 'System', means: 'The main program of a computer. Linux, Windows and macOS are systems.' },
      { word: 'Job', means: 'A group of blocks that work together on one computer.' },
      { word: 'Matrix', means: 'A list of versions and systems. GitHub makes a copy of the job for each pair, such as "Node.js 22 on Windows".' },
      { word: '`fail-fast`', means: 'A setting of the matrix. It says if one bad copy stops all the others.' },
      { word: 'Library', means: 'Code that other projects can use.' },
    ],
    blocks: ['checkout', 'setupNode', 'runCommand', 'matrix'],
    learn: [
      {
        text: 'You see two blocks. **Start** says when the work begins. **Check out code** gets your code from GitHub. Let us run the tests on it.\nClick **Check out code**. Then click **Set up Node.js** in the list of blocks on the left. It puts one version of Node.js on the computer. You need it when your code runs with Node.js.\nNow click **Run a command** in the list. It runs a command that you write, such as your tests.\nNow press **Show settings**, at the top right of the canvas. A card opens. In **Step name** write `Tests`. In **Command** remove the old text and write `./run-tests.sh`.',
        show: [{ block: 'checkout' }, { add: 'setupNode' }, { add: 'runCommand' }, { field: 'Step name' }, { field: 'Command' }],
        work: { kind: 'builder', start: blocks(env, [START, ['checkout']]) },
        look: 'add **Set up Node.js**, and below it **Run a command** with `./run-tests.sh`.',
        sees: (c) => !!c.builder && above(c.builder, { type: 'setupNode' }, { command: './run-tests.sh' }).mark === 'pass',
      },
      {
        file: true,
        text: 'This job runs the tests one time, on one version of Node.js. We want more versions.\nIs a card in front of the blocks? Close it with the cross.\nClick **Run a command** on the canvas. Then find **Run on many versions** in the list of blocks, under **Checks**, and click it. It repeats the job for each version on a list. Use it when your code must work on all of them.\nThe panel on the right shows your blocks as a file. There is a new part called `strategy:`, and below it `matrix:`. That is your list.',
        show: [{ button: 'close' }, { block: 'runCommand' }, { add: 'matrix' }],
        look: 'add **Run on many versions** below the tests.',
        sees: (c) => !!plan(c.builder)?.matrix,
      },
      {
        text: 'Click **Run on many versions** and press **Show settings**. Under **Versions** you see `22, 24`. Leave them there. Tick **Also on Windows**. The tests still run on Linux too.\nPress **Play**. When it is done, press **Open log** below the blocks. Find the line about **Run on many versions**.',
        show: [{ block: 'matrix' }, { field: 'Also on Windows' }, { button: 'play' }, { button: 'log' }],
        pick: { ask: 'How many copies of the job does GitHub run?', options: ['Two: one for each version.', 'Three: two versions and Windows.', 'Four: each version on each system.'], right: 2, why: 'Yes. There are two versions and two systems, and 2 times 2 is 4.' },
      },
      {
        file: true,
        text: 'Press **Close log** below the blocks. Then press **Show all**, in the corner below on the right of the canvas. Now you see every block.\nClick **Run on many versions** again and press **Show settings**. The last box is **Stop the others when one fails**. Remove the tick.\nLook at the line `fail-fast:` in the file. It now says `false`. This means: when one copy fails, the other copies go on.',
        show: [{ button: 'log' }, { button: 'show all' }, { block: 'matrix' }, { field: 'Stop the others when one fails' }],
        look: 'remove the tick at **Stop the others when one fails**.',
        sees: (c) => plan(c.builder)?.['fail-fast'] === false,
      },
      {
        text: 'What if the tick is there? GitHub also does this when you say nothing about it.\nSay the tests on Node.js 22 fail. The tests on Node.js 24 are not done yet.',
        pick: { ask: 'What happens to the tests on Node.js 24?', options: ['GitHub stops them.', 'They go on to the end.', 'They start again.'], right: 0, why: 'Yes. You know that 22 is broken, but you do not know if 24 works.' },
      },
    ],
    parts: [{
      kind: 'builder',
      story: `You have a library. It must work for all your users.\nRun the tests on Node.js **${LIST}**, on Linux and on Windows. Do not use other versions or systems.\nWhen one copy fails, the other copies must go on. Then you see all the problems at once.\nThe code check, \`${CHECK}\`, needs only one version. It runs one time, in its own job.\nSomeone began this work, but it is not right yet.`,
      start: blocks(env, [START, ['checkout'], ['setupNode'], ['matrix', { matrixLang: 'node', versions: '22, 24', onMac: true, stopEarly: true }], CHECKS, ['checkout', {}, 'start'], ['setupNode'], TESTS]),
      answer: blocks(env, [START, ['checkout'], ['setupNode'], CHECKS, ['checkout', {}, 'start'], ['setupNode'], ['matrix', { matrixLang: 'node', versions: LIST, onWindows: true, stopEarly: false }], TESTS]),
      reqs: [
        { id: 'valid', kind: 'valid', text: 'There are no errors.', check: valid, hints: ['Errors are shown in the bar below the blocks. A **Note** there is not an error.', 'Click the bar, then click an error. The page takes you to the block with the problem.', 'Use only one **Run on many versions** block in a job. The same job also needs **Set up Node.js**.'] },
        { id: 'versions', kind: 'file', text: `The tests run on Node.js ${LIST}, and on no other version.`, check: (c) => matrixVersions(c, NODES), where: matrixAt, hints: ['The list of versions works only for the job it is in.', 'Find the **Run on many versions** block. Is it in the same job as the block **Tests**? Then look at **Versions**.', `Click **Run on many versions**, press **Show settings** and then **Remove block**. Click the block **Tests** and add **Run on many versions** again. Write \`${LIST}\` in **Versions**.`] },
        { id: 'systems', kind: 'file', text: 'The tests run on Linux and on Windows.', check: (c) => systems(c, (has) => when(SYSTEMS.every((s) => has.includes(s)), 'The tests do not run on both systems.')), where: matrixAt, hints: ['Linux is always there. You choose only the others.', 'Click **Run on many versions** in the job with the tests, press **Show settings** and look at the boxes.', 'Tick **Also on Windows**.'] },
        { id: 'lint', kind: 'file', text: `\`${CHECK}\` is in its own job and runs one time.`, check: (c) => lintApart(c, 'strategy', 'a list of versions or systems, so it runs many times', lintOf(c)), where: (c) => at(lintOf(c))(c), hints: ['A matrix repeats every block of its job, not only the tests.', 'Look at the job with the block **Check the code**. Which blocks are in it?', 'Click **Run on many versions** in that job, press **Show settings** and then **Remove block**. Keep **Check the code** where it is.'] },
        { id: 'finish', hidden: true, kind: 'file', text: 'The tests fail on one version. The other copies must go on to the end.', check: (c) => eachJob(c, 'test', (job) => (job?.strategy ? when(job.strategy['fail-fast'] === false, 'The first copy that fails stops all the others.') : no('The job with the tests has no list of versions or systems.'))), where: matrixAt, hints: ['Think of a day when one copy fails. If you say nothing, GitHub then stops all the others.', 'Click **Run on many versions** in the job with the tests, press **Show settings** and look at the last box.', 'Remove the tick at **Stop the others when one fails**.'] },
        { id: 'extra', hidden: true, kind: 'file', text: 'The tests must not run on a system that nobody asked for, such as macOS.', check: (c) => systems(c, (has) => when(has.length === SYSTEMS.length && SYSTEMS.every((s) => has.includes(s)), `The tests run on these systems: ${quoted(has.map(String))}.`)), where: matrixAt, hints: ['Every extra copy costs time. Run only the copies that the story asks for.', 'Click **Run on many versions** in the job with the tests. Compare each box with the story.', 'Remove the tick at **Also on macOS**.'] },
      ],
    }],
  };
}
