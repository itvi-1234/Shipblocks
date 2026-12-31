import { blocks } from '../env.ts';
import type { Item } from '../env.ts';
import { all, order, plays, stepsOf, valid, when } from '../checks.ts';
import type { Find } from '../checks.ts';
import { at, eachJob, says } from '../job-checks.ts';
import type { BuilderCase, Env, Lab, Line } from '../types.ts';

const build = { type: 'buildImage' }, scan = { type: 'scanImage' }, sign = { type: 'signImage' };
const THREE: Find[] = [build, scan, sign];
const START: Item = ['start', { workflowName: 'Image', fileName: 'image.yml', branches: 'main', onPR: true, defaultBranch: 'main' }];
const TESTS: Item[] = [START, ['checkout'], ['runCommand', { name: 'Run the tests', command: './run-tests.sh', isTest: true }]];
const keepsLatest = (c: BuilderCase): Line => eachJob(c, build, (job) => when(!stepsOf(job).some((s) => /:latest\b/.test(JSON.stringify(s))), 'The build job moves the tag **latest** before the scan.'));

export function make(env: Env): Lab {
  return {
    id: 'image',
    why: 'An image is like a lunch box with your app in it. Other people take the box and run what is inside. So look inside first, and only then put your name on it.',
    words: [
      { word: 'Job', means: 'A group of steps that run on one computer. When one job waits for another, it runs only after the other one passed.' },
      { word: 'Image', means: 'Your app and everything it needs to run, together in one package. People start it with a tool such as Docker.' },
      { word: 'Registry', means: 'A place on the internet that stores images. You **push** an image to it, and other people download it from there.' },
      { word: 'Scan', means: 'A tool looks for known security problems in the image.' },
      { word: 'Sign', means: 'You add a proof that says where the image comes from. Other people can check it.' },
      { word: 'Tag', means: 'A short name for an image. You can move it to another image later. **latest** is the tag that people get when they do not ask for another one.' },
    ],
    blocks: ['checkout', 'runCommand', 'buildImage', 'scanImage', 'signImage'],
    learn: [
      {
        text: 'The two blocks on the right are a small workflow. **Start** says when to run. **Build and push image** gets your code, makes an image of your app and sends it to a registry.\nNext to **Play** you see **Push to the main branch**. That is what we want. Press **Play**.\nThis is only a preview. Nothing is really built.',
        work: { kind: 'builder', start: blocks(env, [START, ['buildImage']]) },
        show: [{ button: 'play' }],
        look: 'play **Push to the main branch** to the end.',
        sees: (c) => c.builder?.play?.event === 'push' && c.builder.play.done,
      },
      {
        text: 'Now we look inside the image, and then we sign it.\nClick **Build and push image**. In the list of blocks, click **Scan the image**. It looks for known security problems. You need it before other people use the image.\nThen click **Sign the image** in the same list. It goes below the scan. It adds a proof, so people can check that the image is from you.\nThe sign job waits for the scan. If the scan finds a big problem, the image gets no signature.',
        show: [{ block: 'buildImage' }, { add: 'scanImage' }, { add: 'signImage' }],
        look: 'add **Scan the image** below the build, and **Sign the image** below the scan.',
        sees: (c) => !!c.builder && all(order(c.builder, scan, build), () => order(c.builder!, sign, scan)).mark === 'pass',
      },
      {
        file: true,
        text: 'You now have three jobs. Each one has its own list of permissions. They say what the job may do.\nThe panel on the right shows your workflow as a file. The blue lines are from the block that you clicked last.\nClick **Build and push image**. The file goes to its lines. Do the same with **Scan the image** and **Sign the image**.\nLook for the word `permissions:` there, and read the lines below it.',
        show: [{ block: 'buildImage' }, { block: 'scanImage' }, { block: 'signImage' }],
        pick: { ask: 'Which job has the line `id-token: write`?', options: ['The scan job.', 'The sign job.', 'The build job.'], right: 1, why: 'Yes. With this permission the job can prove who it is. So you do not have to keep a secret key for signing.' },
      },
      {
        text: 'Now we do something that is not safe, to see what happens.\nClick **Build and push image**. Then press **Show settings**, at the top right of the canvas. A card opens. Tick the box **Also move the tag latest, on your default branch**. The default branch is the main one, here **main**.\nA yellow dot comes in the bar below the blocks. It means: look at this again.',
        show: [{ block: 'buildImage' }, { field: 'Also move the tag latest, on your default branch' }],
        look: 'tick the box for the tag **latest**.',
        sees: (c) => !!c.builder && says(c.builder, 'buildImage', /latest moves before/),
      },
      {
        text: 'Click the bar below the blocks and read the warning.\nThen think about what happens first. The build job pushes the image and moves the tag **latest** to it. The scan starts only after that, because it gets the image from the registry.',
        show: [{ button: 'problems' }],
        pick: { ask: 'What can go wrong with **latest** here?', options: ['People can get an image that then fails the scan.', 'The scan cannot find the image.', 'The image is built a second time.'], right: 0, why: 'Yes. People who ask for **latest** can get the new image before the scan is done. If the scan fails, the tag does not move back.' },
      },
    ],
    parts: [{
      kind: 'builder',
      story: 'You want to give people your app as an image. This is the wish list:\nBuild and push the image only after the tests passed.\nThen scan the image.\nSign the image only when the scan passed.\nDo not move the tag **latest** to an image that was not scanned yet.\nAll the blocks are there. The two new ones, **Check out code** and **Run a command**, run your tests. But some things are wrong. Repair them.',
      start: blocks(env, [...TESTS, ['buildImage', { latest: true }, 'start'], ['scanImage'], ['signImage', {}, 'buildImage']]),
      answer: blocks(env, [...TESTS, ['buildImage'], ['scanImage'], ['signImage']]),
      reqs: [
        { id: 'valid', kind: 'valid', text: 'There are no errors.', check: valid, hints: ['Errors are shown in the bar below the blocks.', 'Click an error there. The page takes you to the block with the problem.', 'Keep one **Build and push image** block, with the scan and the sign block below it. If you are stuck, press the **Undo** arrow.'] },
        { id: 'order', kind: 'order', text: 'The build waits for the tests, and the scan waits for the build.', check: (c) => all(order(c, build, 'test'), () => order(c, scan, build)), where: at(build), hints: ['Blocks that are side by side do not wait for each other.', 'Start at **Run a command** and follow the lines down. Do you come to the build, and then to the scan?', 'Click each block, press **Show settings** and look at **Runs after**. For the build, tick **Run a command**. For the scan, tick **Build and push image**.'] },
        { id: 'fail', kind: 'play', text: 'If the tests fail on **main**, nothing is built, scanned or signed.', check: (c) => plays(c, 'push', 'fail', THREE.map((x): [Find, 'skip'] => [x, 'skip'])), where: at(build), hints: ['When a job fails, GitHub skips the jobs that wait for it.', 'Turn on **Make tests fail** and play a push to **main**. Which blocks still run?', 'Click **Build and push image** and press **Show settings**. Under **Runs after**, tick **Run a command** and remove the tick at **Start**.'] },
        { id: 'pass', kind: 'play', text: 'After a push to **main** with passing tests, the image is built, scanned and signed.', check: (c) => plays(c, 'push', 'pass', THREE.map((x): [Find, 'ok'] => [x, 'ok'])), where: at(build), hints: ['When all is well, the work must really be done.', 'Play a push to **main** and see which block is skipped. The text below the blocks says why.', 'Click the skipped block, press **Show settings** and open **More job settings**. If there is text in **Run only if**, remove it.'] },
        { id: 'sign', hidden: true, kind: 'order', text: 'The scan finds a big problem in the image. The image must not be signed.', check: (c) => order(c, sign, scan), where: at(sign), hints: ['With your signature you say: this image is good. When do you know that?', 'Click **Sign the image**, press **Show settings** and look at **Runs after**. Which blocks have a tick?', 'Under **Runs after** of the sign block, tick **Scan the image**.'] },
        { id: 'latest', hidden: true, kind: 'file', text: 'Someone asks for **latest** while the scan still works. They must not get the new image.', check: keepsLatest, where: at(build), hints: ['People can download an image as soon as it is pushed. Think about what they get before the scan is done.', 'Click **Build and push image**, press **Show settings** and look at the boxes.', 'Remove the tick at **Also move the tag latest, on your default branch**.'] },
      ],
    }],
  };
}
