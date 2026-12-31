// Looks at a file the user changed by hand. The checker and the YAML reader load on the first change.
import { secretIn } from '../core/secrets.ts';
import type { OutFile } from '../core/types.ts';
import type { EditProblem } from './edits.ts';

// base: the text the blocks made. What the checker says about that text too is not new.
export async function checkEdit(file: OutFile, base: string): Promise<EditProblem[]> {
  if (file.lang === 'yaml' && file.path.startsWith('.github/workflows/')) {
    const [{ loadYaml }, { checkWorkflow }] = await Promise.all([import('../../check/parse.ts'), import('../../check/rules.ts')]);
    const Y = await loadYaml(), old = new Set(checkWorkflow(Y, base).findings.map((f) => f.rule + ':' + f.title));
    return checkWorkflow(Y, file.text).findings
      .filter((f) => f.rule === 'broken' || f.rule === 'typed-secret' || (f.severity === 'high' && !old.has(f.rule + ':' + f.title)))
      .map((f) => ({ line: f.line, text: f.title + (f.rule === 'broken' && f.why ? ': ' + f.why : ''), ...(f.rule === 'typed-secret' ? { code: 'secret' as const } : {}) }));
  }
  const out: EditProblem[] = [];
  file.text.split('\n').forEach((l, i) => {
    const what = secretIn(l);
    if (what && !base.includes(l)) out.push({ line: i + 1, text: 'This looks like ' + what, code: 'secret' });
  });
  return out;
}
