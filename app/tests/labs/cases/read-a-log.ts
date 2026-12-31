import { choices } from '../../../src/labs/grade.ts';
import { failedRuns } from '../../../src/labs/logs/failed-runs.ts';
import type { LabLog, LogPick } from '../../../src/labs/types.ts';
import { env } from '../env.ts';
import type { Cases } from '../env.ts';

const pool = failedRuns(env), five = pool.slice(0, 5);
const picks = (logs: LabLog[], line: (l: LabLog) => number, cause = (l: LabLog): string => l.rule): LogPick[] => logs.map((l) => ({ log: l.id, line: line(l), cause: cause(l) }));
const ALL = ['log1', 'log2', 'log3', 'log4', 'log5'];
// Logs whose right cause is not the first choice.
const notFirst = pool.filter((l) => choices(l)[0]!.id !== l.rule).slice(0, 5);
const memory = pool.find((l) => l.rule === 'gh-memory')!;
export const cases: Cases = {
  right: [
    { name: 'the last line of each error', answers: [picks(pool.slice(-5), (l) => l.to)] },
    { name: 'out of memory: the Killed line', answers: [picks([memory, ...pool.filter((l) => l !== memory).slice(0, 4)], (l) => l.from)] },
    { name: 'out of memory: the exit code line', answers: [picks([memory, ...pool.filter((l) => l !== memory).slice(0, 4)], (l) => l.to)] },
  ],
  wrong: [
    { name: 'always the last line', answers: [picks(five, (l) => l.text.split('\n').length)], fails: ALL },
    { name: 'always the first line with the word error', answers: [picks(five, (l) => l.text.split('\n').findIndex((x) => /error/i.test(x)) + 1)], fails: ALL },
    { name: 'always the first choice', answers: [picks(notFirst, (l) => l.from, (l) => choices(l)[0]!.id)], fails: ALL },
    { name: 'one log not done', answers: [picks(five, (l) => l.from).map((p, i) => (i === 2 ? { ...p, line: null } : p))], fails: ['log3'] },
  ],
};
