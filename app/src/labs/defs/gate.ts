import { blocks } from '../env.ts';
import type { Item } from '../env.ts';
import { all, clean, find, jobYaml, missing, order, plays, rights, valid, when } from '../checks.ts';
import type { Find } from '../checks.ts';
import type { BuilderCase, Env, Lab, Line } from '../types.ts';

const START: Item = ['start', { workflowName: 'Release', fileName: 'release.yml', branches: 'main', onPR: true, defaultBranch: 'main' }];
const TESTS: Item[] = [['checkout'], ['runCommand', { name: 'Run the tests', command: './run-tests.sh', isTest: true }]];
const npm: Find = { type: 'npmPublish' };
const at = (what: Find) => (c: BuilderCase): { node?: string } => ({ node: find(c, what)[0]?.id });
export function alertWrites(c: BuilderCase): Line {
  const n = find(c, 'alert')[0];
  if (!n) return missing(c, 'alert');
  const r = rights(c.doc, jobYaml(c, n.id));
  return when(r === 'write-all' || (!!r && typeof r === 'object' && r.issues === 'write'), 'The job of the **Tell me when it fails** block has no permission to write issues.');
}
// An alert sees only the jobs it waits for.
export const alertWaits = (c: BuilderCase): Line => all(order(c, 'alert', 'test'), () => order(c, 'alert', 'lint'));

export function make(env: Env): Lab {
  return {
    id: 'gate',
    why: 'When a bad version is on npm, people install it. You cannot put a good one in its place with the same number. So you need a guard at the door, who lets out only a package that passed all checks.',
    words: [
      { word: 'Workflow', means: 'A file with a list of things GitHub does for you, such as running your tests. One time that GitHub does them is called a **run**.' },
      { word: 'Pull request', means: 'You ask: "please add my changes to **main**". Others can look at them first. **main** is the most important copy of your code.' },
      { word: 'Package', means: 'Code that other people can install and use. npm is a website for JavaScript packages. When you put your package there, you **publish** it.' },
      { word: 'Job', means: 'A group of steps that run one after the other on one computer. A job has a list of **permissions**. They say what the job may do on GitHub.' },
      { word: 'Lint', means: 'A tool that reads your code and shows mistakes and bad style. It does not run your code.' },
      { word: 'Issue', means: 'A note on the GitHub page of your project. People use it to write about a problem.' },
    ],
    blocks: ['checkout', 'setupNode', 'npmCi', 'runCommand', 'checkCode', 'npmPublish', 'notify'],
    learn: [
      {
        text: 'The two blocks on the right are a small workflow. **Start** says when to run. **Publish to npm** gets your code and puts the package on npm.\nChoose **Pull request** next to **Play** and press **Play**.\nThis is only a preview. Nothing is really published.',
        work: { kind: 'builder', start: blocks(env, [START, ['npmPublish']]) },
        show: [{ button: 'event' }, { button: 'play' }],
        look: 'play a **Pull request** to the end.',
        sees: (c) => c.builder?.play?.event === 'pr' && c.builder.play.done,
      },
      {
        text: '**Publish to npm** was skipped. That means GitHub did not run it. So nothing was published. The text below the blocks says why.',
        show: [{ button: 'log' }],
        pick: { ask: 'Why was nothing published?', options: ['The block publishes only from **main**, not from a pull request.', 'The tests failed.', 'The package has no new version.'], right: 0, why: 'Yes. A pull request is still a question: "may I add this?" So nothing goes to npm yet.' },
      },
      {
        text: 'Now there are two new blocks in the middle. **Check out code** gets your code. **Run a command** runs your tests. Publishing waits for them.\nLet us see a bad day. The tests fail on **main**.\nNext to **Play** you see **Push to the main branch**. That is what we want. Turn on the switch **Make tests fail**. Then press **Play**.\n**Publish to npm** is skipped again. This time the reason is that the tests failed.',
        work: { kind: 'builder', start: blocks(env, [START, ...TESTS, ['npmPublish']]) },
        show: [{ button: 'fail' }, { button: 'play' }],
        look: 'turn on **Make tests fail**, then play a push to **main** to the end.',
        sees: (c) => c.builder?.play?.event === 'push' && c.builder.play.done && c.builder.play.fail,
      },
      {
        text: 'Nothing bad was published. But nobody told you that something went wrong.\nClick the **Publish to npm** block. In the list of blocks, click **Tell me when it fails**.\nLeave **Make tests fail** on and press **Play** again. Now the new block runs. On GitHub it opens an issue, so you know about the problem.',
        show: [{ block: 'npmPublish' }, { add: 'notify' }, { button: 'play' }],
        look: 'add **Tell me when it fails** below **Publish to npm**, then play the same push to the end.',
        sees: (c) => { const b = c.builder; return !!b?.play?.done && b.play.fail && find(b, 'alert').some((n) => b.play!.status[n.id] === 'ok'); },
      },
    ],
    parts: [{
      kind: 'builder',
      story: 'Now you build it yourself. This is the wish list:\nA push to **main** publishes the package to npm, but only when the tests and lint passed.\nA pull request runs the tests and lint. It never publishes.\nWhen the tests or lint fail on **main**, an issue is opened.\nThe tests are already there. You add the other blocks, each one below the last one.\nFor lint you need three blocks: **Set up Node.js**, **Install npm packages** and **Check code**. Then add **Publish to npm** and **Tell me when it fails**. Look at **Start** too.',
      start: blocks(env, [['start', { defaultBranch: 'main' }], ...TESTS]),
      answer: blocks(env, [START, ...TESTS, ['setupNode'], ['npmCi'], ['checkCode'], ['npmPublish'], ['notify']]),
      reqs: [
        { id: 'valid', kind: 'valid', text: 'There are no errors.', check: valid, hints: ['Errors are shown in the bar below the blocks.', 'Click an error there. The page takes you to the block with the problem.', 'Begin with the error of the top block. If you are stuck, press the **Undo** arrow until the error is gone.'] },
        { id: 'publish', kind: 'play', text: 'After a push to **main** with passing tests, the package is published.', check: (c) => plays(c, 'push', 'pass', [[npm, 'published']]), where: at(npm), hints: ['The guard must open the door when all is well.', 'Play a push to **main** and look at **Publish to npm**. The text below the blocks says what happened to it.', 'Put **Publish to npm** below **Run a command** and **Check code**, and not below **Tell me when it fails**. In **Start**, leave **Only when these files change** empty.'] },
        { id: 'fail', kind: 'play', text: 'If the tests fail on **main**, nothing is published and the alert runs.', check: (c) => all(plays(c, 'push', 'fail', [[npm, 'not published'], ['alert', 'ok']]), () => clean(c, 'publish-order')), where: at('alert'), hints: ['An alert can only tell you about work that is above it.', 'Turn on **Make tests fail** and play a push to **main**. Look at **Tell me when it fails**.', 'Put **Publish to npm** below **Run a command**. Put **Tell me when it fails** below **Publish to npm**, as the last block.'] },
        { id: 'pr', kind: 'play', text: 'For a pull request the tests run. Nothing is published and there is no alert.', check: (c) => plays(c, 'pr', 'pass', [['test', 'ok'], [npm, 'not published'], ['alert', 'skip']]), where: (c) => ({ node: c.graph.nodes.find((n) => n.type === 'start')?.id }), hints: ['A pull request is not a push. You must turn it on by itself.', 'Click the **Start** block, press **Show settings** and look at the boxes. Then play a **Pull request**.', 'In **Start**, tick **On a pull request**.'] },
        { id: 'lint', hidden: true, kind: 'order', text: 'Lint finds a mistake on **main**. The package must not be published.', check: (c) => order(c, npm, 'lint'), where: at('lint'), hints: ['If lint runs at the same time as publishing, it cannot stop a bad package.', 'Start at **Check code** and follow the lines down. Do you come to **Publish to npm**?', 'Click **Publish to npm**, press **Show settings** and tick **Check code** under **Runs after**.'] },
        { id: 'alert', hidden: true, kind: 'order', text: 'The tests are fine, but lint finds a mistake on **main**. The alert must still come.', check: alertWaits, where: at('alert'), hints: ['The alert does not see a job that it does not wait for.', 'Start at **Tell me when it fails** and follow the lines up. Do you come to **Run a command** and to **Check code**?', 'Put the alert below **Publish to npm**, when that block is below the tests and lint. Then the alert waits for all of them.'] },
        { id: 'issues', hidden: true, kind: 'file', text: 'Something fails on **main**. The alert must be allowed to open an issue on GitHub.', check: alertWrites, where: at('alert'), hints: ['A job may only do what its permissions say. The block adds the right permission for the place where it writes.', 'Click **Tell me when it fails**, press **Show settings** and look at **Where**.', 'Set **Where** to **a GitHub issue**.'] },
      ],
    }],
  };
}
