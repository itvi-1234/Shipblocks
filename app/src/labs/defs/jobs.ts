import { blocks } from '../env.ts';
import type { Item } from '../env.ts';
import type { GraphNode } from '../../builder/core/types.ts';
import { above, all, find, jobIndex, missing, no, order, PASS, plays, runs, sideBySide, valid, waits } from '../checks.ts';
import type { Find } from '../checks.ts';
import { at, CHECK, CHECKS, lintOf, packedPath, propsOf, TESTS } from '../job-checks.ts';
import type { BuilderCase, Env, Lab, Line } from '../types.ts';

const PACK = './pack.sh', NPM_PACK = 'npm pack', FILE = 'library.tgz';
const SAVE = { type: 'saveFiles' };
const START: Item = ['start', { workflowName: 'CI', fileName: 'ci.yml', branches: 'main', onPR: true, defaultBranch: 'main' }];
const PACKS: Item = ['runCommand', { name: 'Pack', command: PACK }];
// npm pack makes a .tgz file too, so it counts as well.
const packOf = (c: BuilderCase): Find => ({ command: !find(c, { command: PACK }).length && find(c, { command: NPM_PACK }).length ? NPM_PACK : PACK });
const packAt = (c: BuilderCase): { node?: string } => at(packOf(c))(c);
// Does a line of Save files stand for library.tgz? A star means any name.
const holdsFile = (path: string): boolean => path.split('\n').some((x) => new RegExp('^' + x.trim().split('/').at(-1)!.split('*').map((t) => t.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$').test(FILE));

function waitsForTests(c: BuilderCase): Line {
  const pack = packOf(c);
  return all(order(c, pack, 'test'), () => plays(c, 'push', 'fail', [[pack, 'skip'], [lintOf(c), 'ok']]), () => plays(c, 'push', 'pass', [[pack, 'ok']]));
}
function savesPack(c: BuilderCase): Line {
  const saves = find(c, SAVE), pack = packOf(c);
  if (!saves.length) return missing(c, SAVE);
  return all(above(c, pack, SAVE), () => {
    const packs = find(c, pack).map((n) => ({ job: jobIndex(c, n.id), command: String(propsOf(c, n).command ?? '') }));
    const path = (n: GraphNode): string => String(propsOf(c, n).path ?? '');
    // The script leaves its file where npm pack does: beside the code, not in a folder.
    const good = (p: string, command: string): boolean => (runs(command, NPM_PACK) ? packedPath(p, command) : holdsFile(p) && packedPath(p, NPM_PACK));
    if (saves.some((n) => packs.some((p) => p.job === jobIndex(c, n.id) && good(path(n), p.command)))) return PASS;
    return no(packs.every((p) => /--dry-run/.test(p.command)) ? 'With `--dry-run`, `npm pack` only shows what it would do. It makes no file.'
      : `**Save files** looks for \`${path(saves[0]!).trim() || 'nothing'}\`. The packed file is not there.`);
  });
}

export function make(env: Env): Lab {
  const CODE: Item = ['checkout', {}, 'start'];
  return {
    id: 'jobs',
    why: 'Think of cooks in a kitchen. Two cooks can work at the same time, but the one who serves must wait for both. In this lab you choose what GitHub does at the same time and what must wait.',
    words: [
      { word: 'Machine', means: 'A computer that GitHub gives you for a short time. It is new each time and has none of your files.' },
      { word: 'Job', means: 'A group of blocks that work on one machine, from top to bottom.' },
      { word: 'Command', means: 'A line of text that tells a computer what to do. `./run-tests.sh` is one. It runs your tests.' },
      { word: 'Skipped', means: 'GitHub did not start it and went on without it.' },
    ],
    blocks: ['checkout', 'runCommand', 'saveFiles'],
    learn: [
      {
        text: 'You see two blocks. **Start** says when the work begins. **Check out code** gets your code from GitHub.\nLet us run the tests after it. Click **Check out code**. Then click **Run a command** in the list of blocks on the left. This block runs a command that you write. Use it for your tests and other scripts.\nNow press **Show settings**, at the top right of the canvas. A card with the settings of the new block opens. In **Step name** write `Tests`. In **Command** remove the old text and write `./run-tests.sh`.\nBlocks that go one below the other are one job.',
        show: [{ block: 'checkout' }, { add: 'runCommand' }, { field: 'Step name' }, { field: 'Command' }],
        work: { kind: 'builder', start: blocks(env, [START, CODE]) },
        look: 'add **Run a command** and write `./run-tests.sh` in **Command**.',
        sees: (c) => !!c.builder && above(c.builder, { type: 'checkout' }, { command: './run-tests.sh' }).mark === 'pass',
      },
      {
        text: 'Now make a second job beside it.\nFirst click an empty place on the canvas. Now no block has a blue frame, so the next block stands alone.\nThen click **Check out code** in the list. The new block is not joined to anything yet.\nClick the small circle at the bottom of **Start**. Then click the new block. Now a line joins them.\nClick the new block again, and then **Run a command** in the list. Press **Show settings**. In **Step name** write `Check the code`. In **Command** remove the old text and write `./check-code.sh`.',
        show: [{ button: 'empty' }, { add: 'checkout' }, { circle: 'start' }, { block: 'checkout', n: 2 }, { block: 'checkout', n: 2 }, { add: 'runCommand' }, { field: 'Step name' }, { field: 'Command' }],
        look: 'make a second job that runs `./check-code.sh`.',
        sees: (c) => !!c.builder && sideBySide(c.builder, lintOf(c.builder), 'test').mark === 'pass',
      },
      {
        text: 'Now there are two chains of blocks below **Start**. Each chain is a job with its own color.\nPress **Play** and watch. Both jobs work at the same time, each on its own machine.',
        show: [{ button: 'play' }],
        pick: { ask: 'Why does each job begin with **Check out code**?', options: ['Its machine is new and has none of your files.', 'The first job used up the code.', '**Start** needs two blocks.'], right: 0, why: 'Yes. A new job gets a new machine. So each job must get your code again.' },
      },
      {
        text: 'A job can also wait for another job. Here is a small canvas with one job that runs the tests.\nClick **Check out code** in the list. The new block is not joined yet.\nClick the small circle of **Start**, then the new block. Now click the small circle of **Run a command**, then the new block again.\nThe new block now has two lines above it. A block with two lines begins a new job. This job waits for the tests.',
        work: { kind: 'builder', start: blocks(env, [START, CODE, TESTS]) },
        show: [{ add: 'checkout' }, { circle: 'start' }, { block: 'checkout', n: 2 }, { circle: 'runCommand' }, { block: 'checkout', n: 2 }],
        look: 'draw two lines to the new block: from **Start**, then from **Run a command**.',
        sees: (c) => {
          const jobs = c.builder?.jobs ?? [], t = c.builder ? find(c.builder, 'test')[0] : undefined;
          return !!t && jobs.some((_, i) => waits(jobs, i, jobIndex(c.builder!, t.id)));
        },
      },
      {
        text: 'What happens when the tests fail? Next to **Play** you see **Make tests fail**. Turn it on and press **Play**.\nWatch the lowest block.',
        show: [{ button: 'fail' }, { button: 'play' }],
        pick: { ask: 'What happens to the job that waits?', options: ['It runs all the same.', 'It is skipped, because the tests failed.', 'It runs the tests again.'], right: 1, why: 'Yes. A job runs only when the jobs it waits for went well.' },
      },
      {
        text: 'When a job ends, its machine is gone. The files on it are gone too. To keep a file, you need **Save files**. This block puts the file on GitHub.\nSay the tests write a file called `report.txt`. Click **Run a command**. Then click **Save files** in the list.\nPress **Show settings**. In **Files or folder** remove the old text and write `report.txt`.',
        show: [{ block: 'runCommand' }, { add: 'saveFiles' }, { field: 'Files or folder' }],
        look: 'put **Save files** below the tests and write `report.txt` in **Files or folder**.',
        sees: (c) => !!c.builder && above(c.builder, 'test', { type: 'saveFiles' }).mark === 'pass' && find(c.builder, { type: 'saveFiles' }).some((n) => /report\.txt/.test(String(propsOf(c.builder!, n).path ?? ''))),
      },
    ],
    parts: [{
      kind: 'builder',
      story: `Your code is a library. That is code for other projects. Now all the work is in one long job, and that is slow. You want three jobs:\nOne job checks the code with \`${CHECK}\`.\nOne job runs the tests with \`./run-tests.sh\`, at the same time.\nThe last job runs \`${PACK}\`. This puts the library into one file, \`${FILE}\`. It runs only when the other two went well. It also saves the file on GitHub, so people can download it.\nA tip for the lines: when you begin a new job, first draw the line from **Start**. Then draw the other lines.`,
      start: blocks(env, [START, CODE, CHECKS, TESTS, PACKS]),
      answer: blocks(env, [START, CODE, CHECKS, CODE, TESTS, ['checkout', {}, ['start', 'runCommand', 'runCommand2']], PACKS, ['saveFiles', { artifact: 'package', path: FILE }]]),
      reqs: [
        { id: 'valid', kind: 'valid', text: 'There are no errors.', check: valid, hints: ['Each job gets a new machine. It needs your code again.', 'Click the bar below the blocks. **Fix** is an error. **Check** is only a warning and may stay. Click a line there to go to its block.', 'Put **Check out code** first in each job.'] },
        { id: 'beside', kind: 'side by side', text: `\`${CHECK}\` and the tests are in two jobs. They do not wait for each other.`, check: (c) => sideBySide(c, lintOf(c), 'test'), where: (c) => at(lintOf(c))(c), hints: ['One chain of blocks is one job. For two jobs you need two chains.', 'Look at the block with the name **Check the code**. Is it in the same chain as the tests?', `Click **Check the code**, press **Show settings** and then **Remove block**. Click an empty place and add **Check out code**. Draw a line from **Start** to it. Below it add **Run a command** and write \`${CHECK}\` in **Command**.`] },
        { id: 'after', kind: 'play', text: `The job with \`${PACK}\` waits for the tests. It runs when they pass. It is skipped when they fail, but the code check still runs.`, check: waitsForTests, where: packAt, hints: ['A job waits for every job that has a line to it. It runs only when those jobs went well.', `Look at the first block of the job with \`${PACK}\`. Follow the lines above it. Then press **Play** two times: once with **Make tests fail** on and once with it off.`, `Remove the block with \`${PACK}\`. Click an empty place and add **Check out code**. Draw a line to it from **Start**, and then one from each job it must wait for. Below it add **Run a command** and write \`${PACK}\` in **Command**.`] },
        { id: 'saved', kind: 'same job', text: `The job with \`${PACK}\` also saves a file on GitHub.`, check: (c) => (find(c, SAVE).length ? above(c, packOf(c), SAVE) : missing(c, SAVE)), where: packAt, hints: ['When a job ends, its files are gone. Save the file before that.', `Look below the block with \`${PACK}\`. Is there a **Save files** block?`, `Click the block with \`${PACK}\` and add **Save files**. In **Files or folder** write the file you want to keep.`] },
        { id: 'lint', hidden: true, kind: 'order', text: `The tests are fine, but the code check finds a mistake. \`${PACK}\` must not run.`, check: (c) => order(c, packOf(c), lintOf(c)), where: packAt, hints: ['A job does not see a problem in a job that it does not wait for.', `Look at the first block of the job with \`${PACK}\`. Follow every line above it. Which jobs do you come to?`, `Draw a line from the block with \`${CHECK}\` to the first block of the job with \`${PACK}\`. Keep the other lines.`] },
        { id: 'file', hidden: true, kind: 'file', text: `Someone wants to download the library. The saved file must be \`${FILE}\`.`, check: savesPack, where: at(SAVE), hints: ['**Save files** keeps only what you name. A wrong name saves nothing useful.', 'Click **Save files**, press **Show settings** and look at **Files or folder**. Is it the file that the story talks about?', `In **Files or folder** remove the old text and write \`${FILE}\`, without a folder in front. Keep \`${PACK}\` in the block above it.`] },
      ],
    }],
  };
}
