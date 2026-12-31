// The questions a lab can ask about an answer. Pure. Each one gives a Line: pass, not yet or
// cannot tell, with one sentence on what happened.
import { blockTitle } from './words.ts';
import { oneLine } from '../builder/core/yaml.ts';
import type { GraphNode } from '../builder/core/types.ts';
import type { PlayStatus } from '../builder/ui/contract.ts';
import { playFrames, failBlocked, jobsOf } from '../builder/play/plan.ts';
import { eventOf, readWorkflow, startsOn } from '../builder/play/events.ts';
import type { EventId, PlayEvent } from '../builder/play/events.ts';
import type { PlayJob } from '../builder/play/plan.ts';
import { checkWorkflow } from '../check/rules.ts';
import type { RuleId } from '../check/rules.ts';
import type { BuilderCase, Env, FileCase, Line, LivePlay } from './types.ts';
import type { Graph } from '../builder/core/types.ts';

export const PASS: Line = { mark: 'pass', why: '' };
export const no = (why: string): Line => ({ mark: 'no', why });
export const cannot = (why: string): Line => ({ mark: 'cannot', why });
export const when = (ok: boolean, why: string): Line => (ok ? PASS : no(why));
// The first line that is not a pass.
export function all(...lines: Array<Line | (() => Line)>): Line {
  for (const l of lines) { const r = typeof l === 'function' ? l() : l; if (r.mark !== 'pass') return r; }
  return PASS;
}

// ---------- the two kinds of case ----------
// graded: the default branch of Start is main, so "push to main" is a push to main.
export function builderCase(env: Env, from: Graph, play: LivePlay | null = null, graded = true): BuilderCase {
  const graph = graded ? { edges: from.edges, nodes: from.nodes.map((n) => (n.type === 'start' ? { ...n, props: { ...(n.props as object), defaultBranch: 'main' } } : n)) } : from;
  const result = env.b.compile(graph), flow = readWorkflow(result), text = result.files.find((f) => f.main)?.text ?? '';
  return { env, graph, result, flow, jobs: jobsOf(result, flow), text, doc: parse(env, text), play };
}
export function fileCase(env: Env, text: string): FileCase { return { env, text, report: checkWorkflow(env.Y, text), doc: parse(env, text) }; }
export function parse(env: Env, text: string): any {
  try { const d: unknown = env.Y.parse(text); return d && typeof d === 'object' ? d : {}; } catch { return {}; }
}

// ---------- blocks by role ----------
export type Role = 'test' | 'lint' | 'publish' | 'release' | 'alert' | 'sign';
const ONE: Partial<Record<Role, string>> = { lint: 'checkCode', release: 'githubRelease', alert: 'notify', sign: 'attest' };
const NAMES: Record<Role, string> = {
  test: 'block that runs the tests', lint: '**Check code** block', publish: '**Publish** block', release: '**Make a GitHub release** block',
  alert: '**Tell me when it fails** block', sign: '**Sign saved files** block',
};
// { type } a block of that type. { command } a Run a command block that holds this command.
export type Find = Role | { type: string } | { command: string };
const joined = (c: BuilderCase, n: GraphNode): boolean => !!c.result.jobOf[n.id];
export function find(c: BuilderCase, what: Find): GraphNode[] {
  return c.graph.nodes.filter((n) => {
    if (n.type === 'start') return typeof what === 'object' && 'type' in what && what.type === 'start';
    if (!joined(c, n)) return false;
    if (typeof what === 'object') return 'type' in what ? n.type === what.type : n.type === 'runCommand' && runs(String((n.props as { command?: unknown } | undefined)?.command ?? ''), what.command);
    if (what === 'test') return c.result.types[n.id]?.gives.includes('tested') ?? false;
    if (what === 'publish') return !!c.env.b.publishOf(n.type);
    return n.type === ONE[what];
  });
}
export function nameOf(c: BuilderCase, what: Find): string {
  if (typeof what === 'string') return NAMES[what];
  return 'type' in what ? `**${blockTitle(c.env.b, what.type)}** block` : `**Run a command** block with \`${what.command}\``;
}
export const missing = (c: BuilderCase, what: Find): Line => no(`There is no ${nameOf(c, what)} that is joined to **Start**.`);
// Does a script run this command? Only where a command can start, so `echo npm pack` does not count.
export function runs(script: string, command: string): boolean {
  const esc = command.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return script.split('\n').some((l) => !/^\s*#/.test(l) && new RegExp(`(^|[;&|(])\\s*(?:[A-Za-z_]\\w*=\\S*\\s+)*${esc}($|[\\s;&|)])`).test(l));
}

// ---------- jobs ----------
export const jobIndex = (c: BuilderCase, id: string): number => c.jobs.findIndex((j) => j.blocks.includes(id));
export function waits(jobs: PlayJob[], a: number, b: number): boolean {
  const seen = new Set<number>(), todo = [...(jobs[a]?.needs ?? [])];
  while (todo.length) { const k = todo.pop()!; if (seen.has(k)) continue; seen.add(k); todo.push(...(jobs[k]?.needs ?? [])); }
  return seen.has(b);
}
// The job of a block in the parsed file (its first job, for a big block), and the name of that job there.
export function jobKey(c: BuilderCase, id: string): string { return c.jobs[jobIndex(c, id)]?.jobs[0]?.id ?? ''; }
export function jobYaml(c: BuilderCase, id: string): any { return c.doc.jobs?.[jobKey(c, id)] ?? null; }
export function stepsOf(job: any): any[] { return Array.isArray(job?.steps) ? job.steps.filter((s: unknown) => s && typeof s === 'object') : []; }
const line = (c: BuilderCase, id: string): number => c.result.spans[id]?.[0]?.from ?? -1;

// ---------- the kinds of check ----------
export function valid(c: BuilderCase): Line {
  const p = c.result.problems.find((x) => x.level === 'error');
  return p ? no('The builder shows an error: ' + p.text) : when(c.jobs.length > 0, 'No block is joined to **Start**, so there is nothing to run.');
}
export function validFile(c: FileCase): Line {
  const p = c.report.findings.find((f) => f.rule === 'broken');
  return p ? no(`Line ${p.line}: ${p.title}.`) : when(!c.report.unreadable && !!c.doc.jobs, 'The file is not a workflow: it has no jobs.');
}

export function pushTo(branch: string): PlayEvent {
  return { id: 'branch', label: '', what: `You push to ${branch}`, name: 'push', ref: 'refs/heads/' + branch, dryRun: null, target: branch };
}
export type When = 'pr' | 'hand' | { push: string };
const says = (e: When): string => (e === 'pr' ? 'A pull request' : e === 'hand' ? 'A run by hand' : `A push to **${e.push}**`);
export function starts(c: BuilderCase, e: When, want = true): Line {
  if (!c.flow) return no('There is no workflow file yet.');
  const s = startsOn(typeof e === 'string' ? eventOf(e, c.flow, 'main') : pushTo(e.push), c.flow).starts;
  if (want && s && typeof e !== 'string' && c.flow.paths.length) return no(`${says(e)} starts a run only when some files change.`);
  if (s === null) return cannot(`The preview cannot read the list in Start, so it cannot say what ${says(e).toLowerCase()} does. It reads plain names and patterns with stars.`);
  return when(s === want, says(e) + (s ? ' starts a run.' : ' does not start a run.'));
}

export function order(c: BuilderCase, later: Find, first: Find): Line {
  const a = find(c, later), b = find(c, first);
  if (!a.length) return missing(c, later);
  if (!b.length) return missing(c, first);
  // Every later block waits for every first block.
  const bad = a.some((x) => b.some((y) => !waits(c.jobs, jobIndex(c, x.id), jobIndex(c, y.id))));
  return when(!bad, `The ${nameOf(c, later)} does not wait for the ${nameOf(c, first)}.`);
}
export function sideBySide(c: BuilderCase, one: Find, two: Find): Line {
  const a = find(c, one), b = find(c, two);
  if (!a.length) return missing(c, one);
  if (!b.length) return missing(c, two);
  for (const x of a) for (const y of b) {
    const i = jobIndex(c, x.id), k = jobIndex(c, y.id);
    if (i === k) return no(`The ${nameOf(c, one)} and the ${nameOf(c, two)} are in the same job.`);
    if (waits(c.jobs, i, k)) return no(`The ${nameOf(c, one)} waits for the ${nameOf(c, two)}. They do not run at the same time.`);
    if (waits(c.jobs, k, i)) return no(`The ${nameOf(c, two)} waits for the ${nameOf(c, one)}. They do not run at the same time.`);
  }
  return PASS;
}
// One pair is in the same job, the first above the second.
export function above(c: BuilderCase, first: Find, second: Find): Line {
  const a = find(c, first), b = find(c, second);
  if (!a.length) return missing(c, first);
  if (!b.length) return missing(c, second);
  const same = a.flatMap((x) => b.filter((y) => jobIndex(c, x.id) === jobIndex(c, y.id)).map((y) => line(c, x.id) < line(c, y.id)));
  if (!same.length) return no(`The ${nameOf(c, first)} and the ${nameOf(c, second)} are in two jobs.`);
  return when(same.includes(true), `The ${nameOf(c, first)} is below the ${nameOf(c, second)}.`);
}

const EVENT: Record<string, string> = { push: 'On a push to **main**', pr: 'On a pull request', hand: 'On a run by hand', handDry: 'On a run by hand with dry run on' };
const ENDS: Record<PlayStatus, string> = { ok: 'ran', skip: 'was skipped', fail: 'failed', part: 'ran only partly', wait: 'has no clear end', run: 'has no clear end' };
// published and not published are for a publish block.
export type End = 'ok' | 'skip' | 'fail' | 'published' | 'not published';
export function plays(c: BuilderCase, event: EventId, tests: 'pass' | 'fail', want: Array<[Find, End]>): Line {
  const fail = tests === 'fail';
  if (fail && failBlocked(c.graph, c.result)) return no('There is no block that runs the tests.');
  const last = playFrames(c.graph, c.result, { b: c.env.b, event, failTests: fail }).at(-1);
  if (!last) return no('**Play** cannot start, because there is an error to fix first.');
  const go = c.flow ? startsOn(eventOf(event, c.flow, 'main'), c.flow) : null;
  const lead = (EVENT[event] ?? 'On this event') + (fail ? ', with failing tests,' : ',');
  if (go && !go.starts) return go.starts === null ? cannot(`${lead} the preview cannot tell if the workflow starts.`) : no(`${lead} nothing ran at all.`);
  if (event === 'push' && c.flow?.paths.length && want.some(([, end]) => end === 'ok' || end === 'published')) return no('A push to **main** starts a run only when some files change.');
  for (const [what, end] of want) {
    const found = find(c, what);
    if (!found.length) return missing(c, what);
    // A job may be there twice: one good block is enough to run, all of them must be skipped.
    const ends = found.map((n) => last.status[n.id] ?? 'wait');
    const ok = (s: PlayStatus): boolean => (end === 'published' ? s === 'ok' : end === 'not published' ? s === 'skip' || s === 'part' : s === end);
    if (end === 'ok' || end === 'published' || end === 'fail' ? ends.some(ok) : ends.every(ok)) continue;
    const s = ends.find((x) => !ok(x))!;
    if (s === 'wait' || s === 'run') return cannot(`${lead} the preview cannot tell if the ${nameOf(c, what)} runs. It reads \`github.event_name\`, \`github.ref\` and \`github.ref_name\` with == and !=, and \`always()\`, \`failure()\`, \`success()\` and \`cancelled()\`.`);
    return no(`${lead} the ${nameOf(c, what)} ${ENDS[s]}.`);
  }
  return PASS;
}

// Is the text free of findings of these rules?
export function clean(c: BuilderCase | FileCase, ...rules: RuleId[]): Line {
  const report = 'report' in c ? c.report : checkWorkflow(c.env.Y, c.text);
  if (report.unreadable) return no('The file cannot be read.');
  const f = report.findings.find((x) => rules.includes(x.rule));
  if (f) return no(`Line ${f.line}: ${f.title}.`);
  if (report.more) return cannot('The file has more problems than the checker shows.');
  return report.unsure.length ? cannot(report.unsure[0]!) : PASS;
}

// The rights a job has: its own, else those of the file. 'all' for write-all and the like.
export function rights(doc: any, job: any): Record<string, string> | 'write-all' | 'read-all' | null {
  const p = job?.permissions ?? doc?.permissions;
  return p === undefined ? null : p === 'write-all' || p === 'read-all' ? p : p && typeof p === 'object' ? p : {};
}
export const writes = (r: ReturnType<typeof rights>): string[] => (r === null || r === 'write-all' ? ['all'] : r === 'read-all' ? [] : Object.keys(r).filter((k) => r[k] === 'write'));
export const commandOf = (n: GraphNode): string => oneLine(String((n.props as { command?: unknown } | undefined)?.command ?? ''));
