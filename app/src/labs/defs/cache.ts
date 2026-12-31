import { blocks } from '../env.ts';
import type { Item } from '../env.ts';
import { above, all, cannot, find, jobIndex, jobYaml, missing, no, PASS, runs, stepsOf, valid, when } from '../checks.ts';
import { findExprs } from '../../check/taint.ts';
import { allSteps, at, nameIn, NODE_SETUP, onceIn, propsOf, quoted, usesAction } from '../job-checks.ts';
import type { BuilderCase, Env, Lab, Line } from '../types.ts';

const BUILD = 'npm run build', SIZE = 'du -sh dist', NPM = '~/.npm';
const build = { command: BUILD }, size = { command: SIZE }, save = { type: 'saveFiles' }, get = { type: 'getFiles' }, cache = { type: 'cache' };
const START: Item = ['start', { workflowName: 'CI', fileName: 'ci.yml', branches: 'main', onPR: true, defaultBranch: 'main' }];
const BUILDS: Item = ['runCommand', { name: 'Build', command: BUILD, uses: 'deps' }, undefined, 'build'], SIZES: Item = ['runCommand', { name: 'Check the size', command: SIZE }];

const isCache = (s: any): boolean => usesAction(s, 'actions/cache');
const lines = (v: unknown): string[] => String(v ?? '').split('\n').map((x) => x.trim()).filter(Boolean);
const isDist = (path: string): boolean => /^(\.\/)?dist(\/(\*\*?)?)?$/.test(path);
function eachCache(c: BuilderCase, ask: (step: any) => Line): Line {
  const found = allSteps(c).filter(isCache);
  return found.length ? all(...found.map((s) => () => ask(s))) : missing(c, cache);
}
// The key holds the hash of the lock file, and nothing else in it changes from run to run.
const STEADY = /^(?:runner\.(?:os|arch)|github\.(?:workflow|job|repository)|'[^']*')$/i, MOVES = /\bgithub\s*(?:\.\s*(?:sha|run_id|run_number|run_attempt|event|workflow_sha|ref|ref_name|head_ref)\b|\[)/i;
// steady: also ask that nothing else in the key changes.
function readKey(step: any, steady: boolean): Line {
  const key = String(step.with?.key ?? ''), parts = findExprs(key).map((e) => e.body.trim());
  const hashes = parts.map((p) => /^hashFiles\(([^()]*)\)$/i.exec(p)?.[1]).filter((x) => x !== undefined), files = hashes.flatMap((h) => [...h.matchAll(/'([^']*)'/g)].map((x) => x[1]!));
  if (steady && parts.some((p) => MOVES.test(p))) return no('The key has a part that changes for each run, commit or branch.');
  // A changing part without the hash is for the other question.
  const skip = (p: string): boolean => !steady && MOVES.test(p) && !/hashFiles/i.test(p);
  const other = parts.some((p) => !skip(p) && !STEADY.test(p) && !/^hashFiles\([^()]*\)$/i.test(p));
  if (!other && !hashes.length) return no(/hashFiles/i.test(key) ? '`hashFiles` is not inside `${{ }}`. So GitHub reads it as a plain word, and the key does not see the file.' : 'The key does not look at `package-lock.json`.');
  if (files.some((f) => !/(^|\/)package-lock\.json$/.test(f))) return no(`The key follows ${quoted(files)}.`);
  if (!files.length || other) return cannot("The preview cannot tell when this key changes. It reads `${{ hashFiles('package-lock.json') }}`, `${{ runner.os }}` and plain text.");
  return PASS;
}
const keySeesLock = (step: any): Line => readKey(step, false), keyFollowsLock = (step: any): Line => readKey(step, true);
function cacheFirst(c: BuilderCase): Line {
  const n = find(c, build)[0];
  if (!n) return missing(c, build);
  const steps = stepsOf(jobYaml(c, n.id)), i = steps.findIndex(isCache), k = steps.findIndex((s) => runs(String(s.run ?? ''), 'npm ci'));
  if (i < 0) return no('The first job has no **Cache** block.');
  return k < 0 ? no('The first job does not install the npm packages.') : when(i < k, 'The **Cache** block comes after the install.');
}
function apart(c: BuilderCase): Line {
  const a = find(c, build)[0], b = find(c, size)[0];
  if (!a) return missing(c, build);
  return b ? when(jobIndex(c, a.id) !== jobIndex(c, b.id), `\`${BUILD}\` and \`${SIZE}\` are in the same job.`) : missing(c, size);
}
function handsOver(c: BuilderCase): Line {
  return all(apart(c), () => above(c, build, save), () => above(c, get, size), () => {
    const inJob = (what: typeof save, near: typeof build) => find(c, what).filter((n) => find(c, near).some((m) => jobIndex(c, m.id) === jobIndex(c, n.id)));
    const kept = inJob(save, build), saves = kept.filter((n) => { const p = lines(propsOf(c, n).path); return p.length > 0 && p.every(isDist); }), gets = inJob(get, size).filter((n) => isDist(String(propsOf(c, n).path ?? '').trim()));
    if (!saves.length) return no(kept.some((n) => lines(propsOf(c, n).path).some(isDist)) ? '**Save files** has more lines than only the folder `dist`. Then the second job does not get the same folder.' : 'The first job does not save the folder `dist`.');
    if (!gets.length) return no('**Get files** does not put the files in `dist`.');
    return gets.some((g) => saves.some((s) => nameIn(c, s) === nameIn(c, g))) ? PASS : no(`The files are saved with the name \`${nameIn(c, saves[0]!)}\`, but the second job asks for \`${nameIn(c, gets[0]!)}\`.`);
  });
}

export function make(env: Env): Lab {
  return {
    id: 'cache',
    why: 'Each job begins on a new computer, so it must download all packages again. It is like buying salt each time you cook, because you have no kitchen shelf. A cache is that shelf.',
    words: [
      { word: 'Job', means: 'A group of blocks that work on one computer. Every job gets a new one, without your files.' },
      { word: 'npm packages', means: 'Code from other people that your project uses. The command `npm ci` installs them.' },
      { word: '`package-lock.json`', means: 'A file in your project. It has the exact version of every package.' },
      { word: 'Cache', means: 'A place on GitHub for files that take long to download. The next time, a job can take them from there.' },
      { word: 'Key', means: 'The name of a cache. The same key gives you the same cache. A new key makes a new cache.' },
      { word: 'Build', means: 'To make the final files from your code. Here they go into a folder called `dist`.' },
    ],
    blocks: ['checkout', 'setupNode', 'npmCi', 'cache', 'runCommand', 'saveFiles', 'getFiles'],
    learn: [
      {
        text: 'You see two blocks. **Start** says when the work begins. **Check out code** gets your code from GitHub. Your code also needs npm packages.\nClick **Check out code**. Then click **Set up Node.js** in the list of blocks on the left. It puts Node.js on the computer. You need it to work with npm.\nAfter that click **Install npm packages**. It gets the packages that your code uses. You need it before you build or test.\nThis block downloads the same packages every time. That is slow.',
        show: [{ block: 'checkout' }, { add: 'setupNode' }, { add: 'npmCi' }],
        work: { kind: 'builder', start: blocks(env, [START, ['checkout']]) },
        look: 'add **Set up Node.js**, and below it **Install npm packages**.',
        sees: (c) => !!c.builder && above(c.builder, { type: 'setupNode' }, { type: 'npmCi' }).mark === 'pass',
      },
      {
        file: true,
        text: 'Let us keep the packages for the next time. The block **Cache** does that. Use it for files that take long to download.\nIs a card in front of the blocks? Close it with the cross.\nClick **Check out code**. Then find **Cache** in the list of blocks, under **Files**, and click it. Now it is above the install.\nThe panel on the right shows your blocks as a file. Look for the line with `key:`. The part with `hashFiles` makes a short code from `package-lock.json`. If that file changes, the code changes too. Then GitHub makes a new cache.',
        show: [{ button: 'close' }, { block: 'checkout' }, { add: 'cache' }],
        look: 'put a **Cache** block above **Install npm packages**.',
        sees: (c) => !!c.builder && above(c.builder, cache, { type: 'npmCi' }).mark === 'pass',
      },
      {
        text: 'What if the cache comes too late? Let us try.\nClick the **Cache** block and press **Show settings**, at the top right of the canvas. A card opens. Go down in it and press **Remove block**.\nPress **Show all**, in the corner below on the right of the canvas. Now you see every block.\nClick **Install npm packages** and add **Cache** again. This time it is below the install.\nClick the bar below the blocks and read the warning. The packages are already downloaded, so the cache does not help.',
        show: [{ block: 'cache' }, { button: 'remove block' }, { button: 'show all' }, { block: 'npmCi' }, { add: 'cache' }],
        look: 'put the **Cache** block below **Install npm packages**.',
        sees: (c) => !!c.builder && above(c.builder, { type: 'npmCi' }, cache).mark === 'pass',
      },
      {
        text: 'A cache may be gone at any time. For example, GitHub removes a cache that nobody used for more than 7 days.',
        pick: { ask: 'The cache is gone. What does `npm ci` do?', options: ['It fails, because there are no packages.', 'It downloads the packages again. That takes longer.', 'It does nothing.'], right: 1, why: 'Yes. A cache only saves time. Your job must also work without it.' },
      },
      {
        text: 'Sometimes a job really needs a file from another job. Then you do not use a cache. You save the file.\nHere is a new small canvas with two jobs. The block **Build** is a **Run a command** block. It runs a command that you write. This one makes the folder `dist`. The lowest block is the second job. It has no `dist`.\nClick **Build**. Then click **Save files** in the list. It keeps `dist` on GitHub.\nNow click the lowest **Check out code** block. Then click **Get files** in the list. It brings `dist` to the second job.',
        show: [{ block: 'runCommand' }, { add: 'saveFiles' }, { block: 'checkout', n: 2 }, { add: 'getFiles' }],
        work: { kind: 'builder', start: blocks(env, [START, ['checkout'], ['runCommand', { name: 'Build', command: './build.sh' }], ['checkout', {}, ['start', 'runCommand']]]) },
        look: 'put **Save files** below **Build**, then **Get files** in the second job.',
        sees: (c) => !!c.builder && find(c.builder, get).length > 0 && above(c.builder, { type: 'runCommand' }, save).mark === 'pass' && valid(c.builder).mark === 'pass',
      },
    ],
    parts: [{
      kind: 'builder',
      story: `There are two problems here.\nFirst, the cache does not help. It keeps the folder \`node_modules\`, but \`npm ci\` deletes that folder each time. Its key is always the same, so new packages never get into the cache.\nKeep the folder \`${NPM}\` instead. That is where npm puts its downloads. Make a new cache only when \`package-lock.json\` changes. Put the cache where it can help.\nSecond, the first job makes the folder \`dist\` with \`${BUILD}\`. The second job looks at its size with \`${SIZE}\`, but it has no \`dist\`. Give it the folder from the first job. Do not build again.`,
      start: blocks(env, [START, ...NODE_SETUP, ['cache', { cacheFor: 'my own', cachePath: 'node_modules', cacheKey: 'npm-cache' }], BUILDS, ['checkout', {}, 'start'], SIZES]),
      answer: blocks(env, [START, ['checkout'], ['cache', { cacheFor: 'npm' }], ['setupNode'], ['npmCi'], BUILDS, ['saveFiles'], ['checkout', {}, ['start', 'saveFiles']], ['getFiles'], SIZES]),
      reqs: [
        { id: 'valid', kind: 'valid', text: 'There are no errors.', check: valid, hints: ['Each job gets a new computer. It needs your code again.', 'Click the bar below the blocks. **Fix** is an error. **Check** is only a warning. Click a line there to go to its block.', 'Keep **Check out code** first in each job. **Save files** and **Get files** must use the same name.'] },
        { id: 'key', kind: 'file', text: 'There is a new cache when `package-lock.json` changes.', check: (c) => eachCache(c, keySeesLock), where: at(cache), hints: ['A key that never changes keeps old packages.', 'Click the **Cache** block, press **Show settings** and look at **Key**. Is there anything in it that can change?', 'Under **Packages of** choose **npm**. The builder then writes a good key for you.'] },
        { id: 'folder', kind: 'file', text: `The cache keeps the folder \`${NPM}\` and nothing else.`, check: (c) => eachCache(c, (s) => { const p = lines(s.with?.path); return when(p.length === 1 && /^~\/\.npm\/?$/.test(p[0]!), `The cache keeps ${quoted(p)}.`); }), where: at(cache), hints: ['`npm ci` deletes `node_modules` first. So it is no use to keep that folder.', 'Click the **Cache** block, press **Show settings** and look at **Folders**.', `Under **Packages of** choose **npm**. Or write \`${NPM}\` in **Folders**.`] },
        { id: 'files', kind: 'file', text: 'The first job saves only the folder `dist`. The second job gets it with the same name and puts it into `dist`. Then it looks at the size.', check: handsOver, where: at(size), hints: ['The second job has a new computer. It has no files from the first job.', 'Look below the build in the first job. Then look above the size check in the second job. Two blocks are needed.', 'Click the block **Build** and add **Save files**. Draw a line from **Save files** to **Check out code** of the second job. Keep the line from **Start** too. Then add **Get files** above the size check.'] },
        { id: 'steady', hidden: true, kind: 'file', text: 'You push again, and `package-lock.json` is the same. The run must find the old cache.', check: (c) => eachCache(c, keyFollowsLock), where: at(cache), hints: ['A cache helps only when a later run asks for it with the same key.', 'Click the **Cache** block, press **Show settings** and look at **Key**. Is there a part that is new for each run, each push or each branch?', "Under **Packages of** choose **npm**. Or keep only `${{ hashFiles('package-lock.json') }}` and plain words in **Key**."] },
        { id: 'before', hidden: true, kind: 'same job', text: 'The packages are in the cache. The first job must take them from there before it installs.', check: cacheFirst, where: at(cache), hints: ['You look on the shelf before you go to the shop. If you look later, you have already paid.', 'Look at the **Cache** block. Is it above or below **Install npm packages**?', 'Click **Cache**, press **Show settings** and then **Remove block**. Click **Check out code** in the same job and add **Cache** again.'] },
        { id: 'once', hidden: true, kind: 'keeps', text: `Building takes long. \`${BUILD}\` must run only one time, and \`${SIZE}\` must run in the other job.`, check: (c) => all(onceIn(c, BUILD), () => apart(c)), where: at(size), hints: ['Do no work two times. That only makes the run longer.', `Look for every block that runs \`${BUILD}\`. How many are there?`, `Keep the block **Build** in the first job and the block with \`${SIZE}\` in the second job. If there is another block that builds, click it, press **Show settings** and then **Remove block**.`] },
      ],
    }],
  };
}
