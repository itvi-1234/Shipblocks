import { blocks } from '../env.ts';
import type { Item } from '../env.ts';
import { all, plays, starts, valid } from '../checks.ts';
import type { BuilderCase, Env, Lab } from '../types.ts';

// Kept small: one block that gets the code, and in the test one that runs the tests.
const CODE: Item[] = [['checkout']], TESTS: Item[] = [...CODE, ['runCommand', { name: 'Run the tests', command: './run-tests.sh', isTest: true }]];
export const startNode = (c: BuilderCase): { node?: string } => ({ node: c.graph.nodes.find((n) => n.type === 'start')?.id });

export function make(env: Env): Lab {
  const flow = (start: Record<string, unknown>, rest = TESTS) => blocks(env, [['start', { workflowName: 'Test', fileName: 'test.yml', defaultBranch: 'main', ...start }], ...rest]);
  return {
    id: 'events',
    why: 'GitHub can run your tests for you, so you do not have to remember it. But GitHub does not guess when to do that. You must tell it: "run when this happens". In this lab you choose when.',
    words: [
      { word: 'Workflow', means: 'A file with a list of things GitHub does for you, such as running your tests.' },
      { word: 'Run', means: 'One time that GitHub does the things in a workflow.' },
      { word: 'Branch', means: 'A copy of your code where you can change things safely. The most important one is often called **main**.' },
      { word: 'Push', means: 'You send your new code to GitHub.' },
      { word: 'Pull request', means: 'You ask: "please add my changes to main". Others can look at them first.' },
      { word: 'Event', means: 'Something that happens on GitHub, such as a push or a pull request. An event can start a run.' },
    ],
    blocks: ['checkout', 'runCommand'],
    learn: [
      {
        text: 'The two blocks on the right are a small workflow. **Start** says when to run. **Check out code** gets your code from GitHub.\nLook at the list next to the **Play** button. It has the things that can happen on GitHub. Now it says **Push to the main branch**. That is what we want.\nPress **Play**. This is only a preview. Nothing happens on GitHub.',
        show: [{ button: 'play' }],
        work: { kind: 'builder', start: flow({ branches: 'main', onManual: true }, CODE) },
        look: 'press **Play** and wait until both blocks are done.',
        sees: (c) => c.builder?.play?.event === 'push' && c.builder.play.done,
      },
      {
        text: 'Now choose **Push to another branch** in the list next to **Play**. Press **Play** again. This time nothing runs. The bar below the blocks tells you why.',
        show: [{ button: 'event' }, { button: 'play' }],
        pick: {
          ask: 'Why does nothing run?',
          options: ['**Check out code** is broken.', '**Start** has a list of branches, and this branch is not on it.', 'GitHub only runs workflows for pull requests.'],
          right: 1, why: 'Yes. Only **main** is on the list. A push to any other branch does nothing.',
        },
      },
      {
        text: 'We also want a run for pull requests. Then you can see a problem before the change gets into **main**.\nClick the **Start** block. Then press **Show settings**, at the top right of the canvas. A card opens. Tick the box **On a pull request**. Then choose **Pull request** next to **Play** and press **Play**.',
        show: [{ block: 'start' }, { field: 'On a pull request' }, { button: 'event' }, { button: 'play' }],
        look: 'tick **On a pull request**, then play a **Pull request** to the end.',
        sees: (c) => !!c.builder?.flow?.pr && c.builder.play?.event === 'pr' && c.builder.play.done,
      },
      {
        file: true,
        text: 'You can also start a workflow yourself, with a button on GitHub. That is called "by hand".\nThe panel on the right shows your workflow as a file. The blocks write it for you.\nClick **Start**, press **Show settings** and remove the tick at **By hand from the Actions tab**. Watch the top of the file. One line goes away.',
        show: [{ block: 'start' }, { field: 'By hand from the Actions tab' }],
        look: 'remove the tick at **By hand from the Actions tab**.',
        sees: (c) => !!c.builder?.flow && !c.builder.flow.hand,
      },
      {
        file: true,
        text: 'One line is gone from the file. Did you not see which one? Look at the top of the file and press the **Undo** arrow. The line comes back.',
        show: [{ button: 'undo' }],
        pick: { ask: 'Which line was it?', options: ['`push:`', '`runs-on:`', '`workflow_dispatch:`'], right: 2, why: 'Yes. `workflow_dispatch` is the name GitHub uses for "start by hand". With this line, GitHub shows a **Run workflow** button.' },
      },
    ],
    parts: [{
      kind: 'builder',
      story: 'Your team has a wish list:\nRun the tests for every pull request.\nRun the tests for every push to **main**.\nDo not run for a push to any other branch.\nLet people start it by hand.\nThere is one new block, **Run a command**. It runs the tests. You only need to change **Start**.',
      start: flow({ branches: 'dev', onManual: false }),
      answer: flow({ branches: 'main', onPR: true, onManual: true }),
      reqs: [
        { id: 'valid', kind: 'valid', text: 'There are no errors.', check: valid, hints: ['Errors are shown in the bar below the blocks.', 'Click an error there. The page takes you to the block with the problem.', 'If you are stuck, press the **Undo** arrow until the error is gone.'] },
        { id: 'main', kind: 'starts', text: 'A push to **main** runs the tests.', check: (c) => all(starts(c, { push: 'main' }), () => plays(c, 'push', 'pass', [['test', 'ok']])), where: startNode, hints: ['A push starts a run only when its branch is on the list.', 'Click the **Start** block, press **Show settings** and look at **Branches**.', 'Write `main` in **Branches**. Keep the **Run a command** block with `./run-tests.sh`, joined with a line to the block above it.'] },
        { id: 'pr', kind: 'starts', text: 'A pull request runs the tests.', check: (c) => all(starts(c, 'pr'), () => plays(c, 'pr', 'pass', [['test', 'ok']])), where: startNode, hints: ['A pull request is not a push. You must turn it on by itself.', 'Click the **Start** block, press **Show settings** and look at the boxes.', 'Tick the box **On a pull request**. Then click **Check out code** and press **Show settings**. If there is text in **Run only if**, remove it.'] },
        { id: 'hand', kind: 'starts', text: 'People can start it by hand.', check: (c) => starts(c, 'hand'), where: startNode, hints: ['The button on GitHub only shows when you turn it on.', 'Click the **Start** block, press **Show settings** and look at the boxes.', 'Tick the box **By hand from the Actions tab**.'] },
        { id: 'feature', hidden: true, kind: 'starts', text: 'Someone pushes to a branch called **feature/login**. Nothing must run.', check: (c) => starts(c, { push: 'feature/login' }, false), where: startNode, hints: ['A star in the list means "any name". Two stars mean every branch.', 'Click the **Start** block, press **Show settings** and look at **Branches**.', 'Write only `main` there, without stars.'] },
        { id: 'dev', hidden: true, kind: 'starts', text: 'Someone pushes to a branch called **dev**. Nothing must run.', check: (c) => starts(c, { push: 'dev' }, false), where: startNode, hints: ['Every branch on the list starts a run.', 'Click the **Start** block, press **Show settings** and look at **Branches**.', 'Remove `dev` from the list. A star must go too, because it also means dev.'] },
      ],
    }],
  };
}
