import { blocks } from '../env.ts';
import type { Item } from '../env.ts';
import { find, jobYaml, order, plays, valid } from '../checks.ts';
import type { Find } from '../checks.ts';
import { TESTS } from '../job-checks.ts';
import type { BuilderCase, Env, Lab } from '../types.ts';

const NOTE = './scripts/coverage-note.sh', CLEAN = './scripts/clean-up.sh', note = { command: NOTE }, clean = { command: CLEAN };
// The settings of a job are on its first block.
const firstOf = (what: { command: string }) => (c: BuilderCase): { node?: string } => { const n = find(c, what)[0]; return { node: c.jobs.find((j) => n && j.blocks.includes(n.id))?.blocks[0] }; };

export function make(env: Env): Lab {
  const START: Item = ['start', { workflowName: 'CI', fileName: 'ci.yml', branches: 'main', onPR: true, defaultBranch: 'main' }];
  const CLEANS: Item = ['runCommand', { name: 'Clean up', command: CLEAN }], AFTER: Item[] = [START, ['checkout'], TESTS];
  const jobs = (noteIf?: string, cleanIf?: string) => blocks(env, [
    ...AFTER,
    ['checkout', noteIf ? { jobIf: noteIf } : {}, 'runCommand', 'co2'], ['runCommand', { name: 'Coverage note', command: NOTE }],
    ['checkout', cleanIf ? { jobIf: cleanIf } : {}, 'runCommand', 'co3'], CLEANS,
  ]);
  const cond = (c: BuilderCase | undefined, what: Find): string => { const n = c && find(c, what)[0]; return n ? String(jobYaml(c, n.id)?.if ?? '') : ''; };
  return {
    id: 'conditions',
    why: 'Some work must not happen every time. You lock the door each evening, but you water the plants only when they are dry. A workflow is the same. Some jobs run always and some only at the right moment. In this lab you tell a job when to run.',
    words: [
      { word: 'Job', means: 'A group of blocks that work together on one computer.' },
      { word: 'Condition', means: 'A small question about a job. If the answer is yes, the job runs. If it is no, GitHub skips the job.' },
      { word: 'Push', means: 'You send your new code to GitHub.' },
      { word: '**main**', means: 'The most important copy of your code.' },
      { word: 'Pull request', means: 'You ask: "please add my changes to main".' },
      { word: 'By hand', means: 'You start the work yourself, with a button on GitHub.' },
    ],
    blocks: ['checkout', 'runCommand'],
    learn: [
      {
        text: "You see two blocks. **Start** says when the work begins. **Check out code** gets your code from GitHub. Here it is a small job. We want it to run only after a push.\nClick **Check out code** and press **Show settings**, at the top right of the canvas. Go down in the card and open **More job settings**. In **Run only if** write `github.event_name == 'push'`. It asks: did a push start this? The two signs `==` mean \"is the same as\".\nChoose **Pull request** next to **Play** and press **Play**. The job is skipped, because this is not a push.",
        work: { kind: 'builder', start: blocks(env, [START, ['checkout']]) },
        show: [{ block: 'checkout' }, { field: 'Run only if' }, { button: 'event' }, { button: 'play' }],
        look: 'write the condition and play a **Pull request** to the end.',
        sees: (c) => /event_name\s*==\s*'push'/.test(cond(c.builder, { type: 'checkout' })) && c.builder?.play?.event === 'pr' && c.builder.play.done,
      },
      {
        text: 'Choose **Push to the main branch** and press **Play**. Now the job runs.\nYou can also start the work by hand. Choose **Run by hand** and press **Play**.',
        show: [{ button: 'event' }, { button: 'play' }, { button: 'event' }, { button: 'play' }],
        pick: { ask: 'What happens when you start it by hand?', options: ['The job runs, because the code is on **main**.', 'The job is skipped, because this is not a push.', 'The job fails.'], right: 1, why: 'Yes. The condition asks only one thing: was it a push? A start by hand is not a push.' },
      },
      {
        text: 'Here is a new small canvas with two jobs. The first job is the one you know, with one more block. It is a **Run a command** block. It runs a command that you write, such as your tests. Its name is **Tests**.\nNew are the two blocks below it. They are the second job, **Clean up**. A line goes from the tests to it, so it waits for them.\nTurn on **Make tests fail** next to **Play** and press **Play**.',
        work: { kind: 'builder', start: blocks(env, [...AFTER, ['checkout', {}, ['start', 'runCommand'], 'co2'], CLEANS]) },
        show: [{ button: 'fail' }, { button: 'play' }],
        pick: { ask: 'What happens to **Clean up**?', options: ['It runs all the same.', 'It runs before the tests.', 'It is skipped, because the tests failed.'], right: 2, why: 'Yes. A job normally runs only when the jobs before it went well.' },
      },
      {
        text: 'But you want to clean up every time, also after a problem.\nThe settings of a job are on its first block. Click the lower **Check out code** block and press **Show settings**. Open **More job settings** and write `always()` in **Run only if**. It means: run this job in any case.\nLeave **Make tests fail** on and press **Play**. The tests fail, but **Clean up** still runs.',
        show: [{ block: 'checkout', n: 2 }, { field: 'Run only if' }, { button: 'play' }],
        look: 'write `always()`, leave **Make tests fail** on and play to the end.',
        sees: (c) => /always\(\)/.test(cond(c.builder, clean)) && !!c.builder?.play?.done && c.builder.play.fail,
      },
      {
        text: "This page cannot read every condition. Let us see what it does then.\nClick the lower **Check out code** block again and press **Show settings**. In **Run only if** remove `always()` and write `startsWith(github.ref, 'refs/heads/main')`. It asks: does the name of the branch begin with main? Turn **Make tests fail** off and press **Play**.\nThen press **Open log** below the blocks. Look for the line about the job **Clean up** near the end.",
        show: [{ block: 'checkout', n: 2 }, { field: 'Run only if' }, { button: 'fail' }, { button: 'play' }, { button: 'log' }],
        pick: { ask: 'What does the log say about the job **Clean up**?', options: ['It runs.', 'The preview cannot tell if it runs.', 'It is skipped.'], right: 1, why: 'Yes. GitHub can read this condition, but our preview cannot. So use short ones in the test.' },
      },
    ],
    parts: [{
      kind: 'builder',
      story: `Two jobs come after the tests. Each one has its own rule.\n**Coverage note** writes a short note about the tests. It runs \`${NOTE}\`. Do this only for a push to **main**. Do not do it for a pull request or for a run by hand. Do not do it when the tests failed.\n**Clean up** removes old test files. It runs \`${CLEAN}\`. Do this after the tests, every time. Also do it when the tests failed.\nThe blocks are ready. The rules are still missing.`,
      start: jobs(),
      answer: jobs("github.event_name == 'push' && github.ref == 'refs/heads/main'", 'always()'),
      reqs: [
        { id: 'valid', kind: 'valid', text: 'There are no errors.', check: valid, hints: ['Errors are shown in the bar below the blocks.', 'Click the bar, then click an error. The page takes you to the block with the problem.', 'Look at the text in **Run only if**. Put single quotes around words, as in `\'push\'`. If you are stuck, press the **Undo** arrow.'] },
        { id: 'push', kind: 'play', text: 'After a push to **main** with good tests, both commands run.', check: (c) => plays(c, 'push', 'pass', [[note, 'ok'], [clean, 'ok']]), where: firstOf(clean), hints: ['A condition can also stop a job when you want it to run.', 'Choose **Push to the main branch** and press **Play**. Which of the two jobs is skipped?', "For the note, write `github.event_name == 'push'` in **Run only if**. For the clean-up, write `always()`."] },
        { id: 'pr', kind: 'play', text: 'For a pull request, the note is skipped. The clean-up runs.', check: (c) => plays(c, 'pr', 'pass', [[note, 'skip'], [clean, 'ok']]), where: firstOf(note), hints: ['Ask what started the run.', 'Click the first block of the **Coverage note** job and press **Show settings**. Open **More job settings** and look at **Run only if**.', "Write `github.event_name == 'push'` there."] },
        { id: 'fail', kind: 'play', text: 'If the tests fail, the clean-up still runs.', check: (c) => plays(c, 'push', 'fail', [[clean, 'ok']]), where: firstOf(clean), hints: ['A job without a condition is skipped when the job before it failed.', 'Click the first block of the **Clean up** job and press **Show settings**. Open **More job settings** and look at **Run only if**.', 'Write `always()` for the clean-up job.'] },
        { id: 'hand', hidden: true, kind: 'play', text: 'Someone starts the run by hand. The note must be skipped.', check: (c) => plays(c, 'hand', 'pass', [[note, 'skip']]), where: firstOf(note), hints: ['There is more than one way to start a run. The name of the branch does not tell you which one it was.', 'Try every choice next to **Play**. Look at the **Coverage note** job each time.', "In **Run only if** of the note job write `github.event_name == 'push'`. A run by hand is not a push."] },
        { id: 'bad', hidden: true, kind: 'play', text: 'You push to **main** and the tests fail. The note must be skipped.', check: (c) => plays(c, 'push', 'fail', [[note, 'skip']]), where: firstOf(note), hints: ['`always()` really means always, also after a problem. Not every job wants that.', 'Turn on **Make tests fail** and play a push to **main**. Look at both jobs after the tests.', "In **Run only if** of the **Coverage note** job, remove `always()`. Write only `github.event_name == 'push'`."] },
        { id: 'order', hidden: true, kind: 'order', text: 'The tests are still working. The clean-up must wait until they are done.', check: (c) => order(c, clean, 'test'), where: firstOf(clean), hints: ['If you clean up too early, the tests may still need the files.', 'Look at the line above the first block of the **Clean up** job. Where does it come from?', 'Draw a line from the block **Tests** to the first block of the **Clean up** job.'] },
      ],
    }],
  };
}
