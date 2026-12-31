// Helpers for labs where the learner edits a file: jobs, steps, commands, env and secrets of it.
import { evaluate, truth, UNKNOWN } from '../builder/play/conditions.ts';
import type { Known, Lookup } from '../builder/play/conditions.ts';
import { actionOf } from '../check/parse.ts';
import type { Job, Step } from '../check/parse.ts';
import { readScript } from '../check/shell.ts';
import { OFF } from '../check/shell.ts';
import type { Cmd } from '../check/shell.ts';
import { findExprs } from '../check/taint.ts';
import { cannot, no, PASS, runs } from './checks.ts';
import type { FileCase, Line } from './types.ts';

// ---------- jobs, steps and commands ----------
export const jobsIn = (c: FileCase): Job[] => c.report.workflow.jobs;
// A step or a job with if: false never runs, so it does not count.
const off = (c: FileCase, map: Job['map']): boolean => /^(?:\$\{\{\s*)?false(?:\s*\}\})?$/.test(c.report.workflow.str(map, 'if').trim());
export const liveSteps = (c: FileCase, j: Job): Step[] => (off(c, j.map) ? [] : j.steps.filter((s) => !off(c, s.map)));
export const stepsIn = (c: FileCase): Step[] => jobsIn(c).flatMap((j) => liveSteps(c, j));
export const cmdsOf = (s: Step): Cmd[] => (s.run ? readScript(s.run.value).cmds : []);
export const lineOf = (c: FileCase, x: { from: number } | null | undefined): { line: number } | null => (x ? { line: c.report.workflow.lineAt(x.from) } : null);
// The line of a key at the top of the file, else line 1.
export const topLine = (c: FileCase, key: string): { line: number } => lineOf(c, c.report.workflow.get(c.report.workflow.root, key)) ?? { line: 1 };
export const nameOfStep = (s: Step): string => (s.name ? `**${s.name}**` : `${s.n + 1} of job \`${s.job.id}\``);

// want: 'owner/repo' for an action, anything else is a command. Are they all there, in this order?
const isAction = (w: string): boolean => /^[\w-]+\/[\w.-]+$/.test(w);
export function lost(c: FileCase, j: Job, want: readonly string[]): string | null {
  const steps = liveSteps(c, j);
  let at = 0;
  for (const w of want) {
    const k = steps.findIndex((s, i) => i >= at && (isAction(w) ? actionOf(s) === w.toLowerCase() : runs(s.run?.value ?? '', w)));
    if (k < 0) return w;
    at = k;
  }
  return null;
}
export const jobWith = (c: FileCase, want: readonly string[]): Job | undefined => jobsIn(c).find((j) => lost(c, j, want) === null);

// ---------- env and secrets ----------
export interface EnvEntry { key: string; value: string; from: number }
export function envOf(c: FileCase, map: Job['map'] | null): EnvEntry[] {
  const wf = c.report.workflow;
  return wf.entries(wf.get(map, 'env')?.value).map((e) => ({ key: e.key, value: wf.textOf(e.value)?.value ?? '', from: e.from }));
}
// Every text in a part of the parsed file.
export function textsIn(v: unknown): string[] {
  return typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(textsIn) : [];
}
// The secrets a text asks for, in upper case. '*' is all of them.
export function secretsIn(v: unknown): string[] {
  return textsIn(v).flatMap((t) => findExprs(t)).flatMap((e) => Array.from(e.body.matchAll(/(?<![\w.-])secrets\b\s*(?:\.\s*([\w-]+)|\[\s*'([^']+)'\s*\])?/gi), (m) => (m[1] ?? m[2] ?? '*').toUpperCase()));
}
// Does the shell fill in one of these names in a word?
export const reads = (words: readonly string[], names: readonly string[]): boolean => names.some((n) => words.some((w) => new RegExp(`\\$(?:${n}\\b|\\{${n}\\b)`).test(w)));


// ---------- what a command gets ----------
// The env of a step, with that of its job and of the file.
export function envFor(c: FileCase, s: Step): Map<string, string> {
  return new Map([...envOf(c, c.report.workflow.root), ...envOf(c, s.job.map), ...envOf(c, s.map)].map((e) => [e.key, e.value]));
}
const PRINTS = /^(?:echo|printf)$/, NAME = /\$(?:([A-Za-z_]\w*)|\{([A-Za-z_]\w*)\})/g, MAX_WORD = 5000;
const fill = (text: string, values: ReadonlyMap<string, string>): string => text.replace(NAME, (all, a?: string, b?: string) => values.get((a ?? b)!) ?? all).slice(0, MAX_WORD);
// What the echo and printf commands of a $( ) print.
const printed = (script: string, values: ReadonlyMap<string, string>): string[] =>
  readScript(script).cmds.filter((x) => PRINTS.test(x.words[0]!) && !x.piped).map((x) => fill(x.live.slice(1).join(' '), values));
// Each command of a step. own: its words. more: what it gets from its $( ), from <<, <<< and |.
// Names with a plain value are filled in, as in BODY="Hi $TITLE". A name with a ${{ }} stays.
export interface Got { cmd: Cmd; own: string[]; more: string[] }
export function gotBy(c: FileCase, s: Step): Got[] {
  if (!s.run) return [];
  const { cmds, puts } = readScript(s.run.value);
  const values = new Map([...envFor(c, s)].filter(([, v]) => !v.includes('${{')).map(([k, v]) => [k, v.replaceAll('$', OFF)]));
  let p = 0;
  const own: string[][] = [], more: string[][] = [];
  cmds.forEach((x, i) => {
    for (; p < puts.length && puts[p]!.before <= i; p++) { const a = puts[p]!; values.set(a.name, [fill(a.live, values), ...a.subs.flatMap((y) => printed(y, values))].join(' ').trim()); }
    own.push(x.live.map((w) => fill(w, values)));
    more.push([fill(x.doc, values), fill(x.here, values), ...x.subs.flatMap((y) => printed(y, values))]);
    if (x.gives && PRINTS.test(x.words[0]!)) values.set(x.gives, own[i]!.slice(1).join(' '));
  });
  return cmds.map((cmd, i) => ({ cmd, own: own[i]!, more: [...more[i]!, ...cmds.flatMap((x, k) => (x.into === i || (x.host === i && PRINTS.test(x.words[0]!)) ? [...own[k]!, ...more[k]!] : []))] }));
}
// Everything the shell fills in, in any command of a script.
export function liveIn(script: string, depth = 0): string[] {
  const { cmds, puts } = readScript(script), subs = [...cmds, ...puts].flatMap((x) => x.subs);
  return [...cmds.flatMap((x) => [...x.live, x.doc, x.here]), ...puts.map((x) => x.live), ...(depth < 4 ? subs.flatMap((x) => liveIn(x, depth + 1)) : [])];
}

// ---------- a concurrency group ----------
// The group and cancel-in-progress are filled in for made-up runs, and the results are compared.
const GROUPS = '`github.ref`, `github.head_ref` and `github.event.pull_request.number`';
const CANCELS = "It can read `${{ github.event_name == 'pull_request' }}`, `${{ github.ref != 'refs/heads/main' }}` and `${{ github.ref_name != 'main' }}`. It can also read `true`, when the group uses `github.run_id` for runs without a pull request.";
const UNREAD = 'The preview cannot tell which runs are stopped. ' + CANCELS;
type Made = (name: string) => Known | undefined;
function made(run: number, pull: number | null): Made {
  const all = new Map<string, Known>(Object.entries({
    'github.workflow': 'ci', 'github.repository': 'owner/repo', 'github.event.repository.default_branch': 'main', 'github.ref_type': 'branch',
    'github.run_id': run, 'github.run_number': run, 'github.sha': 'commit-' + run,
    ...(pull === null
      ? { 'github.event_name': 'push', 'github.ref': 'refs/heads/main', 'github.ref_name': 'main', 'github.head_ref': '', 'github.base_ref': '', 'github.event.number': null }
      : {
        'github.event_name': 'pull_request', 'github.ref': `refs/pull/${pull}/merge`, 'github.ref_name': `${pull}/merge`, 'github.head_ref': 'branch-' + pull, 'github.base_ref': 'main', 'github.event.number': pull,
        'github.event.pull_request.number': pull, 'github.event.pull_request.head.ref': 'branch-' + pull, 'github.event.pull_request.head.sha': 'head-' + run,
      }),
  }));
  return (name) => all.get(name) ?? (all.has(name) || (pull === null && name.startsWith('github.event.pull_request.')) ? null : undefined);
}
const look = (m: Made): Lookup => (name) => { const v = m(name); return v === undefined ? UNKNOWN : v; };
// Does the if: of a job let it run, for a pull request or for a push to main? null: cannot tell.
export function jobRuns(c: FileCase, j: Job, on: 'pull' | 'main'): boolean | null {
  const cond = c.report.workflow.str(j.map, 'if').trim(), m = look(made(1, on === 'pull' ? 7 : null));
  return cond ? truth(evaluate(cond, (name) => (name === 'always()' || name === 'success()' ? true : name === 'failure()' || name === 'cancelled()' ? false : m(name)))) : true;
}
interface Group { group: string; cancel: unknown; queue: unknown }
function groupOf(v: any): Group | null {
  const g = v && typeof v === 'object' ? v : { group: v };
  return g.group === undefined || g.group === null || g.group === '' ? null : { group: String(g.group), cancel: g['cancel-in-progress'], queue: g.queue };
}
// GitHub does not look at upper and lower case here. null: cannot tell.
function filled(text: string, m: Made): string | null {
  let out = '', at = 0;
  for (const e of findExprs(text)) {
    const v = evaluate(e.body, look(m));
    if (v === UNKNOWN) return null;
    out += text.slice(at, e.from) + (v ?? '');
    at = e.to;
  }
  return (out + text.slice(at)).toLowerCase();
}
function cancels(g: Group, m: Made): boolean | null {
  if (g.cancel === undefined || g.cancel === null) return false;
  if (typeof g.cancel === 'boolean') return g.cancel;
  const text = String(g.cancel).trim(), e = findExprs(text);
  if (e.length !== 1 || e[0]!.from !== 0 || e[0]!.to !== text.length) return null;
  const v = evaluate(e[0]!.body, look(m));
  return typeof v === 'string' ? null : truth(v);
}
const MISSING = 'There is no `concurrency` group at the top of the file.';
export function groupPerPull(c: FileCase): Line {
  const g = groupOf(c.doc.concurrency);
  if (!g) return no(MISSING);
  const a = filled(g.group, made(1, 7)), b = filled(g.group, made(2, 8));
  if (a === null || b === null) return cannot(`The preview cannot fill in the group \`${g.group}\`. It can read names such as ${GROUPS}.`);
  return a === b ? no('Two different pull requests get the same group.') : PASS;
}
// A new run of a pull request stops the old one.
export function stopsOldPull(c: FileCase): Line {
  const g = groupOf(c.doc.concurrency);
  if (!g) return no(MISSING);
  const unread = cannot(UNREAD);
  if (g.queue === 'max' && g.cancel) return cannot('The preview cannot read `queue: max` together with `cancel-in-progress`. GitHub does not take the two together when a run must be stopped.');
  const old = filled(g.group, made(1, 7)), next = filled(g.group, made(2, 7)), stops = cancels(g, made(2, 7));
  if (old === null || next === null || stops === null) return unread;
  if (!stops) return no('A new run for a pull request does not stop the older one.');
  if (old !== next) return no('Two runs of the same pull request get two different groups. So the new run does not stop the older one.');
  return PASS;
}
// The same, and nothing stops a run on main.
export function cancelsOnlyPulls(c: FileCase): Line {
  const first = stopsOldPull(c), g = groupOf(c.doc.concurrency);
  if (first.mark !== 'pass' || !g) return first;
  const unread = cannot(UNREAD), old = filled(g.group, made(1, 7));
  if (old === filled(g.group, made(1, null))) return no('A pull request and **main** have the same group. So a pull request can stop a run on **main**.');
  // A job can have a group of its own.
  const own = jobsIn(c).map((j) => groupOf(c.doc.jobs?.[j.id]?.concurrency));
  for (const x of own) {
    if (!x || cancels(x, made(2, 7)) === false) continue;
    const pull = filled(x.group, made(2, 7)), main = filled(x.group, made(1, null));
    if (pull === null || main === null) return unread;
    if (pull === main) return cancels(x, made(2, 7)) ? no('A pull request and **main** have the same group in one job. So a pull request can stop that job on **main**.') : unread;
  }
  for (const x of [g, ...own]) {
    const on = x ? cancels(x, made(2, null)) : false;
    if (!x || on === false) continue;
    const first = filled(x.group, made(1, null)), second = filled(x.group, made(2, null));
    if (first !== null && second !== null && first !== second) continue;
    if (on === null || first === null || second === null) return unread;
    return no('A new push to **main** stops the older run on **main** while it is still working.');
  }
  return PASS;
}
