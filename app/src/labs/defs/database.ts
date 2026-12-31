import { blocks } from '../env.ts';
import type { Item } from '../env.ts';
import { above, find, jobIndex, missing, nameOf, valid, when } from '../checks.ts';
import { at, CHECK, CHECKS, databaseUrl, hasPostgres, lintApart, lintOf, postgresIs, TESTS } from '../job-checks.ts';
import type { BuilderCase, Env, Lab, Line } from '../types.ts';

// Still supported by Postgres, and not the version a new block starts with, so the card must be read.
export const POSTGRES = '17';
// Another one for the steps, so the task is not done by repeating them.
const OTHER = '16';
const START: Item = ['start', { workflowName: 'CI', fileName: 'ci.yml', branches: 'main', onPR: true, defaultBranch: 'main' }];
const db = at({ type: 'services' });

// The code check and the tests are in two jobs.
function ownJob(c: BuilderCase): Line {
  const lint = lintOf(c), checks = find(c, lint), tests = find(c, 'test').map((n) => jobIndex(c, n.id));
  return checks.length ? when(!checks.some((n) => tests.includes(jobIndex(c, n.id))), `The ${nameOf(c, lint)} and the tests are in the same job.`) : missing(c, lint);
}

export function make(env: Env): Lab {
  const flow = (lint: Item[], test: Item[]) => blocks(env, [START, ['checkout'], ...lint, CHECKS, ['checkout', {}, 'start'], ...test, TESTS]);
  return {
    id: 'database',
    why: 'Many projects keep their data in a database, and the tests need one too. The computer from GitHub is new and has no database, so you must ask for one. In this lab you put a database beside your tests.',
    words: [
      { word: 'Database', means: 'A program that keeps data, such as a list of users.' },
      { word: 'Postgres', means: 'The name of a database that many projects use. It has versions, such as 17 and 18.' },
      { word: 'Job', means: 'A group of blocks that work together on one computer.' },
      { word: 'Variable', means: 'A name with a value. Your tests can ask for the value by its name.' },
      { word: '`DATABASE_URL`', means: 'The name of the variable with the address of the database. The tests use that address to find it.' },
      { word: '`latest`', means: 'A word for "the newest version". It can be another version tomorrow.' },
    ],
    blocks: ['checkout', 'runCommand', 'services'],
    learn: [
      {
        text: 'You see two blocks. **Start** says when the work begins. **Check out code** gets your code from GitHub. Let us run the tests on it.\nClick **Check out code**. Then click **Run a command** in the list of blocks on the left. It runs a command that you write, such as your tests.\nNow press **Show settings**, at the top right of the canvas. A card opens. In **Step name** write `Tests`. In **Command** remove the old text and write `./run-tests.sh`.',
        show: [{ block: 'checkout' }, { add: 'runCommand' }, { field: 'Step name' }, { field: 'Command' }],
        work: { kind: 'builder', start: blocks(env, [START, ['checkout']]) },
        look: 'add **Run a command** and write `./run-tests.sh` in **Command**.',
        sees: (c) => !!c.builder && above(c.builder, { type: 'checkout' }, { command: './run-tests.sh' }).mark === 'pass',
      },
      {
        file: true,
        text: 'These tests need a database.\nIs a card in front of the blocks? Close it with the cross.\nClick **Run a command** on the canvas. Then find **Database for tests** in the list of blocks, under **Checks**, and click it. It starts an empty database beside your tests. Use it when your tests must save or read data.\nThe panel on the right shows your blocks as a file. Below `services:` is the database. The line with `DATABASE_URL` gives its address to your tests.',
        show: [{ button: 'close' }, { block: 'runCommand' }, { add: 'services' }],
        look: 'add **Database for tests** below the tests.',
        sees: (c) => !!c.builder && hasPostgres(c.builder).mark === 'pass',
      },
      {
        text: `A database has versions. Use the same version as your real project.\nClick **Database for tests**, press **Show settings** and look at **Version**. Say your project has version ${OTHER}. Remove the old number and write \`${OTHER}\`.`,
        show: [{ block: 'services' }, { field: 'Version' }],
        look: `write \`${OTHER}\` in **Version**.`,
        sees: (c) => !!c.builder && postgresIs(c.builder, OTHER).mark === 'pass',
      },
      {
        text: 'Now make a second job. First click an empty place on the canvas. Now no block has a blue frame, so the next block stands alone. Then click **Check out code** in the list.\nClick the small circle at the bottom of **Start**. Then click the new block. A line joins them.\nNow there are two jobs. Each one has its own color and its own computer. The database is in the job with the tests.',
        show: [{ button: 'empty' }, { add: 'checkout' }, { circle: 'start' }, { block: 'checkout', n: 2 }],
        pick: { ask: 'Can the second job use this database?', options: ['Yes. All jobs use the same database.', 'No. A database belongs to one job.', 'Yes, but only when the tests are done.'], right: 1, why: 'Yes. GitHub starts the database beside one job. Other jobs cannot use it. When that job ends, the database is gone.' },
      },
    ],
    parts: [{
      kind: 'builder',
      story: `Your tests need a database. Someone added one, but the tests cannot find it.\nThe tests need **Postgres ${POSTGRES}**. Use this version and not \`latest\`.\nThe tests read the address from \`DATABASE_URL\`.\nThe code check, \`${CHECK}\`, stays in its own job. It does not need a database.`,
      start: flow([['services', { pgVersion: 'latest', envName: 'PG_URL' }]], []),
      answer: flow([], [['services', { pgVersion: POSTGRES }]]),
      reqs: [
        { id: 'valid', kind: 'valid', text: 'There are no errors.', check: valid, hints: ['Errors are shown in the bar below the blocks.', 'Click the bar, then click an error. The page takes you to the block with the problem.', 'If you are stuck, press the **Undo** arrow until the error is gone.'] },
        { id: 'service', kind: 'file', text: 'The job with the tests has a Postgres database.', check: hasPostgres, where: at('test'), hints: ['A database works for one job only. Other jobs cannot use it.', 'Find the **Database for tests** block. Is it in the same job as the block **Tests**?', 'Click **Database for tests**, press **Show settings** and then **Remove block**. Then click the block **Tests** and add **Database for tests** again. Under **Database** choose Postgres.'] },
        { id: 'address', kind: 'file', text: 'The tests find the address of this database in `DATABASE_URL`.', check: databaseUrl, where: db, hints: ['The tests ask for one name. If the address has another name, they do not find it.', 'Click **Database for tests**, press **Show settings** and look at **Name of the variable with its address**.', 'Leave that box empty, or write `DATABASE_URL`. If you wrote `DATABASE_URL` under **Variables** in **More job settings**, remove it there.'] },
        { id: 'lint', kind: 'side by side', text: `\`${CHECK}\` is in its own job, not in the job with the tests.`, check: ownJob, where: (c) => at(lintOf(c))(c), hints: ['One chain of blocks is one job. For two jobs you need two chains.', 'Look at the blocks **Check the code** and **Tests**. Are they in the same chain?', `Click **Check the code**, press **Show settings** and then **Remove block**. Click an empty place and add **Check out code**. Draw a line from **Start** to it. Below it add **Run a command** and write \`${CHECK}\` in **Command**.`] },
        { id: 'version', hidden: true, kind: 'file', text: `Tomorrow there is a new Postgres. The tests must still use version ${POSTGRES}.`, check: (c) => postgresIs(c, POSTGRES), where: db, hints: ['A new block does not know which version your project needs. And `latest` can be another version tomorrow.', 'Click **Database for tests** in the job with the tests, press **Show settings** and look at **Version**.', `Write \`${POSTGRES}\` in **Version**.`] },
        { id: 'spare', hidden: true, kind: 'file', text: `\`${CHECK}\` must not wait for a database that it does not need.`, check: (c) => lintApart(c, 'services', 'a database, but it does not need one', lintOf(c)), where: (c) => at(lintOf(c))(c), hints: ['A job with a database waits until the database is ready. That takes time, so ask for one only where you need it.', 'Look at the job with the block **Check the code**. Which blocks are in it?', 'Click **Database for tests** in that job, press **Show settings** and then **Remove block**. Keep **Check the code** where it is.'] },
      ],
    }],
  };
}
