// The logs of the labs: the explainer knows each one, and no lazy way finds the answers.
import { describe, expect, test } from 'vitest';
import { explain } from '../../src/errors/explain.ts';
import { RULES } from '../../src/errors/rules.ts';
import { choices, gradeLog } from '../../src/labs/grade.ts';
import { make as readALog } from '../../src/labs/defs/read-a-log.ts';
import { make as releaseTwice } from '../../src/labs/defs/release-twice.ts';
import type { LabLog, LogPart } from '../../src/labs/types.ts';
import { env } from './env.ts';

const logPart = (lab: { parts: unknown[] }): LogPart => (lab.parts as LogPart[]).find((p) => p.kind === 'log')!;
const area = (id: string): string | undefined => RULES.find((r) => r.id === id)?.area;
const firstError = (l: LabLog): number => l.text.split('\n').findIndex((x) => /error/i.test(x)) + 1;
const lastLine = (l: LabLog): number => l.text.split('\n').length;

describe.each([['read-a-log', logPart(readALog(env)), 12], ['release-twice', logPart(releaseTwice(env)), 9]] as const)('logs of %s', (_, part, size) => {
  const { pool } = part;
  test('the pool is big enough and has every group', () => {
    expect(pool.length).toBeGreaterThanOrEqual(size);
    expect(new Set(pool.map((l) => l.id)).size).toBe(pool.length);
    for (const [g, n] of Object.entries(part.atLeast ?? {})) expect(pool.filter((l) => l.group === g).length, g).toBeGreaterThanOrEqual(n);
  });
  test.each(pool.map((l) => [l.id, l] as const))('%s', (_id, l) => {
    const lines = l.text.split('\n'), first = explain(l.text).causes[0];
    expect(lines.length).toBeGreaterThanOrEqual(40);
    expect(lines.every((x) => /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{7}Z /.test(x))).toBe(true);
    expect(lines.map((x) => x.slice(0, 28))).toEqual(lines.map((x) => x.slice(0, 28)).sort());
    expect(first?.rule.id).toBe(l.rule);
    expect(first!.line).toBeGreaterThanOrEqual(l.from);
    expect(first!.line).toBeLessThanOrEqual(l.to);
    // The word is there before the real error, and lines follow the error.
    expect(lines.slice(0, l.from - 1).some((x) => /(\b|_)errors?(\b|_)/i.test(x))).toBe(true);
    expect(lines.length).toBeGreaterThan(l.to);
    // The wrong choices are of the same area.
    expect(l.wrong.map(area)).toEqual([area(l.rule), area(l.rule), area(l.rule)]);
  });
  test('a lazy way gets at most 3 logs right', () => {
    const right = (pick: (l: LabLog) => { line: number; cause: string }): number => pool.filter((l) => gradeLog(l, { log: l.id, ...pick(l) }).mark === 'pass').length;
    expect(right((l) => ({ line: lastLine(l), cause: l.rule })), 'the last line').toBeLessThanOrEqual(3);
    expect(right((l) => ({ line: firstError(l), cause: l.rule })), 'the first line with the word error').toBeLessThanOrEqual(3);
    for (const i of [0, 1, 2, 3]) expect(right((l) => ({ line: l.from, cause: choices(l)[i]!.id })), `choice ${i + 1}`).toBeLessThanOrEqual(3);
    for (const r of RULES) expect(right((l) => ({ line: l.from, cause: r.id })), r.id).toBeLessThanOrEqual(3);
  });
});
