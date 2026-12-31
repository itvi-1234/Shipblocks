import { blocks } from '../env.ts';
import type { Item } from '../env.ts';
import { above, all, find, jobIndex, missing, no, order, PASS, plays, valid, waits, when } from '../checks.ts';
import { at, FROM_PACKAGE, nameIn, onceIn, packedPath, propsOf, quoted } from '../job-checks.ts';
import type { BuilderCase, Env, Lab, Line } from '../types.ts';

const PACK = 'npm pack', pack = { command: PACK }, save = { type: 'saveFiles' };
const START: Item = ['start', { workflowName: 'Release', fileName: 'release.yml', branches: 'main', onPR: true, defaultBranch: 'main' }];
const TESTS: Item[] = [START, ['checkout'], ['setupNode'], ['runCommand', { name: 'Run the tests', command: './run-tests.sh', isTest: true }]];
const PACKED: Item[] = [['runCommand', { name: 'Pack', command: PACK }], ['saveFiles', { artifact: 'package', path: '*.tgz' }]];
// The file of the steps. It is in the repo, so the first canvas needs no command.
const GUIDE = 'guide.pdf';
const savesGuide = (c: BuilderCase): boolean => find(c, save).some((n) => String(propsOf(c, n).path ?? '').trim().replace(/^\.\//, '') === GUIDE);
const signsGuide = (c: BuilderCase): boolean => savesGuide(c) && order(c, 'sign', save).mark === 'pass' && signed(c).every((x) => find(c, save).some((n) => nameIn(c, n) === x));

const attached = (c: BuilderCase): string[] => find(c, 'release').map((n) => String(propsOf(c, n).attach ?? '').trim());
const signed = (c: BuilderCase): string[] => find(c, 'sign').map((n) => nameIn(c, n));
// The names of the packed files that a job with npm pack saves, below that command.
function savedNames(c: BuilderCase): string[] {
  const packed = find(c, pack).map((n) => ({ job: jobIndex(c, n.id), command: String(propsOf(c, n).command ?? '') }));
  return find(c, save).filter((n) => packed.some((p) => p.job === jobIndex(c, n.id) && packedPath(String(propsOf(c, n).path ?? ''), p.command))).map((n) => nameIn(c, n));
}
function signsSaved(c: BuilderCase): Line {
  if (!find(c, 'sign').length) return missing(c, 'sign');
  return all(above(c, pack, save), () => {
    const names = savedNames(c), bad = signed(c).filter((n) => !names.includes(n));
    return !names.length ? no(`The \`.tgz\` file that \`${PACK}\` makes is not in the saved files.`) : when(!bad.length, `The sign block looks for files with the name ${quoted(bad)}. The packed file is saved with the name ${quoted(names)}.`);
  });
}
function signsAfterTests(c: BuilderCase): Line {
  return all(order(c, 'sign', pack), () => {
    const tests = find(c, 'test');
    if (!tests.length) return missing(c, 'test');
    for (const p of find(c, pack)) for (const t of tests) {
      const a = jobIndex(c, p.id), b = jobIndex(c, t.id);
      const ok = a === b ? c.result.spans[t.id]![0]!.from < c.result.spans[p.id]![0]!.from : waits(c.jobs, a, b);
      if (!ok) return no(`\`${PACK}\` does not wait for the tests.`);
    }
    return PASS;
  });
}
function releasesSigned(c: BuilderCase): Line {
  if (!find(c, 'release').length) return missing(c, 'release');
  const names = attached(c), ok = signed(c);
  if (names.some((n) => !n)) return no('The release does not add any saved files.');
  return when(names.every((n) => ok.includes(n)), `The release adds the files ${quoted(names)}, but ${ok.length ? `the signed files are ${quoted(ok)}` : 'nothing is signed'}.`);
}

export function make(env: Env): Lab {
  return {
    id: 'attest',
    why: 'Someone downloads your file. How do they know that it is really from you? You can add a proof, like a seal on a letter, and other people can check it.',
    words: [
      { word: 'Workflow', means: 'A file with a list of things GitHub does for you, such as running your tests. One time that GitHub does them is called a **run**.' },
      { word: 'Job', means: 'A group of steps that run on one computer. Each job gets a new, empty computer. When the job ends, its files are gone.' },
      { word: 'Saved files', means: 'Files that one job stores on GitHub, so that a later job can get them. You give them a name.' },
      { word: 'Sign', means: 'You make a proof for a file. It says which project on GitHub and which workflow made the file. If someone changes the file, the proof does not fit any more.' },
      { word: 'GitHub release', means: 'A page on GitHub for one version, with files to download. Each release has a **tag**, a name such as v1.0.4.' },
      { word: 'Pack', means: 'You put your project in one file, so that people can install it. The command `npm pack` does this. The file ends in `.tgz`.' },
    ],
    blocks: ['checkout', 'setupNode', 'runCommand', 'saveFiles', 'attest', 'githubRelease'],
    learn: [
      {
        text: `The two blocks on the right are a small workflow. **Start** says when to run. **Check out code** gets your project from GitHub. In it is a file for your users, \`${GUIDE}\`.\nThe next job cannot see this file, because each job has its own computer. So we save the file first.\nClick **Check out code**. In the list of blocks, click **Save files**.\nThe new block has a blue frame. Now press **Show settings**, at the top right of the canvas. A card with the settings opens. In **Name**, remove what is there and write \`guide\`. In **Files or folder**, do the same and write \`${GUIDE}\`.`,
        work: { kind: 'builder', start: blocks(env, [[START[0], { ...START[1], onTag: true }], ['checkout']]) },
        show: [{ block: 'checkout' }, { add: 'saveFiles' }, { field: 'Name' }, { field: 'Files or folder' }],
        look: `add **Save files**. Write \`guide\` in **Name** and \`${GUIDE}\` in **Files or folder**.`,
        sees: (c) => !!c.builder && savesGuide(c.builder) && find(c.builder, save).some((n) => nameIn(c.builder!, n) === 'guide'),
      },
      {
        text: 'The file is saved. Now we make the proof.\nClick the **Save files** block. In the list of blocks, click **Sign saved files**.\nThe new block already has the name `guide`. So it signs the file that you saved.',
        show: [{ block: 'saveFiles' }, { add: 'attest' }],
        look: 'add **Sign saved files** below **Save files**.',
        sees: (c) => !!c.builder && signsGuide(c.builder),
      },
      {
        text: 'Click **Sign saved files** and press **Show settings**. Read what the block says about itself. It makes a proof that says where your files come from. It also names the command that people use to check a file.',
        show: [{ block: 'attest' }, { button: 'settings' }],
        pick: { ask: 'How do people check a file that they downloaded?', options: ['With the command `gh attestation verify`.', 'With the command `npm test`.', 'They look at the name of the file.'], right: 0, why: 'Yes. They give the command the file and the name of your project on GitHub. The command says if the proof fits.' },
      },
      {
        text: 'People need a place to download the file. That is a GitHub release.\nClick **Sign saved files**. In the list of blocks, click **Make a GitHub release**.\nPress **Show settings** and find **Add these saved files**. Write `guide`. Now people get the file that you signed.',
        show: [{ block: 'attest' }, { add: 'githubRelease' }, { field: 'Add these saved files' }],
        look: 'add **Make a GitHub release** and write `guide` in **Add these saved files**.',
        sees: (c) => !!c.builder && signsGuide(c.builder) && releasesSigned(c.builder).mark === 'pass',
      },
      {
        text: 'Now think of a mistake. Someone adds a second job. It makes the file one more time and saves it with the name `new-guide`. The release then gives people the files called `new-guide`. The sign block still has the name `guide`.',
        pick: { ask: 'Does the file in the release have a proof?', options: ['Yes. One proof is good for all files of the run.', 'Yes. The two files do the same thing.', 'No. Only the files called `guide` were signed.'], right: 2, why: 'Yes. A proof is only good for the exact file that was signed. So make the file one time, sign it, and give people that same file.' },
      },
    ],
    parts: [{
      kind: 'builder',
      story: `People download your package from GitHub. You want to give them a proof with it.\nThe workflow on the right runs the tests. Then \`${PACK}\` puts your project in one \`.tgz\` file, and **Save files** saves it with the name \`package\`. At the end it makes a release. But nothing is signed, and the release has no file.\nThis is the wish list:\nPack the project only one time, after the tests passed. Then save the \`.tgz\` file.\nSign the saved file with **Sign saved files**.\nAdd that same saved file to the GitHub release.\nIf the tests fail, nothing is signed and nothing is released.`,
      start: blocks(env, [...TESTS, ...PACKED, ['githubRelease', FROM_PACKAGE]]),
      answer: blocks(env, [...TESTS, ...PACKED, ['attest', { artifact: 'package' }], ['githubRelease', { ...FROM_PACKAGE, attach: 'package' }]]),
      reqs: [
        { id: 'valid', kind: 'valid', text: 'There are no errors.', check: valid, hints: ['A block can only use saved files when a block above it saved them.', 'Errors are shown in the bar below the blocks. Click one to go to its block.', 'Write the same name in **Save files**, **Sign saved files** and **Make a GitHub release**.'] },
        { id: 'signed', kind: 'file', text: `The sign block signs the saved \`.tgz\` file that \`${PACK}\` made.`, check: signsSaved, where: at('sign'), hints: ['The sign block finds saved files by their name. And the right file must be in them.', 'Click **Save files**, press **Show settings** and look at **Name** and **Files or folder**. Then click **Sign saved files**, press **Show settings** and look at its name.', 'Add **Sign saved files** below **Save files** and write the same name in both. In **Files or folder**, write `*.tgz`.'] },
        { id: 'released', kind: 'file', text: 'The release adds the same saved files that were signed.', check: releasesSigned, where: at('release'), hints: ['A proof is only good for the exact files that were signed.', 'Click **Make a GitHub release**, press **Show settings** and look at **Add these saved files**.', 'Put the release below **Sign saved files**. In **Add these saved files**, write the name of the signed files.'] },
        { id: 'pass', kind: 'play', text: 'After a push to **main** with passing tests, the file is signed and released.', check: (c) => plays(c, 'push', 'pass', [['sign', 'ok'], ['release', 'ok']]), where: at('release'), hints: ['When all is well, the work must really be done.', 'Play a push to **main** and see which block is skipped. The text below the blocks says why.', 'Click the skipped block, press **Show settings** and open **More job settings**. If there is text in **Run only if**, remove it. In the release, set **Tag** to **version in package.json**.'] },
        { id: 'fail', hidden: true, kind: 'play', text: 'The tests fail on **main**. Nothing must be signed, and nothing must be released.', check: (c) => plays(c, 'push', 'fail', [['sign', 'skip'], ['release', 'skip']]), where: at('sign'), hints: ['Do not only try a good day. What happens on a bad day?', 'Turn on **Make tests fail** and play a push to **main**. Look at the sign block and the release block.', 'Put **Sign saved files** and **Make a GitHub release** below the tests.'] },
        { id: 'order', hidden: true, kind: 'order', text: `The tests fail. \`${PACK}\` must not run, and nothing must be signed.`, check: signsAfterTests, where: at(pack), hints: ['Nobody needs a package from code that failed the tests.', `Start at the block that runs the tests and follow the lines down. Do you come to \`${PACK}\`, and then to the sign block?`, `Put the block with \`${PACK}\` below the block that runs the tests, and **Sign saved files** below that.`] },
        { id: 'once', hidden: true, kind: 'keeps', text: `The workflow runs \`${PACK}\` two times. That can make two files that are not the same, so only one step may do it.`, check: (c) => onceIn(c, PACK), where: at(pack), hints: ['If you make a file two times, you can get two files that are not the same. Then the proof fits only one of them.', `Look for every **Run a command** block with \`${PACK}\`.`, `Keep one block with \`${PACK}\` and remove the others. Click a block and use the button **Remove block** in its settings.`] },
      ],
    }],
  };
}
