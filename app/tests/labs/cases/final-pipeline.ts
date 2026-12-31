import { blocks } from '../../../src/labs/env.ts';
import type { Item } from '../../../src/labs/env.ts';
import { make, NODES } from '../../../src/labs/defs/final-pipeline.ts';
import type { BuilderPart } from '../../../src/labs/types.ts';
import { env } from '../env.ts';
import type { Cases } from '../env.ts';

const NODE: Item[] = [['setupNode'], ['npmCi']], PKG = { tagFrom: 'version in package.json' };
const mx = (versions = NODES.join(', ')): Item => ['matrix', { matrixLang: 'node', versions }];
interface Parts { start?: Record<string, unknown>; job?: Record<string, unknown>; test?: Item[]; lint?: Item[]; ship?: Item[]; bot?: Item[] }
const SHIP: Item[] = [['npmPublish', {}, ['runTests', 'checkCode']], ['githubRelease', PKG], ['notify']];
const flow = ({ start = {}, job = {}, test = [mx(), ['services']], lint = [['checkCode']], ship = SHIP, bot = [['dependabot']] }: Parts = {}) => blocks(env, [
  ['start', { branches: 'main', onPR: true, ...start }], ['checkout', job], ...test, ...NODE, ['runTests'], ['checkout', {}, 'start'], ...NODE, ...lint, ...ship, ...bot]);
export const cases: Cases = {
  right: [
    { name: 'the tests with a command', answers: [blocks(env, [
      ['start', { branches: 'main', onPR: true }], ['checkout'], mx(), ['services'], ...NODE, ['runCommand', { name: 'Run the tests', command: './run-tests.sh', isTest: true }], ['checkout', {}, 'start'], ...NODE, ['checkCode'],
      ['npmPublish', {}, ['runCommand', 'checkCode']], ...SHIP.slice(1), ['dependabot']])] },
    { name: 'every update apart, and a run by hand', answers: [flow({ start: { onManual: true }, bot: [['dependabot', { grouped: false }]] })] },
    { name: 'the alert joined to every job', answers: [flow({ ship: [SHIP[0]!, SHIP[1]!, ['notify', {}, ['runTests', 'checkCode', 'githubRelease']]] })] },
  ],
  wrong: [
    { name: 'an empty canvas', answers: [(make(env).parts[0] as BuilderPart).start], fails: ['valid', 'tests', 'beside', 'pr', 'pass'] },
    { name: 'only when the docs change', answers: [flow({ start: { paths: 'docs/**' } })], fails: ['pass'] },
    { name: 'alert below the tests only', answers: [flow({ ship: [SHIP[0]!, SHIP[1]!, ['notify', {}, 'runTests']] })], fails: ['lint'] },
    { name: 'alert below lint only', answers: [flow({ ship: [SHIP[0]!, SHIP[1]!, ['notify', {}, 'checkCode']] })], fails: ['fail', 'lint'] },
    { name: 'a typed tag', answers: [flow({ ship: [SHIP[0]!, ['githubRelease', { tagFrom: 'a tag I type', tag: 'v1.2.3' }], ['notify']] })], fails: ['pass'] },
    { name: 'a database and many versions for lint too', answers: [flow({ lint: [mx(), ['services'], ['checkCode']] })], fails: ['beside'] },
    { name: 'no pull requests', answers: [flow({ start: { onPR: false } })], fails: ['pr'] },
    { name: 'three versions', answers: [flow({ test: [mx(['22', ...NODES].join(', ')), ['services']] })], fails: ['tests'] },
    { name: 'the database in the lint job', answers: [flow({ test: [mx()], lint: [['services'], ['checkCode']] })], fails: ['tests', 'beside'] },
    { name: 'publishing does not wait for lint', answers: [flow({ lint: [['checkCode', { waits: false }]], ship: [['npmPublish', {}, 'runTests'], ...SHIP.slice(1)] })], fails: ['lint'] },
    { name: 'a release beside publishing', answers: [flow({ ship: [SHIP[0]!, ['githubRelease', PKG, ['runTests', 'checkCode']], ['notify', {}, ['npmPublish', 'githubRelease']]] })], fails: ['pass'] },
    { name: 'a release for a pushed tag', answers: [flow({ ship: [SHIP[0]!, ['githubRelease'], ['notify']] })], fails: ['pass'] },
    { name: 'a test job that can write', answers: [flow({ job: { jobPermissions: { contents: 'write' } } })], fails: ['rights'] },
    { name: 'the alert to Slack', answers: [flow({ ship: [SHIP[0]!, SHIP[1]!, ['notify', { tell: 'Slack' }]] })], fails: ['rights'] },
    { name: 'no alert', answers: [flow({ ship: SHIP.slice(0, 2) })], fails: ['pr'] },
    { name: 'no Dependabot file', answers: [flow({ bot: [] })], fails: ['updates'] },
    { name: 'updates only for actions', answers: [flow({ bot: [['dependabot', { packages: false }]] })], fails: ['updates'] },
    { name: 'monthly updates', answers: [flow({ bot: [['dependabot', { interval: 'monthly' }]] })], fails: ['updates'] },
    { name: 'lint in the test job', answers: [blocks(env, [['start', { branches: 'main', onPR: true }], ['checkout'], mx(), ['services'], ...NODE, ['checkCode'], ['runTests'], ['npmPublish'], ['githubRelease', PKG], ['notify'], ['dependabot']])], fails: ['beside'] },
  ],
};
