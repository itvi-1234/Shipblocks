import { blocks } from '../env.ts';
import type { Item } from '../env.ts';
import { all, find, jobYaml, missing, no, order, PASS, plays, stepsOf, valid } from '../checks.ts';
import { releases } from '../logs/releases.ts';
import { exit, NPM_LOG, run, text } from '../logs/parts.ts';
import type { BuilderCase, Env, Lab, Line } from '../types.ts';

const START: Item = ['start', { workflowName: 'Release', fileName: 'release.yml', branches: 'main', onPR: true, onManual: true, defaultBranch: 'main' }];
const FLOW: Item[] = [START, ['checkout'], ['runCommand', { name: 'Run the tests', command: './run-tests.sh', isTest: true }], ['npmPublish']];
const at = (what: 'release' | 'publish') => (c: BuilderCase): { node?: string } => ({ node: find(c, what)[0]?.id });

// The script of the release step reads its tag from the version in package.json.
export function tagOfPackage(c: BuilderCase): Line {
  const found = find(c, 'release');
  if (!found.length) return missing(c, 'release');
  return all(...found.map((n) => {
    const step = stepsOf(jobYaml(c, n.id)).find((s) => /gh release create/.test(String(s.run ?? ''))), typed = step?.env?.TAG;
    if (/^TAG=.*\.version\b.*package\.json/m.test(String(step?.run ?? ''))) return PASS;
    return no(typed ? `The tag of the release is \`${typed}\`. It does not come from **package.json**.` : 'The tag of the release comes from another file, not from **package.json**.');
  }));
}

export function make(env: Env): Lab {
  const again = text('2026-11-20T09:02:11Z', 'Complete job name: publish', ...run('npm publish'), 2, 'npm notice Publishing to https://registry.npmjs.org/ with tag latest and default access', 1,
    'npm error code E403', 'npm error 403 403 Forbidden - PUT https://registry.npmjs.org/blue-door - You cannot publish over the previously published versions: 1.0.4.', NPM_LOG, exit(1), 'Cleaning up orphan processes');
  return {
    id: 'release-twice',
    why: 'On npm you can use a version number only once. Sooner or later, someone starts the same release two times, and that must not break anything. It also helps to try a release first, before it is real.',
    words: [
      { word: 'Workflow', means: 'A file with a list of things GitHub does for you, such as running your tests. One time that GitHub does them is called a **run**.' },
      { word: 'Package', means: 'Code that other people can install and use. npm is a website for JavaScript packages. When you put your package there, you **publish** it.' },
      { word: 'Version', means: 'A number for your package, such as 1.0.4. Each time you publish, you need a new number. It is in the file **package.json**.' },
      { word: 'Dry run', means: 'A try-out. The workflow does the work, but it stops before it publishes.' },
      { word: 'GitHub release', means: 'A page on GitHub for one version. Each release has a **tag**. That is a name for one exact state of your code, such as v1.0.4.' },
      { word: 'Log', means: 'The text that a run writes while it works. When a run fails, you read there why.' },
    ],
    blocks: ['checkout', 'runCommand', 'npmPublish', 'githubRelease'],
    goodToKnow: [
      'npm (for JavaScript): you can never use a version number again. That is also true when you remove the version from npm.',
      'PyPI (for Python): you can never use a file name again. That is also true when you delete the project.',
      'crates.io (for Rust): you can never write over a version.',
      'Maven Central (for Java): you can never change a version that is out.',
    ],
    learn: [
      {
        text: 'The two blocks on the right are a small workflow. **Start** says when to run. **Publish to npm** gets your code and puts the package on npm.\nWe do not want to publish yet. So we start with a dry run.\nChoose **Run by hand, dry run on** next to **Play** and press **Play**. Then read the text below the blocks.',
        work: { kind: 'builder', start: blocks(env, [START, ['npmPublish']]) },
        show: [{ button: 'event' }, { button: 'play' }, { button: 'log' }],
        pick: { ask: 'What does this run do?', options: ['It publishes the package.', 'It gets the package ready, but publishes nothing.', 'Nothing. A dry run skips every block.'], right: 1, why: 'Yes. A dry run does the work, but it stops before the part that you cannot undo.' },
      },
      {
        text: 'We also want a page on GitHub for each new version.\nClick the **Publish to npm** block. In the list of blocks, click **Make a GitHub release**. This block makes the page when the package is out.\nThe new block has a blue frame. Now press **Show settings**, at the top right of the canvas. A card opens. It has a yellow note, because the tag is not right yet.\nFind **Tag** in the card and choose **version in package.json**. Now the tag always fits the version of your package, and the note goes away.\nThen play the dry run again.',
        show: [{ block: 'npmPublish' }, { add: 'githubRelease' }, { field: 'Tag' }, { button: 'play' }],
        look: 'add the release block, choose its **Tag**, then play **Run by hand, dry run on** to the end.',
        sees: (c) => { const b = c.builder; return !!b?.play?.done && b.play.event === 'handDry' && order(b, 'release', 'publish').mark === 'pass' && tagOfPackage(b).mark === 'pass'; },
      },
      {
        text: 'The dry run skipped the release, because nothing was published. That is what we want.\nNow choose **Push to the main branch** and press **Play**. In this preview the package is published, and then the release is made.',
        show: [{ button: 'event' }, { button: 'play' }],
        look: 'play **Push to the main branch** to the end. The release block must run.',
        sees: (c) => { const b = c.builder; return !!b?.play?.done && b.play.event === 'push' && find(b, 'release').some((n) => b.play!.status[n.id] === 'ok'); },
      },
      {
        text: 'Now you see a log, not blocks. It is from another project. Someone started the same release a second time, and this second run failed.\nRead the lines that start with **npm error**. They say why npm said no.',
        work: { kind: 'log', text: again },
        show: [{ text: 'npm error' }],
        pick: { ask: 'What is wrong with the package on npm?', options: ['Nothing. Version 1.0.4 is already there.', 'It is gone. The second run removed it.', 'It is broken. The second run changed a part of it.'], right: 0, why: 'Yes. npm never replaces a version, so the second run changed nothing. The next release needs a new version number.' },
      },
    ],
    parts: [{
      kind: 'builder',
      story: 'The workflow on the right runs the tests and publishes your package to npm. Now you also want a page on GitHub for each version. This is the wish list:\nAfter the package is really published, make a GitHub release.\nThe tag comes from the version in **package.json**, so nobody has to type it.\nA dry run does not make a release.\nUse the block **Make a GitHub release**.',
      start: blocks(env, FLOW),
      answer: blocks(env, [...FLOW, ['githubRelease', { tagFrom: 'version in package.json' }]]),
      reqs: [
        { id: 'valid', kind: 'valid', text: 'There are no errors.', check: valid, hints: ['Errors are shown in the bar below the blocks.', 'Click an error there. The page takes you to the block with the problem.', 'If you are stuck, press the **Undo** arrow until the error is gone.'] },
        { id: 'push', kind: 'play', text: 'After a push to **main** with passing tests, the release is made. Its tag comes from the version in **package.json**.', check: (c) => all(plays(c, 'push', 'pass', [['release', 'ok']]), () => tagOfPackage(c)), where: at('release'), hints: ['A push to **main** is not a push of a tag. And if you type a tag yourself, you must change it each time. The workflow can read it for you.', 'Play a push to **main**. Then click the release block and look at **Tag**.', 'Add **Make a GitHub release** and set its **Tag** to **version in package.json**.'] },
        { id: 'dry', hidden: true, kind: 'play', text: 'Someone starts a dry run by hand. No release must be made.', check: (c) => plays(c, 'handDry', 'pass', [['release', 'skip']]), where: at('release'), hints: ['A push to **main** is not the only way to start this workflow. Try the other ways next to **Play** too.', 'Play **Run by hand, dry run on** and look at the release block.', 'Click **Make a GitHub release** and press **Show settings**. Under **Runs after**, tick **Publish to npm**.'] },
        { id: 'after', hidden: true, kind: 'order', text: 'The tests pass, but npm does not take the package. No release must be made.', check: (c) => order(c, 'release', 'publish'), where: at('publish'), hints: ['A release tells people that a version is out. So the version must be out first.', 'Look at the lines that leave **Publish to npm**. Where do they go?', 'Click **Make a GitHub release**, press **Show settings** and tick **Publish to npm** under **Runs after**.'] },
      ],
    }, {
      kind: 'log',
      story: 'Three releases failed. Find out why.\nAt least one failed because its version or its tag was already there. At least one only looks like that, but the cause is something else.\nIn each log, click a line of the error that stopped the run. Then choose the cause.',
      pool: releases(env), count: 3, atLeast: { again: 1, other: 1 },
      hint: 'Words such as "Forbidden" or "rejected" only say that the answer was no. They do not say why. Read the whole message. Does it say that the version, the file or the tag is already there? Or does it talk about something else? That can be a login, something you may not do, or newer code on GitHub.',
    }],
  };
}
