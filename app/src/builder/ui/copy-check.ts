// What to tell the user before a file leaves the page. No DOM in here.
import type { CompileResult, OutFile, Problem } from '../core/types.ts';
import { editKey } from './edits.ts';
import type { EditCheck } from './edits.ts';

// The problems that must be fixed before this file is used, the ones about a secret first. The files
// that go with the workflow are the same whatever the blocks are, so only the workflow has any. In a
// file the user changed by hand, only what was found in its own text counts.
export function copyProblems(result: CompileResult, file: OutFile | undefined, checks: Readonly<Record<string, EditCheck>> = {}): Problem[] {
  if (!file || (!file.main && !file.edited)) return [];
  const errors = file.edited ? editProblems(file, checks) : result.problems.filter((p) => p.level === 'error');
  return [...errors.filter((p) => p.code === 'secret'), ...errors.filter((p) => p.code !== 'secret')];
}

function editProblems(file: OutFile, checks: Readonly<Record<string, EditCheck>>): Problem[] {
  const check = checks[editKey(file)];
  if (check?.text !== file.text) return [{ level: 'error', node: null, text: 'We have not checked your changes yet. Wait a moment and try again.' }];
  return check.problems.map((p) => ({ level: 'error', node: null, text: 'Line ' + p.line + ': ' + p.text, ...(p.code ? { code: p.code } : {}) }));
}

export function copyTitle(problems: Problem[]): string {
  if (problems.some((p) => p.code === 'secret')) return 'This file may hold a secret';
  return problems.length === 1 ? '1 thing to fix first' : problems.length + ' things to fix first';
}
