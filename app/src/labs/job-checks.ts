// Checks on the jobs of a builder answer that more than one lab uses.
import { oneLine } from '../builder/core/yaml.ts';
import { PACKAGE_JSON, serviceOf } from '../builder/core/more-blocks.ts';
import type { AnyProps, GraphNode } from '../builder/core/types.ts';
import { readScript } from '../check/shell.ts';
import { all, find, jobIndex, jobYaml, missing, nameOf, no, rights, runs, stepsOf, when } from './checks.ts';
import type { Find } from './checks.ts';
import type { Item } from './env.ts';
import type { BuilderCase, Line } from './types.ts';

export const NODE_SETUP: [string][] = [['checkout'], ['setupNode'], ['npmCi']];
export const FROM_PACKAGE = { tagFrom: PACKAGE_JSON };

// ---------- where a hint points ----------
export const at = (what: Find) => (c: BuilderCase): { node?: string } => ({ node: find(c, what)[0]?.id });
// The settings of a job are on its first block.
export const headOf = (what: Find) => (c: BuilderCase): { node?: string } => { const n = find(c, what)[0]; return { node: n && c.jobs[jobIndex(c, n.id)]?.blocks[0] }; };

// ---------- the small blocks of a lab ----------
// One Run a command block is enough to run the tests or to check the code. The longer way, with the blocks for npm, counts too.
export const CHECK = './check-code.sh';
export const TESTS: Item = ['runCommand', { name: 'Tests', command: './run-tests.sh', isTest: true }];
export const CHECKS: Item = ['runCommand', { name: 'Check the code', command: CHECK }];
export const lintOf = (c: BuilderCase): Find => (find(c, 'lint').length ? 'lint' : { command: CHECK });

// ---------- reading ----------
export const propsOf = (c: BuilderCase, n: GraphNode): AnyProps => c.env.b.props(n) as AnyProps;
export const nameIn = (c: BuilderCase, n: GraphNode): string => oneLine(propsOf(c, n).artifact);
export const usesAction = (step: any, repo: string): boolean => String(step.uses ?? '').startsWith(repo + '@');
export const allSteps = (c: BuilderCase): any[] => Object.values(c.doc.jobs ?? {}).flatMap(stepsOf);
export const quoted = (list: string[]): string => list.map((x) => `\`${x}\``).join(', ') || 'nothing';
// The same question for the job of every such block.
export function eachJob(c: BuilderCase, what: Find, ask: (job: any) => Line): Line {
  const found = find(c, what);
  return found.length ? all(...found.map((n) => () => ask(jobYaml(c, n.id)))) : missing(c, what);
}

// ---------- the file npm pack makes ----------
const dir = (path: string): string => path.split('/').filter((x) => x && x !== '.').join('/');
// The folders where this script leaves a packed file. A dry run makes no file.
function packedIn(command: string): string[] {
  let here = '', out: string[] = [];
  for (const { words: w } of readScript(command).cmds) {
    if (w[0] === 'cd') { here = dir(w[1]?.startsWith('/') ? w[1] : here + '/' + (w[1] ?? '')); continue; }
    const last = w.at(-1) ?? '';
    if ((w[0] === 'mv' || w[0] === 'cp') && w.length > 2 && w.slice(1, -1).some((x) => x.endsWith('.tgz')) && !last.endsWith('.tgz')) out = [...(w[0] === 'cp' ? out : []), dir(here + '/' + last)];
    if (w[0] !== 'npm' || w[1] !== 'pack' || w.some((x) => /^--dry-run(=true)?$/.test(x))) continue;
    const i = w.findIndex((x) => /^--pack-destination(=|$)/.test(x)), to = i < 0 ? '' : w[i]!.includes('=') ? w[i]!.slice(w[i]!.indexOf('=') + 1) : w[i + 1] ?? '';
    out.push(dir(here + '/' + to));
  }
  return out;
}
// path: the files of a Save files block, one on each line. Is the file that this command packs one of them?
export function packedPath(path: string, command: string): boolean {
  const list = path.split('\n').map((x) => x.trim()).filter(Boolean), made = packedIn(command);
  // A line with ! takes files out again.
  if (list.some((x) => x.startsWith('!') && x.endsWith('.tgz'))) return false;
  return list.some((x) => {
    if (!x.endsWith('.tgz')) return false;
    const folder = dir(x.slice(0, x.lastIndexOf('/') + 1));
    return made.some((m) => folder === m || folder === '**' || (folder.endsWith('/**') && (m + '/').startsWith(folder.slice(0, -2))));
  });
}

// ---------- the questions ----------
export function onceIn(c: BuilderCase, command: string): Line {
  const n = allSteps(c).filter((s) => runs(String(s.run ?? ''), command)).length;
  return when(n === 1, n ? `${n} steps run \`${command}\`.` : `No step runs \`${command}\`.`);
}
// The Node.js versions of the matrix, in any order, and nothing else.
export function matrixVersions(c: BuilderCase, want: readonly string[]): Line {
  return eachJob(c, 'test', (job) => {
    const has = job?.strategy?.matrix?.node;
    if (!Array.isArray(has)) return no('The job with the tests has no list of Node.js versions.');
    const list = has.map(String);
    return when(list.length === want.length && want.every((v) => list.includes(v)), `The tests run on these versions: ${quoted(list)}.`);
  });
}
export function lintApart(c: BuilderCase, key: 'strategy' | 'services', has: string, lint: Find = 'lint'): Line {
  const tests = find(c, 'test').map((n) => jobIndex(c, n.id));
  if (find(c, lint).some((n) => tests.includes(jobIndex(c, n.id)))) return no(`The ${nameOf(c, lint)} and the tests are in the same job.`);
  return eachJob(c, lint, (job) => when(!job?.[key], `The job with ${lint === 'lint' ? '**Check code**' : 'the code check'} has ${has}.`));
}

const image = (job: any): string => String(Object.values(job?.services ?? {}).map((s: any) => s?.image).find((x) => /^postgres(:|$)/.test(String(x))) ?? '');
export const hasPostgres = (c: BuilderCase): Line => eachJob(c, 'test', (job) => when(!!image(job), 'The job with the tests has no Postgres database.'));
// 17, 17.2 and 17-alpine are all version 17. 17.x is not: there is no such image.
export function postgresIs(c: BuilderCase, version: string): Line {
  return eachJob(c, 'test', (job) => {
    const now = image(job), tag = now.split(':')[1] ?? '';
    return now ? when(new RegExp(`^${version}(\\.\\d+)?(-[\\w.]+)?$`).test(tag), `The database is \`${now}\`.`) : no('The job with the tests has no Postgres database.');
  });
}
export function databaseUrl(c: BuilderCase): Line {
  const url = serviceOf({ service: 'Postgres' }).url;
  return eachJob(c, 'test', (job) => {
    const now = job?.env?.DATABASE_URL;
    if (!image(job)) return no('The job with the tests has no Postgres database.');
    return now === undefined ? no('The job with the tests has no variable called `DATABASE_URL`.') : when(now === url, '`DATABASE_URL` is there, but it is not the address of this database.');
  });
}

// want: exactly these rights and no more.
export function rightsAre(c: BuilderCase, what: Find, want: Record<string, string>): Line {
  const name = what === 'test' ? 'job with the tests' : `job of the ${nameOf(c, what)}`;
  return eachJob(c, what, (job) => {
    const r = rights(c.doc, job), text = (x: Record<string, string>): string[] => Object.keys(x).sort().map((k) => `${k}: ${x[k]}`);
    if (!r || typeof r === 'string') return no(r ? `The ${name} has \`${r}\`.` : `The ${name} has no list of permissions.`);
    return when(text(r).join() === text(want).join(), `The permissions of the ${name} are ${quoted(text(r))}.`);
  });
}
export function releaseTag(c: BuilderCase): Line {
  const found = find(c, 'release');
  if (!found.length) return missing(c, 'release');
  return when(found.every((n) => propsOf(c, n).tagFrom === PACKAGE_JSON), 'The tag of the release is not the version in `package.json`.');
}
// Is this error or warning on a block of this type?
export const says = (c: BuilderCase, type: string, text: RegExp): boolean => c.result.problems.some((p) => text.test(p.text) && c.graph.nodes.some((n) => n.id === p.node && n.type === type));
