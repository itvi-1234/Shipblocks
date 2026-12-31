import { blocks, uses } from '../env.ts';
import type { Item } from '../env.ts';
import { clean, find, jobYaml, plays, rights, runs, valid, validFile, when, writes } from '../checks.ts';
import { at, eachJob, FROM_PACKAGE, headOf, quoted, rightsAre } from '../job-checks.ts';
import type { BuilderCase, Env, Lab } from '../types.ts';

const START: Item = ['start', { workflowName: 'Release', fileName: 'release.yml', branches: 'main', onPR: true, defaultBranch: 'main' }];
const WIDE = { contents: 'write', packages: 'write', 'id-token': 'write' };
const CODE: Item = ['checkout'], TESTS: Item = ['runCommand', { name: 'Run the tests', command: './run-tests.sh', isTest: true }];

const file = (env: Env): string => `name: CI
on: push
jobs:
  test:
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    permissions:
      contents: write
    steps:
      - uses: ${uses(env, 'actions/checkout')}
      - run: ./run-tests.sh
`;

export function make(env: Env): Lab {
  const flow = (first: Record<string, unknown>) => blocks(env, [START, ['checkout', first], TESTS, ['githubRelease', FROM_PACKAGE], ['notify']]);
  const canWrite = (c: BuilderCase): boolean => { const n = find(c, { type: 'checkout' })[0], r = n ? rights(c.doc, jobYaml(c, n.id)) : null; return !!r && typeof r === 'object' && r.contents === 'write'; };
  return {
    id: 'rights',
    why: 'A guest gets a key to your front door, but not to your safe. A job on GitHub gets a key to your code too. In this lab you give each job only the small key it needs.',
    words: [
      { word: 'Workflow', means: 'A file with a list of things GitHub does for you, such as running your tests.' },
      { word: 'Job', means: 'One part of a workflow. A job is a group of steps that run on one computer.' },
      { word: 'Permission', means: 'What the key of a job can open. **read** means: only look. **write** means: also change things.' },
      { word: '`contents`', means: 'The permission for your code and your releases.' },
      { word: 'Release', means: 'A page on GitHub that shows one version of your project.' },
      { word: 'Issue', means: 'A note on GitHub about a problem or an idea.' },
    ],
    blocks: ['checkout', 'runCommand', 'githubRelease', 'notify'],
    learn: [
      {
        text: 'The two blocks on the right are a small workflow. **Start** says when to run. **Check out code** gets your code from GitHub. It is the first block of a job.\nThe settings of a job are on its first block. Click **Check out code**. Then press **Show settings**, at the top right of the canvas. A card opens. Find **Job permissions** in it.\nOpen the list **Add a permission…** and choose `contents`. Then change `read` to `write` beside it. Now this job can change your code.',
        work: { kind: 'builder', start: blocks(env, [[START[0], { ...START[1], onTag: true }], CODE]) },
        show: [{ block: 'checkout' }, { field: 'Add a permission' }, { field: 'Access to contents' }],
        look: 'set `contents` to `write` in the block **Check out code**.',
        sees: (c) => !!c.builder && canWrite(c.builder),
      },
      {
        text: 'This job only gets your code. It does not need to change anything. Click **Check out code** and press **Show settings**. Then click the small cross beside `contents` to remove the permission.',
        show: [{ block: 'checkout' }, { field: 'Remove contents' }],
        look: 'remove `contents` in the block **Check out code**.',
        sees: (c) => { const n = c.builder && find(c.builder, { type: 'checkout' })[0]; return !!n && !canWrite(c.builder!); },
      },
      {
        file: true,
        text: 'Now we add a second job. Is a card in front of the blocks? Close it with the cross.\nClick **Check out code**. Then, in the list of blocks, click **Make a GitHub release**. It makes a page for a new version. You need it when you want to show people what is new.\nThe panel on the right shows your workflow as a file. The blue lines are from the new block.\nLook there for the word `permissions:`. The line `contents: write` is below it.',
        show: [{ button: 'close' }, { block: 'checkout' }, { add: 'githubRelease' }, { text: 'contents: write' }],
        pick: { ask: 'Which job can change your code now?', options: ['Both jobs. They share one key.', 'Only the release job. It has `contents: write` in its own list.', 'Only the first job, because it gets the code.'], right: 1, why: 'Yes. Each job has its own key. The release block added `contents: write` to its own job only.' },
      },
      {
        text: 'Now you see a small file without blocks. It has one job.\n`test:` is the name of the job.\n`uses: actions/checkout` gets your code. Most jobs need it first.\n`contents: write` says that the job can change your code.\n`run: ./run-tests.sh` runs the tests. That is all this job does.\nLook at **What the checker says** below the file. It shows the problem. Find the line `contents: write` and change `write` to `read`.',
        work: { kind: 'file', name: 'ci.yml', text: file(env), report: true },
        show: [{ text: 'contents: write' }],
        look: 'change `write` to `read` in the job `test`.',
        sees: (c) => !!c.file && validFile(c.file).mark === 'pass' && clean(c.file, 'permissions').mark === 'pass' && runs(c.file.text.replace(/^\s*- run:/gm, ''), './run-tests.sh'),
      },
    ],
    parts: [{
      kind: 'builder',
      story: 'This workflow has three jobs:\nThe first job gets your code and runs the tests.\nThe second job makes a GitHub release.\nThe third job opens an issue when something fails.\nSomeone gave the test job many permissions, to be sure that it works. Now every program in that job has a big key.\nLeave each job only the permissions it needs. All three jobs must still do their work.',
      start: flow({ jobPermissions: WIDE }),
      answer: flow({}),
      reqs: [
        { id: 'valid', kind: 'valid', text: 'There are no errors.', check: valid, hints: ['Errors are shown in the bar below the blocks.', 'Click an error there. The page takes you to the block with the problem.', 'If you are stuck, press the **Undo** arrow until the error is gone.'] },
        { id: 'test', kind: 'file', text: 'The test job can read your code, and nothing more.', check: (c) => rightsAre(c, 'test', { contents: 'read' }), where: headOf('test'), hints: ['Every program in a job can use the key of that job. A test does not need a big key.', 'Click **Check out code**, the first block of the test job. Then press **Show settings**. Look at **Job permissions**.', 'Click the small cross beside every line under **Job permissions**. The job can still read your code.'] },
        { id: 'pass', kind: 'play', text: 'You push: you send new code to **main**. Then the tests run and the release is made.', check: (c) => plays(c, 'push', 'pass', [['test', 'ok'], ['release', 'ok']]), where: at('release'), hints: ['A smaller key must not stop the work.', 'Choose **Push to the main branch**, press **Play** and watch the release block.', 'Keep **Run a command** with `./run-tests.sh`, and keep **Make a GitHub release**. In the release block, set **Tag** to `version in package.json`.'] },
        { id: 'fail', kind: 'play', text: 'If the tests fail on **main**, the third job opens an issue.', check: (c) => plays(c, 'push', 'fail', [['alert', 'ok']]), where: at('alert'), hints: ['The third job must still see that another job failed.', 'Turn on **Make tests fail**. Choose **Push to the main branch** and press **Play**.', 'Keep **Tell me when it fails**, joined with a line to a block above it.'] },
        { id: 'release', hidden: true, kind: 'file', text: 'A program in the release job wants to change something else than your code and releases. Its key must not open that.', check: (c) => rightsAre(c, 'release', { contents: 'write' }), where: at('release'), hints: ['The job with the tests is not the only job with a key. A big key in another job is just as bad.', 'Click **Make a GitHub release**, press **Show settings** and look at **Job permissions**.', 'Keep this block. If there are lines under its **Job permissions**, remove them. The block adds what it needs by itself.'] },
        {
          id: 'alert', hidden: true, kind: 'file', text: 'The tests fail. The third job must be allowed to open an issue, and to change nothing else.', where: at('alert'),
          check: (c) => eachJob(c, 'alert', (job) => { const w = writes(rights(c.doc, job)); return when(w.length === 1 && w[0] === 'issues', `The job that opens the issue has the **write** permission for ${quoted(w)}.`); }),
          hints: ['Think about what the last job does. It writes an issue on GitHub. It does not change your code.', 'Click **Tell me when it fails** and press **Show settings**. Look at **Where** and at **Job permissions**.', 'Set **Where** to **a GitHub issue**. If there are lines under **Job permissions**, remove them.'],
        },
        { id: 'rule', hidden: true, kind: 'rule', text: 'There is one more job, with a permission that its steps do not use. No job may have that.', check: (c) => clean(c, 'permissions'), where: headOf('test'), hints: ['A permission that nobody uses only helps a thief. That is true for every job, also for one that you added.', 'Click the first block of each job, press **Show settings** and look at **Job permissions**.', 'Remove every line under **Job permissions**. The blocks add what they need by themselves.'] },
      ],
    }],
  };
}
