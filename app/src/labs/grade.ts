// Grades an answer: every requirement, in one check. Pure, and the same answer gives the same result.
import { RULES } from '../errors/rules.ts';
import { builderCase, fileCase, no, PASS } from './checks.ts';
import type { CheckKind, Env, Lab, LabLog, Line, LogPart, LogPick, Part, Requirement } from './types.ts';
import type { Graph } from '../builder/core/types.ts';

// By the kind of the part: the blocks, the text, the picked ids (in order), or one pick for each log.
export type Answer = Graph | string | string[] | LogPick[];
export interface Result extends Line { id: string; kind: CheckKind; text: string; hidden?: true }
export interface Req { id: string; part: number; kind: CheckKind; text: string; hints: readonly string[]; hidden?: true }

// Ids are only unique in a part.
const reqId = (part: number, id: string): string => part + '.' + id;
export function requirements(lab: Lab): Req[] {
  return lab.parts.flatMap((p, part): Req[] => (p.kind === 'log'
    ? Array.from({ length: p.count }, (_, i) => ({ id: reqId(part, 'log' + (i + 1)), part, kind: 'cause' as const, text: `Log ${i + 1}: the line and the cause are right.`, hints: [p.hint] }))
    : (p.reqs as Requirement<unknown>[]).map((r) => ({ id: reqId(part, r.id), part, kind: r.kind, text: r.text, hints: r.hints, ...(r.hidden ? { hidden: r.hidden } : {}) }))));
}

export function gradeLog(log: LabLog, pick: LogPick | undefined): Line {
  if (!pick || pick.line === null) return no('No line is picked.');
  if (!pick.cause) return no('No cause is picked.');
  const line = pick.line >= log.from && pick.line <= log.to, cause = pick.cause === log.rule;
  if (line && cause) return PASS;
  return no(line ? 'The line is right, but that is not the cause.' : cause ? 'The cause is right, but the run did not stop at that line.' : 'The run did not stop at that line, and that is not the cause.');
}

function gradePart(env: Env, p: Part, part: number, answer: Answer, hidden: boolean): Result[] {
  if (p.kind === 'log') {
    if (hidden) return [];
    const picks = answer as LogPick[];
    return Array.from({ length: p.count }, (_, i) => {
      const log = p.pool.find((l) => l.id === picks[i]?.log);
      return { id: reqId(part, 'log' + (i + 1)), kind: 'cause' as const, text: `Log ${i + 1}: the line and the cause are right.`, ...(log ? gradeLog(log, picks[i]) : no('No line is picked.')) };
    });
  }
  const run = <C>(reqs: Requirement<C>[], c: C): Result[] => reqs.filter((r) => !!r.hidden === hidden).map((r) => ({ id: reqId(part, r.id), kind: r.kind, text: r.text, ...(r.hidden ? { hidden: r.hidden } : {}), ...r.check(c) }));
  if (p.kind === 'builder') return run(p.reqs, builderCase(env, answer as Graph));
  if (p.kind === 'file') return run(p.reqs, fileCase(env, answer as string));
  return run(p.reqs, answer as string[]);
}
export const passed = (results: Result[]): boolean => results.length > 0 && results.every((r) => r.mark === 'pass');
// The hidden cases come only after a right answer to everything else.
export function grade(env: Env, lab: Lab, answers: Answer[]): Result[] {
  const run = (hidden: boolean): Result[] => lab.parts.flatMap((p, i) => gradePart(env, p, i, answers[i]!, hidden)), open = run(false);
  return passed(open) ? [...open, ...run(true)] : open;
}

// Where hint 2 points: a block of the answer or a line of the text.
export function whereOf(env: Env, p: Part, id: string, answer: Answer): { node?: string; line?: number } | null {
  const own = id.slice(id.indexOf('.') + 1);
  if (p.kind === 'builder') return p.reqs.find((r) => r.id === own)?.where?.(builderCase(env, answer as Graph)) ?? null;
  if (p.kind === 'file') return p.reqs.find((r) => r.id === own)?.where?.(fileCase(env, answer as string)) ?? null;
  return null;
}

export function startOf(p: Part, random: () => number): Answer {
  if (p.kind === 'builder') return p.start;
  if (p.kind === 'file') return p.text;
  if (p.kind === 'log') return draw(p, random);
  return p.kind === 'order' ? p.items.map((x) => x.id) : [];
}
export function rightOf(p: Part, now: Answer): Answer {
  if (p.kind !== 'log') return p.answer;
  return (now as LogPick[]).map((x) => { const l = p.pool.find((y) => y.id === x.log)!; return { log: l.id, line: l.from, cause: l.rule }; });
}

// ---------- the logs of a log test ----------
const blank = (l: LabLog): LogPick => ({ log: l.id, line: null, cause: null });
function mix<T>(list: T[], random: () => number): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) { const k = Math.floor(random() * (i + 1)); [out[i], out[k]] = [out[k]!, out[i]!]; }
  return out;
}
export function draw(p: LogPart, random: () => number): LogPick[] {
  const pool = mix(p.pool, random), must = Object.entries(p.atLeast ?? {}).flatMap(([g, n]) => pool.filter((l) => l.group === g).slice(0, n));
  return mix([...must, ...pool.filter((l) => !must.includes(l))].slice(0, p.count), random).map(blank);
}
// A new log in the place of each wrong one: of the same group, not one that is on the page, and one
// that was not seen yet when there is one.
export function redraw(p: LogPart, picks: LogPick[], results: Line[], seen: string[], random: () => number): LogPick[] {
  const used = new Set(picks.map((x) => x.log));
  return picks.map((x, i) => {
    // A log without an answer stays: nothing was guessed.
    if (results[i]?.mark === 'pass' || x.line === null || !x.cause) return x;
    const was = p.pool.find((l) => l.id === x.log), rest = mix(p.pool.filter((l) => !used.has(l.id) && (!p.atLeast || l.group === was?.group)), random);
    const next = rest.find((l) => !seen.includes(l.id)) ?? rest[0];
    if (!next) return blank(was!);
    used.add(next.id);
    return blank(next);
  });
}
// The four choices of a log, always in the same order for one log.
export function choices(log: LabLog): { id: string; title: string }[] {
  const key = (s: string): number => { let h = 7; for (const ch of log.id + s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
  return [log.rule, ...log.wrong].sort((a, b) => key(a) - key(b)).map((id) => ({ id, title: RULES.find((r) => r.id === id)?.title ?? id }));
}
