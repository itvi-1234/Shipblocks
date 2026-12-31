// Pieces of a raw log of GitHub Actions, and the maker of a log of a lab. All projects are made up.
import { pinOf } from '../env.ts';
import type { Env, LabLog } from '../types.ts';

// A line of the log. A number is a wait, in seconds.
export type Row = string | number;
// at: when the log starts. {log} in a line is the file where npm keeps its own log.
export interface About extends Pick<LabLog, 'id' | 'rule' | 'wrong' | 'group'> { at: string }

function stamp(at: string, rows: readonly Row[]): string {
  const file = `/home/runner/.npm/_logs/${at.replace(/[:.]/g, '_').replace('Z', '')}_412Z-debug-0.log`;
  let time = Date.parse(at), i = 0;
  const out: string[] = [];
  for (const r of rows) {
    if (typeof r === 'number') { time += r * 1000; continue; }
    // A few milliseconds for most lines, a longer one now and then.
    time += 1 + (i * 37) % 23 + (i % 9 ? 0 : 640);
    out.push(`${new Date(time).toISOString().slice(0, -1)}${String((i * 7919) % 10000).padStart(4, '0')}Z ${r.replace('{log}', file)}`);
    i++;
  }
  return out.join('\n');
}
const count = (rows: readonly Row[]): number => rows.filter((r) => typeof r === 'string').length;

// error: the lines that count as the error.
export function entry({ at, ...about }: About, before: readonly Row[], error: readonly Row[], after: readonly Row[]): LabLog {
  const from = count(before) + 1;
  return { ...about, text: stamp(at, [...before, ...error, ...after]), from, to: from + count(error) - 1 };
}
export const text = (at: string, ...rows: Row[]): string => stamp(at, rows);

// ---------- pieces ----------
export function pieces(env: Env) {
  const name = (repo: string): string => `${repo}@${pinOf(env, repo).ref}`;
  const use = (repo: string, ...inputs: string[]): string[] => [`##[group]Run ${name(repo)}`, ...(inputs.length ? ['with:', ...inputs.map((x) => '  ' + x)] : []), '##[endgroup]'];
  // The top of a job. rights: what its token may do.
  const job = (title: string, repos: string[], rights: string[] = ['Contents: read', 'Metadata: read']): string[] => [
    "Current runner version: '2.330.0'", '##[group]Runner Image Provisioner', 'Hosted Compute Agent', '##[endgroup]',
    '##[group]Operating System', 'Ubuntu', '24.04.3', 'LTS', '##[endgroup]',
    '##[group]GITHUB_TOKEN Permissions', ...rights, '##[endgroup]',
    'Secret source: Actions', 'Prepare workflow directory', 'Prepare all required actions', 'Getting action download info',
    ...repos.map((r) => `Download action repository '${name(r)}' (SHA:${pinOf(env, r).sha})`), `Complete job name: ${title}`,
  ];
  const checkout = (project: string): string[] => {
    const dir = `/home/runner/work/${project}/${project}`;
    return [
      ...use('actions/checkout', `repository: example/${project}`, 'token: ***', 'fetch-depth: 1'),
      `Syncing repository: example/${project}`, '##[group]Getting Git version info', `Working directory is '${dir}'`, '[command]/usr/bin/git version', 'git version 2.52.0', '##[endgroup]',
      '##[group]Initializing the repository', `[command]/usr/bin/git init ${dir}`, `Initialized empty Git repository in ${dir}/.git/`, '##[endgroup]',
      '##[group]Checking out the ref', '[command]/usr/bin/git checkout --progress --force -B main refs/remotes/origin/main', "Switched to a new branch 'main'", '##[endgroup]',
    ];
  };
  const node = (): string[] => [
    ...use('actions/setup-node', 'node-version: 24', 'token: ***'),
    'Found in cache @ /opt/hostedtoolcache/node/24.11.0/x64', '##[group]Environment details', 'node: v24.11.0', 'npm: 11.6.1', 'yarn: 1.22.22', '##[endgroup]',
  ];
  return { use, job, checkout, node };
}
// A step that runs commands. lines: its commands, one for each line.
export const run = (...lines: string[]): string[] => [`##[group]Run ${lines[0]}`, ...lines, 'shell: /usr/bin/bash -e {0}', '##[endgroup]'];
export const exit = (code: number): string => `##[error]Process completed with exit code ${code}.`;
export const END: readonly string[] = [
  'Post job cleanup.', '[command]/usr/bin/git version', 'git version 2.52.0', '[command]/usr/bin/git config --local --name-only --get-regexp http.https\\:\\/\\/github.com\\/.extraheader',
  '[command]/usr/bin/git config --local --unset-all http.https://github.com/.extraheader', 'Cleaning up orphan processes',
];
export const NPM_LOG = 'npm error A complete log of this run can be found in: {log}';
export const NPM_CI: readonly Row[] = [...run('npm ci'), 8, '', 'added 214 packages, and audited 215 packages in 8s', '', '41 packages are looking for funding', '  run `npm fund` for details', '', 'found 0 vulnerabilities'];
