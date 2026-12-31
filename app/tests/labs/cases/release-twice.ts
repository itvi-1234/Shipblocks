import { blocks } from '../../../src/labs/env.ts';
import type { Item } from '../../../src/labs/env.ts';
import { releases } from '../../../src/labs/logs/releases.ts';
import type { LogPick } from '../../../src/labs/types.ts';
import { env } from '../env.ts';
import type { Cases } from '../env.ts';

const BASE: Item[] = [['start', { branches: 'main', onPR: true }], ['checkout'], ['runCommand', { name: 'Run the tests', command: './run-tests.sh', isTest: true }], ['npmPublish']];
const NODE: Item[] = [BASE[0]!, ['checkout'], ['setupNode'], ['npmCi'], ['runTests'], ['npmPublish']];
const flow = (...rest: Item[]) => blocks(env, [...BASE, ...rest]);
const PKG = { tagFrom: 'version in package.json' };
const pool = releases(env);
const pick = (rule: string, cause = rule): LogPick => { const l = pool.find((x) => x.rule === rule)!; return { log: l.id, line: l.from, cause }; };
export const cases: Cases = {
  right: [
    { name: 'joined to the tests too', answers: [flow(['githubRelease', PKG, ['runCommand', 'npmPublish']]), null] },
    { name: 'the tests with npm', answers: [blocks(env, [...NODE, ['githubRelease', PKG]]), null] },
    { name: 'with an alert below', answers: [flow(['githubRelease', PKG], ['notify']), null] },
    { name: 'other logs', answers: [null, [pick('gh-push-behind'), pick('maven-exists'), pick('crates-bad-token')]] },
  ],
  wrong: [
    { name: 'release beside the publish block', answers: [flow(['githubRelease', PKG, 'runCommand']), null], fails: ['dry', 'after'] },
    { name: 'release beside the publish block, only for a push', answers: [flow(['githubRelease', { ...PKG, jobIf: "github.event_name == 'push'" }, 'runCommand']), null], fails: ['after'] },
    { name: 'a typed tag', answers: [flow(['githubRelease', { tagFrom: 'a tag I type', tag: 'v1.2.3' }]), null], fails: ['push'] },
    { name: 'the tag from the VERSION file', answers: [flow(['githubRelease', { tagFrom: 'the VERSION file' }]), null], fails: ['push'] },
    { name: 'the pushed tag', answers: [flow(['githubRelease']), null], fails: ['push'] },
    { name: 'no release', answers: [flow(), null], fails: ['push'] },
    { name: 'always "already there" (npm, a tag)', answers: [null, [pick('npm-version-exists'), pick('npm-no-rights', 'npm-version-exists'), pick('gh-push-behind', 'gh-tag-exists')]], fails: ['log2', 'log3'] },
    { name: 'always "already there" (crates.io, a tag)', answers: [null, [pick('crates-bad-token', 'crates-exists'), pick('gh-tag-exists'), pick('gh-tag-protected', 'gh-tag-exists')]], fails: ['log1', 'log3'] },
  ],
  learn: {
    1: { graph: blocks(env, [BASE[0]!, ['npmPublish'], ['githubRelease', PKG]]), play: { event: 'handDry', fail: false } },
    2: { graph: blocks(env, [BASE[0]!, ['npmPublish'], ['githubRelease', PKG]]), play: { event: 'push', fail: false } },
  },
};
