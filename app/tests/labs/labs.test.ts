// Every lab: right answers pass, wrong answers fail on the requirement they are written for.
import { describe, expect, test } from 'vitest';
import type { Graph } from '../../src/builder/core/types.ts';
import { playFrames } from '../../src/builder/play/plan.ts';
import { builderCase, fileCase } from '../../src/labs/checks.ts';
import { DEFS } from '../../src/labs/defs/index.ts';
import { choices, grade, passed, requirements, rightOf, startOf } from '../../src/labs/grade.ts';
import type { Answer } from '../../src/labs/grade.ts';
import { labById } from '../../src/labs/list.ts';
import type { Env, Lab, LearnStep, Screen } from '../../src/labs/types.ts';
import { env } from './env.ts';
import type { Cases } from './env.ts';

const zero = (): number => 0;
const fill = (lab: Lab, answers: Array<Answer | null>): Answer[] => lab.parts.map((p, i) => answers[i] ?? rightOf(p, startOf(p, zero)));

// LABS=events,jobs: only these, also before they are in DEFS.
const IDS = process.env.LABS?.split(',') ?? Object.keys(DEFS);

describe.each(IDS)('lab %s', async (id) => {
  const lab = ((await import(`../../src/labs/defs/${id}.ts`)) as { make(e: Env): Lab }).make(env), { cases } = (await import(`./cases/${id}.ts`)) as { cases: Cases };
  const run = (answers: Array<Answer | null>) => grade(env, lab, fill(lab, answers));
  const open = (answers: Array<Answer | null>) => run(answers).filter((r) => r.mark !== 'pass').map((r) => r.id + ': ' + r.why);

  test('is in the list and has unique requirements with hints', () => {
    expect(labById(id)).toBeDefined();
    expect(lab.id).toBe(id);
    const reqs = requirements(lab);
    expect(new Set(reqs.map((r) => r.id)).size).toBe(reqs.length);
  });
  test('the stored answer passes and the start does not', () => {
    expect(open(lab.parts.map(() => null))).toEqual([]);
    expect(passed(grade(env, lab, lab.parts.map((p) => startOf(p, zero))))).toBe(false);
  });
  test('right answers pass', () => { for (const r of cases.right ?? []) expect(open(r.answers), r.name).toEqual([]); });
  test('at least three wrong answers fail where they should', () => {
    expect(cases.wrong.length).toBeGreaterThanOrEqual(3);
    for (const w of cases.wrong) {
      const bad = run(w.answers).filter((r) => r.mark !== 'pass');
      for (const f of w.fails) {
        const hit = bad.find((r) => r.id.endsWith('.' + f));
        expect(hit, `${w.name}: ${f} must fail; failed: ${bad.map((r) => r.id)}`).toBeDefined();
        if (w.cannot) expect(hit!.mark, w.name).toBe('cannot');
        expect(hit!.why, w.name).not.toBe('');
      }
    }
  });
  test('a wrong answer reaches each hidden case', () => {
    const seen = new Set(cases.wrong.flatMap((w) => run(w.answers).filter((r) => r.hidden && r.mark !== 'pass').map((r) => r.id)));
    for (const r of requirements(lab)) if (r.hidden) expect([...seen], r.id).toContain(r.id);
  });
  test('the learn steps start open and can be ended', () => {
    let work: LearnStep['work'];
    lab.learn.forEach((s, i) => {
      work = s.work ?? work;
      expect(!!s.sees !== !!s.pick, `step ${i + 1} has one end`).toBe(true);
      if (!s.sees) return;
      const seen = (graph: Graph | null, text: string, play?: { event: 'push'; fail: boolean }, screen?: Screen): boolean => {
        if (work?.kind === 'file') return s.sees!({ file: fileCase(env, text) });
        const c = builderCase(env, graph!, null, false);
        const last = play && playFrames(c.graph, c.result, { b: env.b, event: play.event, failTests: play.fail }).at(-1);
        return s.sees!({ builder: { ...c, play: last ? { ...play!, done: true, status: last.status } : null, screen } });
      };
      const first = work?.kind === 'builder' ? work.start : null, text = work?.kind === 'file' ? work.text : '';
      if (s.work) expect(seen(first, text), `step ${i + 1} is open at the start`).toBe(false);
      const end = cases.learn?.[i];
      expect(end, `cases.learn[${i}]`).toBeDefined();
      expect(seen((end!.graph as Graph | undefined) ?? first, end!.text ?? text, end!.play as never, end!.screen), `step ${i + 1} ends`).toBe(true);
    });
  });
  test('logs have four choices', () => {
    for (const p of lab.parts) if (p.kind === 'log') for (const l of p.pool) {
      const c = choices(l);
      expect(new Set(c.map((x) => x.title)).size, l.id).toBe(4);
      expect(c.every((x) => x.title !== x.id), l.id).toBe(true);
    }
  });
});
