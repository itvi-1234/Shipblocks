import { blocks, pinOf } from '../../../src/labs/env.ts';
import { make } from '../../../src/labs/defs/pins.ts';
import type { FilePart } from '../../../src/labs/types.ts';
import { env } from '../env.ts';
import type { Cases } from '../env.ts';

const lab = make(env), good = (lab.parts[0] as FilePart).answer, bot = (lab.parts[1] as FilePart).answer;
const CO = pinOf(env, 'actions/checkout'), NODE = pinOf(env, 'actions/setup-node');
const learn = (lab.learn[0]!.work as { text: string }).text;
export const cases: Cases = {
  right: [
    { name: 'quotes, and more in the comment', answers: [good.replace(/actions\/checkout@\w+ #/, (m) => `"${m.slice(0, -2)}" # tag`), null] },
    { name: 'more packages, quotes and a list of folders', answers: [null, bot.replace('updates:\n', "updates:\n  - package-ecosystem: npm\n    directory: /\n    schedule:\n      interval: monthly\n").replace('github-actions\n    directory: /', '"github-actions"\n    directories: ["/"]')] },
  ],
  wrong: [
    { name: 'a short commit id', answers: [good.replace(CO.sha, CO.sha.slice(0, 7)), null], fails: ['card'] },
    { name: 'an action deleted', answers: [good.slice(0, good.indexOf('      - uses: actions/upload-artifact')), null], fails: ['keeps', 'card'] },
    { name: 'a real but wrong commit id', answers: [good.replace(CO.sha, NODE.sha), null], fails: ['card'] },
    { name: 'no comment', answers: [good.replace(' # ' + CO.ref, ''), null], fails: ['comment'] },
    { name: 'a wrong version in the comment', answers: [good.replace('# ' + CO.ref, '# v1.0.0'), null], fails: ['comment'] },
    { name: 'the start', answers: [(lab.parts[0] as FilePart).text, null], fails: ['card'] },
    { name: 'every month', answers: [null, bot.replace('weekly', 'monthly')], fails: ['weekly'] },
    { name: 'a wrong name for the kind of package', answers: [null, bot.replace('github-actions', 'actions')], fails: ['weekly'] },
    { name: 'the folder of the workflows', answers: [null, bot.replace('directory: /', 'directory: /.github/workflows')], fails: ['folder'] },
    { name: 'no folder', answers: [null, bot.replace('    directory: /\n', '')], fails: ['weekly'] },
    { name: 'no version', answers: [null, bot.replace('version: 2\n', '')], fails: ['weekly'] },
    { name: 'not YAML', answers: [null, 'updates: [\n'], fails: ['weekly'] },
  ],
  learn: {
    1: { text: learn.replace('setup-node@main', `setup-node@${NODE.sha} # ${NODE.ref}`) },
    2: { graph: blocks(env, [['start', { onPR: true }], ['checkout'], ['dependabot']]) },
  },
};
