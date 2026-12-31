import { describe, expect, test } from 'vitest';
import { newest } from '../../scripts/lab-versions.ts';
import { createStore, STORE_KEY } from '../../src/builder/ui/store.ts';
import type { Result } from '../../src/labs/grade.ts';
import { draw, redraw } from '../../src/labs/grade.ts';
import { afterCheck, areaOf, clearLab, EMPTY, formOf, hintsReady, labStorage, openHint, openProgress, readProgress, redoStep, saveProgress, stateOf } from '../../src/labs/progress.ts';
import type { Lab, LogPart } from '../../src/labs/types.ts';
import { env } from './env.ts';

function memory(first: Record<string, string> = {}) {
  const m = new Map(Object.entries(first));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); }, key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size; }, keys: () => [...m.keys()] };
}
const res = (mark: Result['mark']): Result[] => [{ id: '0.a', kind: 'valid', text: '', mark, why: '' }], req = { id: '0.a', hints: ['1', '2', '3'] };

describe('progress', () => {
  test('a lab store never touches the blocks of the builder page', () => {
    const s = memory({ [STORE_KEY]: 'mine' }), first = JSON.stringify({ layout: 2, nodes: [{ id: 'start', type: 'start', x: 0, y: 0, props: {} }], edges: [] });
    const store = createStore(env.b, labStorage(s, 'events-test0', STORE_KEY, first));
    expect(store.getState().graph.nodes).toHaveLength(1);
    store.actions.addNode('checkout');
    expect(s.getItem(STORE_KEY)).toBe('mine');
    expect(s.keys().filter((k) => k !== STORE_KEY)).toEqual(['flowshelf-labs-events-test0-' + STORE_KEY]);
    // Open again: the work is still there.
    expect(createStore(env.b, labStorage(s, 'events-test0', STORE_KEY, first)).getState().graph.nodes).toHaveLength(2);
    s.setItem('flowshelf-labs-jobs-progress', 'other');
    clearLab(s, 'events');
    expect(s.keys().sort()).toEqual([STORE_KEY, 'flowshelf-labs-jobs-progress'].sort());
  });
  test('a step done again takes the later steps of its work area with it', () => {
    const work = { kind: 'file', name: 'a.yml', text: 'a' }, lab = { learn: [{ work }, {}, {}, { work }, {}] } as unknown as Lab;
    expect([areaOf(lab, 0), areaOf(lab, 2), areaOf(lab, 4)]).toEqual([{ from: 0, to: 3 }, { from: 0, to: 3 }, { from: 3, to: 5 }]);
    const p = redoStep({ ...EMPTY, at: 4, done: [0, 1, 2, 3], texts: { 0: 'abc', 3: 'x' }, starts: { 0: 'a', 1: 'ab', 2: 'abc', 3: 'a' } }, lab, 1);
    expect([p.at, p.done, p.texts, p.starts]).toEqual([1, [0, 3], { 0: 'ab', 3: 'x' }, { 0: 'a', 1: 'ab', 3: 'a' }]);
  });
  test('a failed check counts only when the answer changed', () => {
    let p = afterCheck(EMPTY, 'a', res('no'));
    expect([p.fails, hintsReady(p, req)]).toEqual([1, 1]);
    p = afterCheck(p, 'a', res('no'));
    expect(p.fails).toBe(1);
    p = afterCheck(p, 'b', res('cannot'));
    expect([p.fails, hintsReady(p, req)]).toEqual([2, 2]);
  });
  test('hidden cases are shown one at a time, and only a shown one gives hints', () => {
    const three = (...marks: Result['mark'][]): Result[] => [res('pass')[0]!, ...marks.map((mark, i) => ({ ...res(mark)[0]!, id: 'h' + i, hidden: true as const }))];
    let p = afterCheck(EMPTY, 'a', three('no', 'no', 'pass'));
    expect([p.found, p.failed, p.passed]).toEqual([['h0'], { h0: 1 }, '']);
    p = afterCheck(p, 'b', three('no', 'no', 'no'));
    expect([p.found, p.failed]).toEqual([['h0'], { h0: 2 }]);
    p = afterCheck(p, 'c', three('pass', 'no', 'no'));
    expect([p.found, p.failed]).toEqual([['h0', 'h1'], { h0: 2, h1: 1 }]);
    // Something else is wrong again: no new case.
    expect(afterCheck(p, 'd', res('no')).found).toEqual(['h0', 'h1']);
    expect(afterCheck(p, 'e', three('pass', 'pass', 'pass')).passed).toBe('clean');
  });
  test('the third hint or the answer make it a pass with help, and a clean pass stays', () => {
    expect(afterCheck(openHint(EMPTY, '0.a', 1), 'x', res('pass')).passed).toBe('clean');
    expect(afterCheck(openHint(EMPTY, '0.a', 2), 'x', res('pass')).passed).toBe('help');
    expect(afterCheck({ ...EMPTY, shown: true }, 'x', res('pass')).passed).toBe('help');
    expect(afterCheck({ ...EMPTY, shown: true, passed: 'clean' }, 'x', res('pass')).passed).toBe('clean');
  });
  test('a changed lab opens new, and a pass stays', () => {
    const lab = (text: string): Lab => ({ id: 'x', why: '', words: [], learn: [{ text: '', work: { kind: 'file', name: 'a.yml', text } }], parts: [] });
    const old = lab('- uses: actions/checkout@v1'), blocks = 'flowshelf-labs-x-learn0-' + STORE_KEY;
    const s = memory({ [blocks]: 'old', 'flowshelf-labs-other-progress': 'other' });
    saveProgress(s, 'x', { ...EMPTY, lab: formOf(old), done: [0], at: 1, passed: 'clean' });
    expect(openProgress(s, lab('- uses: actions/checkout@v2 # new'))).toMatchObject({ done: [0], at: 1 });
    expect(s.getItem(blocks)).toBe('old');
    for (let i = 0; i < 2; i++) expect(openProgress(s, lab('- run: ./new.sh'))).toMatchObject({ done: [], at: 0, passed: 'clean' });
    expect(s.keys().sort()).toEqual(['flowshelf-labs-other-progress', 'flowshelf-labs-x-progress']);
  });
  test('saved text that is broken is a new lab', () => {
    const s = memory({ 'flowshelf-labs-events-progress': '{"done":3}' });
    expect(readProgress(s, 'events')).toEqual(EMPTY);
    saveProgress(s, 'events', { ...EMPTY, done: [0] });
    expect(stateOf(readProgress(s, 'events'))).toBe('started');
  });
});

test('a wrong log is replaced by a new one, a right one stays', () => {
  const log = (id: string) => ({ id, rule: 'r', text: '', from: 1, to: 1, wrong: ['a', 'b', 'c'] as const });
  const part: LogPart = { kind: 'log', story: '', hint: '', count: 2, pool: ['a', 'b', 'c', 'd'].map(log) }, picks = draw(part, () => 0.5).map((p) => ({ ...p, line: 1, cause: 'a' }));
  expect(new Set(picks.map((p) => p.log)).size).toBe(2);
  const next = redraw(part, picks, [{ mark: 'pass', why: '' }, { mark: 'no', why: '' }], picks.map((p) => p.log), () => 0.5);
  expect(next[0]).toBe(picks[0]);
  expect(picks.map((p) => p.log)).not.toContain(next[1]!.log);
});
test('the newest plain version of an action', () => {
  const a = 'a'.repeat(40), b = 'b'.repeat(40), c = 'c'.repeat(40);
  expect(newest(`${a}\trefs/tags/v9.0.0\n${b}\trefs/tags/v10.0.1\n${c}\trefs/tags/v10.0.1^{}\n${a}\trefs/tags/v11\n${a}\trefs/tags/v12.0.0-rc.1\n`)).toEqual({ ref: 'v10.0.1', sha: c });
});
