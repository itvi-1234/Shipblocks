// Files the user changed by hand. The blocks do not follow such a change: they keep making their own
// text, and the changed text is shown and copied in its place. No DOM in here.
import type { CompileResult, OutFile, ProblemCode } from '../core/types.ts';

// text: the file of the user. base: what the blocks made when the user began, so it can be told
// that the blocks changed later. shown: the blocks were made from this text, and so many parts of it
// are not in them.
export interface Edit { text: string; base: string; shown?: number }
export type Edits = Readonly<Record<string, Edit>>;
export interface EditProblem { text: string; line: number; code?: ProblemCode }
// What was found in an edited file. It is only true for this text.
export interface EditCheck { text: string; problems: EditProblem[] }

export const MAX_EDIT = 300_000;
// The file to write in while the blocks make none.
export const OWN_FILE: OutFile = { path: '.github/workflows/workflow.yml', lang: 'yaml', text: '', main: true };

// The workflow keeps its edit when it gets another name.
export function editKey(f: OutFile): string { return f.main ? 'main' : f.path; }

export function withEdits(result: CompileResult, edits: Edits): CompileResult {
  // The user's workflow stays also when the blocks make no file.
  if (Object.hasOwn(edits, 'main') && !result.files.some((f) => f.main)) result = { ...result, files: [OWN_FILE, ...result.files] };
  if (!result.files.some((f) => Object.hasOwn(edits, editKey(f)))) return result;
  return { ...result, files: result.files.map((f) => (Object.hasOwn(edits, editKey(f)) ? { ...f, text: edits[editKey(f)]!.text, edited: true } : f)) };
}

// The edits in a save of the browser. Anything that is not one is left out.
export function readEdits(raw: unknown): Edits {
  const out: Record<string, Edit> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [key, e] of Object.entries(raw as Record<string, unknown>)) {
    if (!e || typeof e !== 'object') continue;
    const { text, base, shown } = e as Partial<Record<keyof Edit, unknown>>;
    if (key !== '__proto__' && typeof text === 'string' && typeof base === 'string' && text.length <= MAX_EDIT) out[key] = { text, base, ...(typeof shown === 'number' && shown >= 0 ? { shown } : {}) };
  }
  return out;
}

// When the blocks only learn the versions of their actions, the user changed nothing.
export function rebase(edits: Edits, was: CompileResult, now: CompileResult): Edits {
  const out: Record<string, Edit> = { ...edits };
  for (const f of was.files) {
    const key = editKey(f), e = Object.hasOwn(edits, key) ? edits[key]! : null, next = now.files.find((x) => editKey(x) === key);
    if (e && next && e.base === f.text) out[key] = { ...e, base: next.text };
  }
  return out;
}
