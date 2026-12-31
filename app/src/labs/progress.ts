// What the browser keeps of a lab. Each lab has its own keys, and all of them start with
// flowshelf-labs-, so a lab never touches the blocks saved by the builder page.
import type { StorageLike } from '../builder/ui/store.ts';
import type { Graph } from '../builder/core/types.ts';
import type { Answer, Req, Result } from './grade.ts';
import type { Lab } from './types.ts';

export const PREFIX = 'flowshelf-labs-';
// The learner needs this many failed checks before the answer can be shown.
export const ANSWER_AFTER = 3;
export type LabState = 'new' | 'started' | 'passed' | 'helped';
export type Store = StorageLike & Pick<Storage, 'removeItem'> & { key(i: number): string | null; readonly length: number };

export interface Progress {
  // The form of the lab this belongs to (formOf).
  lab: string;
  // Learn: the steps that are done. at: the open one; the number of steps means the test.
  done: number[];
  at: number;
  // Test: the answers of the parts without blocks (the blocks have a store of their own).
  answers: Record<number, Answer>;
  // Learn: the changed texts, by the step that brought them.
  texts: Record<number, string>;
  // Learn: the blocks or the text at the start of each step, to do a step again.
  starts: Record<number, Graph | string>;
  // The learner changed something in the test.
  touched: boolean;
  // Logs this learner has had, by part.
  seen: Record<number, string[]>;
  results: Result[] | null;
  // The answer of the last check, as text.
  checked: string;
  // Counted failed checks: in all, and by requirement.
  fails: number;
  failed: Record<string, number>;
  // The hidden cases the learner got a hint for.
  found: string[];
  // Hints that were opened, by requirement.
  opened: Record<string, number[]>;
  shown: boolean;
  passed: '' | 'clean' | 'help';
}
export const EMPTY: Progress = { lab: '', done: [], at: 0, answers: {}, texts: {}, starts: {}, touched: false, seen: {}, results: null, checked: '', fails: 0, failed: {}, found: [], opened: {}, shown: false, passed: '' };

const keyOf = (id: string): string => PREFIX + id + '-progress';
export function readProgress(s: Pick<Store, 'getItem'> | null, id: string): Progress {
  try {
    const x: unknown = JSON.parse(s?.getItem(keyOf(id)) ?? 'null');
    if (!x || typeof x !== 'object') return EMPTY;
    const p = { ...EMPTY, ...(x as Partial<Progress>) };
    return Array.isArray(p.done) && Array.isArray(p.found) && typeof p.at === 'number' && typeof p.fails === 'number' && [p.answers, p.texts, p.starts, p.seen, p.failed, p.opened].every((o) => o && typeof o === 'object') ? p : EMPTY;
  } catch { return EMPTY; }
}
export function saveProgress(s: Pick<Store, 'setItem'> | null, id: string, p: Progress): boolean {
  if (!s) return false;
  try { s.setItem(keyOf(id), JSON.stringify(p)); return true; } catch { return false; }
}
export function stateOf(p: Progress): LabState {
  if (p.passed) return p.passed === 'help' ? 'helped' : 'passed';
  return p.done.length || p.checked || p.touched ? 'started' : 'new';
}
// Removes everything one lab keeps, and nothing else.
export function clearLab(s: Store | null, id: string): void {
  if (!s) return;
  try {
    const keys = Array.from({ length: s.length }, (_, i) => s.key(i)).filter((k): k is string => !!k?.startsWith(PREFIX + id + '-'));
    for (const k of keys) s.removeItem(k);
  } catch { /* nothing is kept */ }
}

// Changes when the steps or the tasks of a lab change. New versions of actions do not count.
export function formOf(lab: Lab): string {
  const text = JSON.stringify([lab.learn.map((s) => [s.work, s.look, s.pick]), lab.parts], (k, v: unknown) => (k === 'pins' ? undefined : typeof v === 'string' ? v.replace(/(uses: [^\s@]+)@\S+([ \t]+#[^\n]*)?/g, '$1') : v));
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
// The progress for this form of the lab. After a change of the lab, the old blocks and answers do
// not fit any more: they go away, and only a pass stays.
export function openProgress(s: Store | null, lab: Lab): Progress {
  const p = readProgress(s, lab.id), form = formOf(lab);
  if (p.lab === form) return p;
  const next = { ...EMPTY, lab: form, passed: p.passed };
  clearLab(s, lab.id);
  saveProgress(s, lab.id, next);
  return next;
}

// The steps that share one work area: from the step that brings it to the one before the next.
export function areaOf(lab: Lab, at: number): { from: number; to: number } {
  const from = Math.max(0, lab.learn.findLastIndex((s, i) => i <= at && !!s.work)), next = lab.learn.findIndex((s, i) => i > at && !!s.work);
  return { from, to: next < 0 ? lab.learn.length : next };
}
// Step at is new again, and so are the later steps in the same work area: their blocks go away.
export function redoStep(p: Progress, lab: Lab, at: number): Progress {
  const { from, to } = areaOf(lab, at), texts = { ...p.texts }, was = p.starts[at];
  if (typeof was === 'string') texts[from] = was; else delete texts[from];
  return { ...p, at, texts, done: p.done.filter((i) => i < at || i >= to), starts: Object.fromEntries(Object.entries(p.starts).filter(([i]) => Number(i) <= at || Number(i) >= to)) };
}

const usedHelp = (p: Progress): boolean => p.shown || Object.values(p.opened).some((o) => o.includes(2));
// After Check my answer. A failed check counts only when the answer changed since the last one.
export function afterCheck(p: Progress, answer: string, results: Result[]): Progress {
  const bad = results.filter((r) => r.mark !== 'pass'), next = { ...p, results, checked: answer };
  // One hidden case at a time: a new one is shown only when those seen before are right.
  if (bad.length && bad.every((r) => r.hidden) && !bad.some((r) => p.found.includes(r.id))) next.found = [...p.found, bad[0]!.id];
  if (!bad.length) return { ...next, passed: p.passed === 'clean' || !usedHelp(p) ? 'clean' : 'help' };
  if (answer === p.checked) return next;
  const failed = { ...p.failed };
  for (const r of bad) if (!r.hidden || next.found.includes(r.id)) failed[r.id] = (failed[r.id] ?? 0) + 1;
  return { ...next, fails: p.fails + 1, failed };
}
// How many hints of a requirement can be opened now.
export const hintsReady = (p: Progress, r: Pick<Req, 'id' | 'hints'>): number => Math.min(r.hints.length, p.failed[r.id] ?? 0);
export function openHint(p: Progress, id: string, n: number): Progress {
  const was = p.opened[id] ?? [];
  return was.includes(n) ? p : { ...p, opened: { ...p.opened, [id]: [...was, n] } };
}

// A storage for createStore: every key gets the prefix of the lab. first: what the canvas holds
// before the learner changed anything.
export function labStorage(s: StorageLike | null, area: string, seedKey: string, first: string): StorageLike {
  const mine = new Map<string, string>(), pre = PREFIX + area + '-';
  return {
    getItem(k) {
      let v: string | null = null;
      try { v = s ? s.getItem(pre + k) : null; } catch { /* as if nothing is kept */ }
      return v ?? mine.get(k) ?? (k === seedKey ? first : null);
    },
    setItem(k, v) { mine.set(k, v); s?.setItem(pre + k, v); },
  };
}
