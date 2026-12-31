// A file as text the user can change, and what the page says about a file that was changed.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import { highlightLines } from '../../lib/highlight.ts';
import type { Blocks } from '../../check/to-graph.ts';
import { onlyStart } from './store.ts';
import type { AppStore } from './store.ts';
import { builder } from '../core/builder.ts';
import type { OutFile } from '../core/types.ts';
import { checkEdit } from './edit-check.ts';
import { editKey } from './edits.ts';
import { useActions, useBuilder, useStore } from './useBuilder.ts';

const LINE_H = 24, SHOWN = 3, WAIT = 400;

// line: the line to start at, from 1. n: another number for each jump. pick: select the whole line.
export interface Jump { line: number; n: number; pick?: boolean }

type Fit = Blocks & { broken: boolean };
async function readBlocks(text: string, name: string): Promise<Fit> {
  const [{ loadYaml, readWorkflow }, turn] = await Promise.all([import('../../check/parse.ts'), import('../../check/to-graph.ts')]);
  const Y = await loadYaml(), wf = readWorkflow(Y, text);
  return { ...(wf.fatal.length ? { graph: null, lost: [], changes: [] } : turn.toBlocks(Y, wf, builder, name)), broken: wf.fatal.length > 0 };
}
// Shows the user's workflow as blocks. null: the text changed in the meantime.
async function showAsBlocks(store: AppStore, text: string, name: string): Promise<Fit | null> {
  try {
    const made = await readBlocks(text, name);
    if (store.getState().edits.main?.text !== text) return null;
    if (made.graph) store.actions.showFile(text, made.graph, made.lost.length);
    return made;
  } catch { store.actions.toast('The blocks could not be made. Reload the page and try again.'); return null; }
}
// May a pasted file replace the blocks at once? Only when they are not the user's own work.
function mayReplace(store: AppStore): boolean {
  const { graph, edits, result } = store.getState(), main = edits.main;
  return onlyStart(graph) || (main?.shown !== undefined && main.base === result.files.find((f) => f.main)?.text);
}

// onText: called at each change, before it is kept.
export function FileEditor({ file, jump, onDone, onText }: { file: OutFile; jump: Jump; onDone: () => void; onText: () => void }) {
  const actions = useActions(), store = useStore(), pasted = useRef(false), box = useRef<HTMLTextAreaElement>(null), under = useRef<HTMLPreElement>(null), nums = useRef<HTMLPreElement>(null);
  const html = useMemo(() => highlightLines(file.text, file.lang).join('\n') + '\n', [file.text, file.lang]);
  const lines = file.text.split('\n').length;
  // The colored text and the numbers are under and beside the real text, and move with it.
  const follow = (): void => {
    const el = box.current;
    if (!el || !under.current || !nums.current) return;
    under.current.style.transform = `translate(${-el.scrollLeft}px, ${-el.scrollTop}px)`;
    nums.current.style.transform = `translateY(${-el.scrollTop}px)`;
  };
  useEffect(() => {
    const el = box.current;
    if (!el || !jump.n) return;
    const all = el.value.split('\n'), from = all.slice(0, jump.line - 1).reduce((n, l) => n + l.length + 1, 0);
    el.focus({ preventScroll: true });
    el.setSelectionRange(from, jump.pick ? from + (all[jump.line - 1]?.length ?? 0) : from);
    el.scrollTop = (jump.line - 1) * LINE_H - (jump.pick ? el.clientHeight / 3 : 0);
    el.scrollLeft = 0;
    follow();
  }, [jump, file.path]);
  const change = (raw: string): void => {
    const text = raw.replace(/\r\n?/g, '\n'), show = pasted.current && file.main && text.trim() && mayReplace(store);
    pasted.current = false;
    onText();
    actions.editFile(editKey(file), text);
    if (show) void showAsBlocks(store, text, '');
  };
  // A paste counts as a file when it takes the place of the whole text.
  const paste = (el: HTMLTextAreaElement): void => { pasted.current = !(el.value.slice(0, el.selectionStart) + el.value.slice(el.selectionEnd)).trim(); };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onDone(); return; }
    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    // The new line starts below the one before it. insertText keeps the undo of the browser.
    const el = e.currentTarget, at = el.selectionStart, line = el.value.slice(el.value.lastIndexOf('\n', at - 1) + 1, at), indent = /^ */.exec(line)![0];
    if (indent && document.execCommand('insertText', false, '\n' + indent)) e.preventDefault();
  };
  return (
    <div className="y-edit" id="yaml-code" style={{ '--y-n': String(lines).length + 'ch' } as CSSProperties}>
      <div className="y-edit__nums" aria-hidden="true"><pre ref={nums}>{Array.from({ length: lines }, (_, i) => i + 1).join('\n')}</pre></div>
      <div className="y-edit__in y-code">
        <pre ref={under} aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />
        <textarea ref={box} value={file.text} wrap="off" spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" data-file-edit=""
          placeholder={file.text ? undefined : 'Paste a workflow file here.\nIts blocks show up on the canvas.\n\nOr join blocks to Start,\nand the file shows up here.'}
          aria-label={'Text of ' + (file.into ? 'the part for your ' + file.into : file.path)}
          onPaste={(e) => paste(e.currentTarget)} onChange={(e) => change(e.target.value)} onKeyDown={onKey} onScroll={follow} />
      </div>
    </div>
  );
}

// Checks each changed file a moment after the last key.
export function useEditChecks(files: OutFile[]): void {
  const actions = useActions(), edits = useBuilder((s) => s.edits), checks = useBuilder((s) => s.checks);
  useEffect(() => {
    const open = files.filter((f) => f.edited && checks[editKey(f)]?.text !== f.text);
    if (!open.length) return;
    let on = true;
    const t = setTimeout(() => {
      for (const f of open) {
        // When the checker cannot load, the file stays "not checked", and a copy asks first.
        checkEdit(f, edits[editKey(f)]!.base).then((found) => { if (on) actions.setCheck(editKey(f), f.text, found); }, () => {});
      }
    }, WAIT);
    return () => { on = false; clearTimeout(t); };
  }, [files, edits, checks, actions]);
}

// made: the text the blocks make now.
export function EditNote({ file, made, goTo }: { file: OutFile; made: string; goTo: (line: number) => void }) {
  const actions = useActions(), store = useStore(), key = editKey(file);
  const edit = useBuilder((s) => s.edits[key]), check = useBuilder((s) => s.checks[key]);
  const [fit, setFit] = useState<(Fit & { of: string }) | null>(null), [busy, setBusy] = useState(false);
  const problems = check?.text === file.text ? check.problems : [], broken = problems.some((p) => !p.code), open = fit?.of === file.text ? fit : null;
  const shown = edit?.shown, late = !!edit && edit.base !== made;
  // An own file name is only known when the file came from the blocks.
  const name = edit?.base ? file.path.split('/').pop()! : '';
  const run = async (work: () => Promise<Fit | null>, show: (f: Fit) => boolean): Promise<void> => {
    const of = file.text;
    setBusy(true);
    try { const f = await work(); if (f && show(f)) setFit({ ...f, of }); } catch { actions.toast('The list could not be made. Reload the page and try again.'); }
    setBusy(false);
  };
  const say = shown === undefined ? (file.main ? 'The blocks and Play do not show your changes.' : 'The blocks do not change it back.')
    : shown ? 'The blocks show it, but ' + shown + (shown > 1 ? ' parts of it do' : ' part of it does') + ' not fit.' : 'The blocks show it.';
  return (
    <div className="y-note y-mine" data-edit-note="">
      <p><b>{shown === undefined ? 'You changed this file.' : 'This is your own file.'}</b> {say}{late ? ' The blocks changed later: that is not in this text.' : ''}</p>
      {problems.length ? (
        <ul className="y-mine__bad" role="status">
          {problems.slice(0, SHOWN).map((p, i) => <li key={i}><button type="button" className="s-link" onClick={() => goTo(p.line)}>Line {p.line}</button> {p.text}</li>)}
          {problems.length > SHOWN ? <li>And {problems.length - SHOWN} more.</li> : null}
        </ul>
      ) : null}
      {open ? (
        <div className="y-mine__list" role="status" data-edit-fit="">
          <p>{!open.graph ? 'This file does not fit in blocks. Your text stays as it is.' : open.lost.length ? 'Not in the blocks:' : 'Everything is in the blocks.'}</p>
          <ul>{open.lost.slice(0, 200).map((l) => <li key={l.line + l.text}><button type="button" className="s-link" onClick={() => goTo(l.line)}>Line {l.line}</button> {l.text}</li>)}</ul>
          {open.graph && open.changes.length ? <><p>A little different in the file of the blocks:</p><ul>{open.changes.map((c) => <li key={c}>{c}</li>)}</ul></> : null}
        </div>
      ) : null}
      <div className="y-mine__row">
        {!file.main ? null : shown === undefined || late
          ? <button type="button" className="s-btn s-btn--small" data-edit-blocks="" disabled={busy || broken} title={broken ? 'Fix the file first' : undefined} onClick={() => void run(() => showAsBlocks(store, file.text, name), (f) => !f.graph && !f.broken)}>Make blocks from it</button>
          : <button type="button" className="s-btn s-btn--small" data-edit-what="" disabled={busy} aria-expanded={!!open} onClick={() => { if (open) setFit(null); else void run(() => readBlocks(file.text, name), () => true); }}>{open ? 'Hide the list' : shown ? 'What does not fit?' : 'What is different?'}</button>}
        <button type="button" className="s-btn s-btn--small" data-edit-drop="" onClick={() => { actions.dropEdit(key); actions.toast('Your own text is gone. Undo brings it back.'); }}>{shown === undefined ? 'Remove my changes' : 'Use the file of the blocks'}</button>
      </div>
    </div>
  );
}
