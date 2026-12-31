import { blocks } from '../env.ts';
import type { Item } from '../env.ts';
import { all, no, order, parse, plays, rights, sideBySide, starts, valid, when, writes } from '../checks.ts';
import type { Find } from '../checks.ts';
import { databaseUrl, eachJob, FROM_PACKAGE, hasPostgres, lintApart, matrixVersions, NODE_SETUP, quoted, releaseTag } from '../job-checks.ts';
import { alertWaits, alertWrites } from './gate.ts';
import type { BuilderCase, Env, Lab, Line, Requirement } from '../types.ts';

// The two long-term lines that npm trusted publishing takes (22.14 or later) with the most time left.
export const NODES = ['24', '26'];
const LIST = NODES.join(' and ');
const npm: Find = { type: 'npmPublish' };

const noWrite = (c: BuilderCase, what: 'test' | 'lint', name: string): Line => eachJob(c, what, (job) => { const w = writes(rights(c.doc, job)); return when(!w.length, `The ${name} job has write permission for ${quoted(w)}.`); });
function weekly(c: BuilderCase): Line {
  const file = c.result.files.find((f) => f.path.endsWith('dependabot.yml'));
  if (!file) return no('There is no Dependabot file.');
  const list: any[] = parse(c.env, file.text).updates ?? [];
  return all(...['github-actions', 'npm'].map((kind) => () => {
    const of = list.filter((u) => u?.['package-ecosystem'] === kind);
    return of.length ? when(of.every((u) => u.schedule?.interval === 'weekly'), `The updates for \`${kind}\` do not come every week.`) : no(`The Dependabot file has no updates for \`${kind}\`.`);
  }));
}

export function make(env: Env): Lab {
  const need = (id: string, kind: Requirement<BuilderCase>['kind'], text: string, check: (c: BuilderCase) => Line): Requirement<BuilderCase> => ({ id, kind, text, check, hints: ['', '', ''] });
  const unseen = (...x: Parameters<typeof need>): Requirement<BuilderCase> => ({ ...need(...x), hidden: true });
  const START: Item = ['start', { workflowName: 'Pipeline', fileName: 'pipeline.yml', branches: 'main', onPR: true, defaultBranch: 'main' }];
  return {
    id: 'final-pipeline',
    noHelp: true,
    why: 'In a real project all the parts work together: tests, lint, publishing and an alert. This is the final, so there are no steps, no hints and no answer to look at. Add one block at a time, and use **Play** to try your work.',
    words: [
      { word: 'Job', means: 'A group of steps that run on one computer. A job has a list of **permissions**. They say what the job may do on GitHub.' },
      { word: 'Lint', means: 'A tool that reads your code and shows mistakes and bad style. It does not run your code.' },
      { word: 'Database', means: 'A program that keeps data for your app. **Postgres** is one of them. Your tests find it with an address in `DATABASE_URL`.' },
      { word: 'Package', means: 'Code that other people can install and use. npm is a website for JavaScript packages. When you put your package there, you **publish** it.' },
      { word: 'GitHub release', means: 'A page on GitHub for one version of your package. Each release has a **tag**, a name such as v1.0.4.' },
      { word: 'Dependabot', means: 'A helper from GitHub. When there is a new version of something you use, it opens a pull request. It can do this for packages and for **actions**, the ready-made steps in a workflow.' },
    ],
    // More than in the other labs: the whole pipeline needs them.
    blocks: ['checkout', 'setupNode', 'npmCi', 'runTests', 'runCommand', 'checkCode', 'matrix', 'services', 'githubRelease', 'dependabot', 'notify', 'npmPublish'],
    learn: [],
    parts: [{
      kind: 'builder',
      story: `Build the whole workflow of a JavaScript package, from the tests to publishing. You begin with only the **Start** block. This is the wish list:\nEvery pull request and every push to **main** starts a run.\nRun the tests on Node.js **${LIST}**, with a Postgres database.\nRun lint at the same time as the tests, in a job of its own. Use **Check code**. For a second job, click an empty place first, then add **Check out code** and draw a line to it from **Start**.\nPublish to npm from **main**, but only when the tests and lint passed. Use **Publish to npm**.\nAfter the package is published, make a GitHub release. Its tag comes from \`package.json\`.\nWhen the tests or lint fail on **main**, open an issue. An issue is a note on the GitHub page of your project.\nGet updates for actions and npm packages every week.\nA pull request never publishes.\nThe job with the tests and the job with lint may only read. They have no permission to write.`,
      start: blocks(env, [['start', { defaultBranch: 'main' }]]),
      answer: blocks(env, [
        START, ['checkout'], ['matrix', { matrixLang: 'node', versions: NODES.join(', ') }], ['services', { service: 'Postgres' }], ['setupNode'], ['npmCi'], ['runTests'],
        ['checkout', {}, 'start'], ['setupNode'], ['npmCi'], ['checkCode'],
        ['npmPublish', {}, ['runTests', 'checkCode']], ['githubRelease', FROM_PACKAGE], ['notify'], ['dependabot', { interval: 'weekly' }],
      ]),
      reqs: [
        need('valid', 'valid', 'There are no errors.', valid),
        need('tests', 'file', `The tests run on Node.js ${LIST}, and on no other version. Their job has a Postgres database, with its address in \`DATABASE_URL\`.`, (c) => all(matrixVersions(c, NODES), () => hasPostgres(c), () => databaseUrl(c))),
        need('beside', 'side by side', 'Lint has a job of its own and runs at the same time as the tests. That job has no database and does not run on many versions.', (c) => all(sideBySide(c, 'lint', 'test'), () => lintApart(c, 'strategy', 'the block **Run on many versions**'), () => lintApart(c, 'services', 'a database'))),
        need('pr', 'play', 'A pull request starts a run, and the tests run. Nothing is published and there is no alert.', (c) => all(starts(c, 'pr'), () => plays(c, 'pr', 'pass', [['test', 'ok'], [npm, 'not published'], ['alert', 'skip']]))),
        need('pass', 'play', 'After every push to **main** with passing tests, the package is published. Then the release is made, with the tag from `package.json`.', (c) => all(starts(c, { push: 'main' }), () => plays(c, 'push', 'pass', [[npm, 'published'], ['release', 'ok']]), () => order(c, 'release', npm), () => releaseTag(c))),
        need('updates', 'file', 'Every week, Dependabot looks for new versions of actions and of npm packages.', weekly),
        unseen('fail', 'play', 'The tests fail on **main**. Nothing must be published or released. Lint and the alert must still run.', (c) => plays(c, 'push', 'fail', [[npm, 'not published'], ['release', 'skip'], ['alert', 'ok'], ['lint', 'ok']])),
        unseen('lint', 'order', 'The tests are fine, but lint finds a mistake on **main**. Nothing must be published, and the alert must come.', (c) => all(order(c, npm, 'lint'), () => alertWaits(c))),
        unseen('rights', 'file', 'A program in the job with the tests or in the lint job tries to change something on GitHub. It must not be able to. The alert must be allowed to open an issue.', (c) => all(noWrite(c, 'test', 'test'), () => noWrite(c, 'lint', 'lint'), () => alertWrites(c))),
      ],
    }],
  };
}
