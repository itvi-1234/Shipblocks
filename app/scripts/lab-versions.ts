// Vite plugin: the newest release of each action the labs need and no guide file pins, as
// 'virtual:lab-versions'. It asks git for the tags when the site is built, so no page looks
// anything up and no version is written by hand.
import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type { Plugin } from 'vite';
import { loadBlocksData } from '../src/builder/core/blocks-data.ts';
import { createBuilder } from '../src/builder/core/compile.ts';
import { looseRepos, pinned } from '../src/labs/repos.ts';
import type { Versions } from '../src/labs/types.ts';
import { readGuideFiles } from './guide-files.ts';
import { APP_DIR, REPO_DIR } from './site-plugin.ts';

const ID = 'virtual:lab-versions', run = promisify(execFile);
// The site is built in two runs, and dev starts often: ask GitHub once in this time.
const KEEP_MS = 60 * 60 * 1000;
const KEPT = path.join(APP_DIR, 'node_modules', '.cache', 'lab-versions.json');

// The newest plain version in the output of git ls-remote --tags. A tag with a message has a second
// line, <tag>^{}, with the commit.
export function newest(out: string): { ref: string; sha: string } | null {
  const tags = new Map<string, string>();
  for (const l of out.split('\n')) {
    const m = /^([0-9a-f]{40})\trefs\/tags\/(v?\d+\.\d+\.\d+)(\^\{\})?$/.exec(l);
    if (m && (m[3] || !tags.has(m[2]!))) tags.set(m[2]!, m[1]!);
  }
  const parts = (t: string): number[] => t.replace(/^v/, '').split('.').map(Number);
  const best = [...tags.keys()].sort((a, b) => { const x = parts(a), y = parts(b); return y[0]! - x[0]! || y[1]! - x[1]! || y[2]! - x[2]!; })[0];
  return best ? { ref: best, sha: tags.get(best)! } : null;
}

async function lookUp(repos: string[]): Promise<Versions> {
  const got = await Promise.all(repos.map(async (repo) => {
    const ask = async (more: number): Promise<string> => {
      try { return (await run('git', ['ls-remote', '--tags', 'https://github.com/' + repo], { timeout: 20_000, maxBuffer: 1 << 24, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } })).stdout; }
      catch (e) { if (!more) throw e; await new Promise((r) => setTimeout(r, 1500)); return ask(more - 1); }
    };
    const v = newest(await ask(2));
    if (!v) throw new Error('lab-versions: ' + repo + ' has no version tag');
    return [repo, v] as const;
  }));
  return Object.fromEntries(got);
}

async function versions(): Promise<Versions> {
  const data = loadBlocksData(readGuideFiles(REPO_DIR)), repos = looseRepos(createBuilder(data));
  let kept: Versions | null = null, fresh = false;
  try {
    const old = JSON.parse(readFileSync(KEPT, 'utf8')) as Versions;
    if (repos.every((r) => old[r])) { kept = old; fresh = Date.now() - statSync(KEPT).mtimeMs < KEEP_MS; }
  } catch { /* the first time */ }
  if (!kept || !fresh) {
    try {
      kept = await lookUp(repos);
      mkdirSync(path.dirname(KEPT), { recursive: true });
      writeFileSync(KEPT, JSON.stringify(kept));
    } catch (e) {
      if (!kept) throw e;
      console.warn('lab-versions: GitHub did not answer, so the versions of the last time are used.');
    }
  }
  return { ...kept, ...pinned(data.actions) };
}

export function labVersions(): Plugin {
  let made: Promise<Versions> | null = null;
  return {
    name: 'shipblocks-lab-versions',
    resolveId(id) { return id === ID ? '\0' + ID : undefined; },
    async load(id) { return id === '\0' + ID ? 'export default ' + JSON.stringify(await (made ??= versions().catch((e: unknown) => { made = null; throw e; }))) : undefined; },
  };
}
