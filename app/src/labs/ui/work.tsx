// The workspaces of a lab without blocks: a file, logs, a list to tick and a list to put in order.
import { useEffect, useRef } from 'react';
import type { Finding, Report } from '../../check/rules.ts';
import { cleanLog } from '../../errors/clean.ts';
import { choices } from '../grade.ts';
import type { LabLog, LogPart, LogPick, OrderPart, PickPart } from '../types.ts';
import { Rich } from './Rich.tsx';

const LINE_H = 24;

// n: another number for each time the line must be shown.
export interface Mark { line: number; n: number }
interface FileProps { name: string; text: string; onChange?: (text: string) => void; report?: Report | null; findings?: Finding[]; title?: string; mark?: Mark | null }
export function FileWork({ name, text, onChange, report, findings, title, mark }: FileProps) {
  const box = useRef<HTMLTextAreaElement>(null), gutter = useRef<HTMLDivElement>(null);
  const goTo = (line: number): void => {
    const el = box.current;
    if (!el) return;
    const lines = el.value.split('\n'), from = lines.slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0);
    el.focus({ preventScroll: true });
    el.setSelectionRange(from, from + (lines[line - 1]?.length ?? 0));
    el.scrollTop = Math.max(0, (line - 1) * LINE_H - el.clientHeight / 3);
    el.scrollLeft = 0;
  };
  useEffect(() => { if (mark) goTo(mark.line); }, [mark]);
  const list = findings ?? [], lines = text.split('\n').length;
  return (
    <div className="lab-file">
      <div className="lab-file__name"><label htmlFor="lab-text">{name}</label>{onChange ? null : <span>One right answer. Read only.</span>}</div>
      <div className="ck__edit lab-file__edit">
        <div className="ck__nums" aria-hidden="true">
          <div ref={gutter}>
            {mark ? <i className="ck__mark" style={{ top: (mark.line - 1) * LINE_H }} /> : null}
            <pre>{Array.from({ length: lines }, (_, i) => i + 1).join('\n')}</pre>
          </div>
        </div>
        <textarea id="lab-text" ref={box} value={text} readOnly={!onChange} wrap="off" spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off"
          onChange={(e) => onChange?.(e.target.value.replace(/\r\n?/g, '\n'))}
          onScroll={(e) => { if (gutter.current) gutter.current.style.transform = 'translateY(' + -e.currentTarget.scrollTop + 'px)'; }} />
      </div>
      {report || list.length ? (
        <section className="lab-file__found" aria-label={title ?? 'What the checker says'}>
          <h3>{title ?? (list.length ? 'What the checker says' : 'The checker finds nothing here')}</h3>
          <ul role="list">
            {list.map((f) => (
              <li key={f.key}>
                <button type="button" className="ck-line" onClick={() => goTo(f.line)}>Line {f.line}</button>
                <div><b>{f.title}</b><p>{f.why}</p></div>
              </li>
            ))}
          </ul>
          {report?.unsure.map((u) => <p key={u} className="lab-small">{u}</p>)}
        </section>
      ) : null}
    </div>
  );
}

// A log as lines. With onPick each line is a button.
export function LogText({ text, line, onPick, label }: { text: string; line?: number | null; onPick?: (n: number) => void; label: string }) {
  const lines = cleanLog(text).lines, box = useRef<HTMLDivElement>(null);
  // One line is in the Tab order; the arrows go to the others.
  const at = line ?? 1;
  const row = (l: string, i: number) => <><span className="lab-log__n">{i + 1}</span><span>{l || ' '}</span></>;
  if (!onPick) return <div className="lab-log" tabIndex={0} role="region" aria-label={label}>{lines.map((l, i) => <div key={i} className={'lab-log__line' + (line === i + 1 ? ' is-on' : '')}>{row(l, i)}</div>)}</div>;
  return (
    <div className="lab-log" ref={box} role="radiogroup" aria-label={label} onKeyDown={(e) => {
      const by = { ArrowDown: 1, ArrowUp: -1 }[e.key], all = box.current?.querySelectorAll<HTMLElement>('[role="radio"]');
      if (!by || !all) return;
      e.preventDefault();
      const now = [...all].indexOf(document.activeElement as HTMLElement);
      all[Math.min(all.length - 1, Math.max(0, now + by))]?.focus();
    }}>
      {lines.map((l, i) => (
        <button key={i} type="button" role="radio" aria-checked={line === i + 1} tabIndex={at === i + 1 ? 0 : -1} className={'lab-log__line' + (line === i + 1 ? ' is-on' : '')} onClick={() => onPick(i + 1)}>{row(l, i)}</button>
      ))}
    </div>
  );
}

function OneLog({ log, n, pick, onChange }: { log: LabLog; n: number; pick: LogPick; onChange?: (p: LogPick) => void }) {
  return (
    <section className="lab-onelog" aria-label={'Log ' + n}>
      <h3>Log {n}</h3>
      <p className="lab-small">{pick.line ? `Picked: line ${pick.line}.` : 'Click a line of the error that stopped the run.'}</p>
      <LogText text={log.text} line={pick.line} label={`Lines of log ${n}`} onPick={onChange && ((line) => onChange({ ...pick, line }))} />
      <fieldset className="lab-choices">
        <legend>What is the cause?</legend>
        {choices(log).map((c) => (
          <label key={c.id}><input type="radio" name={'cause-' + n + (onChange ? '' : '-answer')} checked={pick.cause === c.id} disabled={!onChange} onChange={() => onChange?.({ ...pick, cause: c.id })} /><span><Rich text={c.title} /></span></label>
        ))}
      </fieldset>
    </section>
  );
}
export function LogWork({ part, picks, onChange }: { part: LogPart; picks: LogPick[]; onChange?: (p: LogPick[]) => void }) {
  return (
    <div className="lab-scroll">
      {picks.map((p, i) => {
        const log = part.pool.find((l) => l.id === p.log);
        return log ? <OneLog key={log.id} log={log} n={i + 1} pick={p} onChange={onChange && ((x) => onChange(picks.map((o, k) => (k === i ? x : o))))} /> : null;
      })}
    </div>
  );
}

export function PickWork({ part, picked, onChange }: { part: PickPart; picked: string[]; onChange?: (ids: string[]) => void }) {
  return (
    <div className="lab-scroll">
      <ul className="lab-picks" role="list">
        {part.items.map((x) => (
          <li key={x.id}>
            <label>
              <input type="checkbox" checked={picked.includes(x.id)} disabled={!onChange} onChange={(e) => onChange?.(part.items.map((o) => o.id).filter((id) => (id === x.id ? e.target.checked : picked.includes(id))))} />
              <span><Rich text={x.text} /></span>
            </label>
            {x.code ? <pre tabIndex={0} aria-label={'File: ' + x.text}><code>{x.code}</code></pre> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function OrderWork({ part, ids, onChange }: { part: OrderPart; ids: string[]; onChange?: (ids: string[]) => void }) {
  const list = useRef<HTMLOListElement>(null);
  const move = (i: number, by: 1 | -1): void => {
    const next = ids.slice(), to = i + by;
    [next[i], next[to]] = [next[to]!, next[i]!];
    onChange?.(next);
    // The focus goes with the step.
    requestAnimationFrame(() => {
      const row = list.current?.children[to];
      (row?.querySelector<HTMLElement>(`[data-by="${by}"]:not(:disabled)`) ?? row?.querySelector<HTMLElement>('button:not(:disabled)'))?.focus();
    });
  };
  return (
    <div className="lab-scroll">
      <ol className="lab-order" ref={list}>
        {ids.map((id, i) => {
          const text = part.items.find((x) => x.id === id)?.text ?? id;
          return (
            <li key={id}>
              <span className="lab-order__n">{i + 1}</span><span className="lab-order__text"><Rich text={text} /></span>
              {onChange ? (
                <span className="lab-order__do">
                  <button type="button" className="bbtn" data-by="-1" disabled={i === 0} aria-label={'Up: ' + text} onClick={() => move(i, -1)}>Up</button>
                  <button type="button" className="bbtn" data-by="1" disabled={i === ids.length - 1} aria-label={'Down: ' + text} onClick={() => move(i, 1)}>Down</button>
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
