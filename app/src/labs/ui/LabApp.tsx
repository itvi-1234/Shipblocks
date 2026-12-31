// One lab: the steps or the task on the left, the workspace on the right. On a narrow screen these
// are two tabs.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { builder } from '../../builder/core/builder.ts';
import type { Graph } from '../../builder/core/types.ts';
import { InnerBuilder } from '../../builder/ui/BuilderApp.tsx';
import { createStore, STORE_KEY } from '../../builder/ui/store.ts';
import type { AppStore } from '../../builder/ui/store.ts';
import { loadYaml } from '../../check/parse.ts';
import { ThemeToggle } from '../../components/ThemeToggle.tsx';
import { url } from '../../lib/url.ts';
import { builderCase, fileCase } from '../checks.ts';
import { DEFS } from '../defs/index.ts';
import { pinsFor } from '../env.ts';
import { grade, passed, redraw, requirements, rightOf, startOf, whereOf } from '../grade.ts';
import type { Answer, Result } from '../grade.ts';
import { labFile, OPEN_LABS } from '../list.ts';
import type { LabInfo } from '../list.ts';
import { afterCheck, ANSWER_AFTER, areaOf, clearLab, EMPTY, hintsReady, labStorage, formOf, openHint, openProgress, redoStep, saveProgress } from '../progress.ts';
import type { Progress } from '../progress.ts';
import type { Env, Lab, LearnStep, LivePlay, LogPick, Mark as MarkName } from '../types.ts';
import { Rich } from './Rich.tsx';
import { useShow } from './show.ts';
import { FileWork, LogText, LogWork, OrderWork, PickWork } from './work.tsx';
import type { Mark } from './work.tsx';
import '../../styles/check.css';
import '../../styles/labs.css';

// The side is beside the work only on a wide window (labs.css).
const SIDE_W = 360, WIDE = '(min-width: 1200px)';
function watchWide(fn: () => void): () => void { const m = window.matchMedia(WIDE); m.addEventListener('change', fn); return () => m.removeEventListener('change', fn); }
const NOTE = 'Checked by a preview in your browser. Nothing ran on GitHub.';
const WORDS: Record<MarkName, string> = { pass: 'Pass', no: 'Not yet', cannot: 'Cannot tell' };

function browserStorage(): Storage | null { try { return window.localStorage; } catch { return null; } }
// The pressed button goes away: put the keyboard on what came in its place.
function focusSoon(sel: string): void { requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector<HTMLElement>('.lab__side ' + sel)?.focus({ preventScroll: sel === '[data-top]' }))); }
const random = (): number => Math.random();

async function load(id: string): Promise<{ env: Env; lab: Lab }> {
  const [def, Y, table] = await Promise.all([DEFS[id]!(), loadYaml(), import('virtual:lab-versions')]);
  const env: Env = { b: builder, Y, versions: table.default };
  return { env, lab: def.make(env) };
}
// Two answers with the same text are the same: places of blocks and versions do not count.
function keyOf(answers: Answer[]): string {
  return JSON.stringify(answers.map((a) => (typeof a === 'object' && 'nodes' in a ? { n: a.nodes.map((n) => [n.id, n.type, { ...(n.props as object), pins: undefined }]), e: a.edges } : a)));
}

export function LabApp({ info }: { info: LabInfo }) {
  const [got, setGot] = useState<{ env: Env; lab: Lab } | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => {
    let on = true;
    load(info.id).then((x) => { if (on) setGot(x); }, (e: unknown) => { console.error(e); if (on) setFailed(true); });
    return () => { on = false; };
  }, [info.id]);
  return (
    <div className="lab">
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="btop lab__top">
        <a className="btop__brand" href={url('')} aria-label="shipblocks home">
          <img className="light:hidden" src={url('assets/logo-dark.svg')} alt="" width="24" height="24" />
          <img className="hidden light:block" src={url('assets/logo-light.svg')} alt="" width="24" height="24" />
        </a>
        <a className="btop__link" href={url('labs.html')}>Labs</a>
        <h1 className="lab__name">{info.title}</h1>
        <div className="btop__end"><ThemeToggle /></div>
      </header>
      {got ? <Open info={info} {...got} /> : <main id="main" className="lab__load">{failed ? <p role="alert">The lab did not load. Check your connection and reload the page.</p> : <p>Loading the lab…</p>}</main>}
    </div>
  );
}

const nothing = (): (() => void) => () => {};
function useStoreState(store: AppStore | null) { return useSyncExternalStore(store ? store.subscribe : nothing, () => (store ? store.getState() : null)); }

function Open({ info, env, lab }: { info: LabInfo; env: Env; lab: Lab }) {
  const storage = useMemo(browserStorage, []);
  const fresh = useCallback((p: Progress): Progress => {
    // The parts without blocks keep their answer here.
    const answers = { ...p.answers }, seen = { ...p.seen };
    lab.parts.forEach((part, i) => {
      if (part.kind === 'builder') return;
      const logs = part.kind === 'log' && Array.isArray(answers[i]) && (answers[i] as LogPick[]).every((x) => part.pool.some((l) => l.id === x.log));
      if (answers[i] === undefined || (part.kind === 'log' && !logs)) answers[i] = startOf(part, random);
      if (part.kind === 'log') seen[i] = [...new Set([...(seen[i] ?? []), ...(answers[i] as LogPick[]).map((x) => x.log)])];
    });
    return { ...p, lab: formOf(lab), at: Math.min(p.at, lab.learn.length), answers, seen };
  }, [lab]);
  const [p, setP] = useState(() => fresh(openProgress(storage, lab)));
  const [saved, setSaved] = useState(true);
  useEffect(() => setSaved(saveProgress(storage, info.id, p)), [p, storage, info.id]);

  // ---------- the blocks ----------
  const stores = useRef(new Map<string, AppStore>());
  // Another number after Start again: everything on the right is made new.
  const [round, setRound] = useState(0);
  // The first canvas of a lab is so small that its job does no work yet. That is no problem here.
  const calm = useMemo(() => ({ ...env.b, compile: (g: Graph) => { const r = env.b.compile(g); return { ...r, problems: r.problems.filter((x) => x.code !== 'idle-job') }; } }), [env]);
  const storeOf = (area: string, first: Graph, keep = true): AppStore => {
    const had = stores.current.get(area);
    if (had) return had;
    const made = createStore(calm, labStorage(keep ? storage : null, info.id + '-' + area, STORE_KEY, JSON.stringify({ layout: 2, nodes: first.nodes, edges: first.edges })));
    // The versions of new blocks come from the table of the site.
    const fill = (): void => {
      const pins = made.getState().graph.nodes.flatMap((n) => { const v = pinsFor(env, n); return v ? [[n.id, v] as const] : []; });
      if (pins.length) made.actions.setPins(Object.fromEntries(pins));
    };
    fill();
    made.subscribe(fill);
    stores.current.set(area, made);
    return made;
  };

  const inTest = p.at >= lab.learn.length, beside = useSyncExternalStore(watchWide, () => window.matchMedia(WIDE).matches) ? SIDE_W : 0;
  const [tab, setTab] = useState<'side' | 'work'>('side');
  const [partAt, setPart] = useState(0), part = lab.parts[partAt]!;
  const [showing, setShowing] = useState(false);
  const [mark, setMark] = useState<Mark | null>(null);
  const [note, setNote] = useState('');

  // ---------- learn ----------
  const step: LearnStep | undefined = lab.learn[p.at];
  const workAt = lab.learn.findLastIndex((s, i) => i <= p.at && !!s.work), work = inTest ? undefined : lab.learn[workAt]?.work;
  const learnStore = work?.kind === 'builder' ? storeOf('learn' + workAt, work.start) : null, live = useStoreState(learnStore);
  const learnText = work?.kind === 'file' ? p.texts[workAt] ?? work.text : '';
  const learnFile = useMemo(() => (work?.kind === 'file' ? fileCase(env, learnText) : null), [env, work, learnText]);
  const isDone = p.done.includes(p.at);
  // What a step begins with is kept once, before the learner does it.
  useEffect(() => {
    if (!step || isDone || !work || work.kind === 'log') return;
    const now = work.kind === 'file' ? learnText : learnStore!.getState().graph;
    setP((q) => (q.at !== p.at || q.starts[q.at] !== undefined ? q : { ...q, starts: { ...q.starts, [q.at]: now } }));
    // Only when a step opens: a later change is the work of the learner.
  }, [p.at, round]);
  useEffect(() => {
    if (!step?.sees || isDone) return;
    const play = live?.play, now: LivePlay | null = play?.event ? { event: play.event, fail: !!play.fail, done: play.done, status: play.status } : null;
    const ok = step.sees({ builder: live ? { ...builderCase(env, live.graph, now, false), screen: { block: live.sel && 'node' in live.sel ? live.sel.node : null, undone: live.canRedo, card: live.card } } : undefined, file: learnFile ?? undefined });
    if (ok) setP((q) => (q.done.includes(q.at) ? q : { ...q, done: [...q.done, q.at] }));
  }, [step, isDone, live?.graph, live?.play, live?.sel, live?.card, live?.canRedo, learnFile, env]);
  const go = (at: number): void => { setP((q) => ({ ...q, at })); setMark(null); side.current?.scrollTo({ top: 0 }); focusSoon('[data-top]'); };
  const side = useRef<HTMLElement>(null), workBox = useRef<HTMLDivElement>(null);
  // A step can begin with its work already done, when the learner was faster than the text. Then
  // the first step before it that still has something to do starts again.
  const redo = (): void => {
    const { from } = areaOf(lab, p.at);
    let at = p.at;
    if (work && work.kind !== 'log') for (; at > from; at--) {
      const s = p.starts[at];
      if (s !== undefined && !lab.learn[at]!.sees?.(typeof s === 'string' ? { file: fileCase(env, s) } : { builder: { ...builderCase(env, s, null, false), screen: { block: null, undone: false, card: false } } })) break;
    }
    if (work?.kind === 'builder') {
      const s = p.starts[at], g = s && typeof s !== 'string' ? s : work.start;
      stores.current.delete('learn' + from);
      try { labStorage(storage, info.id + '-learn' + from, STORE_KEY, '').setItem(STORE_KEY, JSON.stringify({ layout: 2, nodes: g.nodes, edges: g.edges })); } catch { /* only for this visit */ }
      storeOf('learn' + from, g);
    }
    setP((q) => redoStep(q, lab, at));
    setRound((n) => n + 1);
    side.current?.scrollTo({ top: 0 }); focusSoon('[data-top]');
  };
  const opens = useShow(workBox, isDone ? undefined : step?.show, `${p.at}-${round}`, () => learnStore?.getState().graph ?? null);

  // ---------- test ----------
  const testStore = (i: number): AppStore | null => { const x = lab.parts[i]!; return x.kind === 'builder' ? storeOf('test' + i, x.start) : null; };
  const testStores = inTest ? testStore(partAt) : null, test = useStoreState(testStores);
  const touched = !!test?.canUndo;
  useEffect(() => { if (touched) setP((q) => (q.touched ? q : { ...q, touched: true })); }, [touched]);
  const answers = (): Answer[] => lab.parts.map((_, i) => testStore(i)?.getState().graph ?? p.answers[i]!);
  const setAnswer = (a: Answer): void => { setMark(null); setNote(''); setP((q) => ({ ...q, touched: true, answers: { ...q.answers, [partAt]: a } })); };
  const stale = inTest && !!p.results && keyOf(answers()) !== p.checked;
  const reqs = useMemo(() => requirements(lab), [lab]);

  const check = (): void => {
    const now = answers();
    const results = grade(env, lab, now), good = passed(results);
    let next = afterCheck(p, keyOf(now), results), swapped = false;
    lab.parts.forEach((x, i) => {
      if (x.kind !== 'log') return;
      const own = results.filter((r) => r.id.startsWith(i + '.'));
      if (own.every((r) => r.mark === 'pass')) return;
      const logs = redraw(x, now[i] as LogPick[], own, next.seen[i] ?? [], random);
      if (logs.every((l, k) => l === (now[i] as LogPick[])[k])) return;
      swapped = true;
      next = { ...next, answers: { ...next.answers, [i]: logs }, seen: { ...next.seen, [i]: [...new Set([...(next.seen[i] ?? []), ...logs.map((l) => l.log)])] } };
    });
    // The new logs are no change by the learner.
    if (swapped) next = { ...next, checked: keyOf(now.map((a, i) => next.answers[i] ?? a)) };
    setP({ ...next, touched: true });
    setShowing(false);
    setNote(good ? '' : swapped ? 'Each wrong log was replaced by a new one.' : '');
  };
  const hint = (id: string, n: number): void => {
    setP((q) => openHint(q, id, n));
    focusSoon(`[data-hint="${id}.${n}"]`);
    if (n !== 1) return;
    const i = Number(id.split('.')[0]), at = whereOf(env, lab.parts[i]!, id, answers()[i]!);
    if (!at?.node && !at?.line) return;
    setPart(i); setShowing(false); setTab('work');
    if (at.node) testStore(i)?.actions.goTo(at.node);
    if (at.line) setMark((m) => ({ line: at.line!, n: (m?.n ?? 0) + 1 }));
  };
  const again = (): void => {
    stores.current.clear();
    clearLab(storage, info.id);
    setP({ ...fresh(EMPTY), at: inTest ? lab.learn.length : 0 });
    setPart(0); setShowing(false); setMark(null); setNote(''); setRound((n) => n + 1);
    focusSoon('[data-top]');
  };
  // The answer is made new each time, so what is tried there does not stay.
  const show = (on: boolean): void => {
    for (const k of [...stores.current.keys()]) if (k.startsWith('answer')) stores.current.delete(k);
    if (on) { setP((q) => ({ ...q, shown: true })); setTab('work'); }
    setMark(null); setShowing(on);
    if (!on) focusSoon('[data-answer]');
  };

  // ---------- the workspace ----------
  let area: ReactNode = null;
  if (!inTest) {
    area = learnStore ? <InnerBuilder key={'learn' + workAt + round} store={learnStore} beside={beside} file={!!step?.file} only={lab.blocks} />
      : work?.kind === 'file' ? <FileWork key={workAt} name={work.name} text={learnText} onChange={(t) => setP((q) => ({ ...q, texts: { ...q.texts, [workAt]: t } }))} report={work.report ? learnFile!.report : null} findings={work.report ? learnFile!.report.findings : []} />
        : work?.kind === 'log' ? <LogText key={workAt} text={work.text} label="The log" /> : <p className="lab__none">There is nothing to do here in this step. Read the step and pick an answer.</p>;
  } else {
    const right = showing ? rightOf(part, answers()[partAt]!) : null, now = right ?? p.answers[partAt];
    if (part.kind === 'builder') area = right ? <InnerBuilder key={'answer' + partAt + round} store={storeOf('answer' + partAt, right as Graph, false)} beside={beside} file={false} only={lab.blocks} /> : <InnerBuilder key={'test' + partAt + round} store={testStores!} beside={beside} file={false} only={lab.blocks} />;
    else if (part.kind === 'file') {
      const more = !right && part.notes && p.results && !stale ? fileCase(env, now as string).report.findings.filter((f) => f.rule !== 'broken' && !part.notes!.includes(f.rule)) : [];
      area = <FileWork key={partAt + (right ? 'answer' : '')} name={part.name} text={now as string} onChange={right ? undefined : setAnswer} findings={more} title="Notes. They do not fail the lab." mark={right ? null : mark} />;
    } else if (part.kind === 'log') area = <LogWork part={part} picks={now as LogPick[]} onChange={right ? undefined : setAnswer} />;
    else if (part.kind === 'pick') area = <PickWork part={part} picked={now as string[]} onChange={right ? undefined : setAnswer} />;
    else area = <OrderWork part={part} ids={now as string[]} onChange={right ? undefined : setAnswer} />;
  }

  return (
    <>
      <div className="lab__tabs btabs" role="group" aria-label="Parts of the page">
        <button type="button" className="btabs__tab" aria-pressed={tab === 'side'} onClick={() => setTab('side')}>{inTest ? 'Task' : 'Steps'}</button>
        <button type="button" className="btabs__tab" aria-pressed={tab === 'work'} onClick={() => setTab('work')}>Work area</button>
      </div>
      <main id="main" className="lab__row" data-lab={tab} tabIndex={-1}>
        <section className="lab__side" ref={side} aria-label={inTest ? 'The task' : 'The steps'}>
          {lab.learn.length ? (
            <div className="lab__switch" role="group" aria-label="Learn or test">
              <button type="button" aria-pressed={!inTest} onClick={() => { if (inTest) { const open = lab.learn.findIndex((_, i) => !p.done.includes(i)); go(open < 0 ? 0 : open); } }}>Learn</button>
              <button type="button" aria-pressed={inTest} onClick={() => go(lab.learn.length)}>Test</button>
            </div>
          ) : null}
          {step ? <Learn key={p.at + '-' + round} opens={opens} later={!!work && p.done.some((i) => i > p.at && i < areaOf(lab, p.at).to)} onRedo={redo} lab={lab} step={step} at={p.at} done={isDone} onDone={() => setP((q) => (q.done.includes(q.at) ? q : { ...q, done: [...q.done, q.at] }))} go={go} />
            : (
              <Test key={round} lab={lab} p={p} reqs={reqs} stale={stale} note={note} showing={showing} next={OPEN_LABS[OPEN_LABS.findIndex((l) => l.id === info.id) + 1]}
                onCheck={check} onHint={hint} onAgain={again} onShow={show} />
            )}
          {saved ? null : <p className="lab-small">This browser does not let the page keep your work.</p>}
          {inTest && step === undefined && lab.learn.length ? null : <p className="lab__sources">Sources: {info.sources.map((s, i) => <span key={s.href}>{i ? ', ' : ''}<a href={s.href} target="_blank" rel="noopener">{s.label}</a></span>)}</p>}
        </section>
        <div className="lab__work" ref={workBox}>
          {inTest && (lab.parts.length > 1 || showing) ? (
            <div className="lab__parts" role="group" aria-label="Parts of the test">
              {lab.parts.length > 1 ? lab.parts.map((_, i) => <button key={i} type="button" aria-pressed={i === partAt} onClick={() => { setPart(i); setMark(null); }}>Part {i + 1}</button>) : null}
              {showing ? <button type="button" onClick={() => show(false)}>Back to my work</button> : null}
              {showing ? <span>This is one right answer. Changes here are not kept. Your own work is still there.</span> : null}
            </div>
          ) : null}
          <div className="lab__area">{area}</div>
        </div>
      </main>
    </>
  );
}

// The special words of the lab. Closed after the first step, so they are near but not in the way.
function Words({ lab, open }: { lab: Lab; open: boolean }) {
  return (
    <details className="lab__words" open={open}>
      <summary>New words</summary>
      <dl>{lab.words.map((w) => <div key={w.word}><dt><Rich text={w.word} /></dt><dd><Rich text={w.means} /></dd></div>)}</dl>
    </details>
  );
}

function Learn({ lab, step, at, done, opens, later, onDone, onRedo, go }: { opens: string; later: boolean; onRedo: () => void; lab: Lab; step: LearnStep; at: number; done: boolean; onDone: () => void; go: (at: number) => void }) {
  const [picked, setPicked] = useState<number | null>(null), last = at === lab.learn.length - 1, q = step.pick;
  const shown = picked ?? (done && q ? q.right : null);
  return (
    <>
      {at === 0 ? <div className="lab__know"><h2>Why this matters</h2><p><Rich text={lab.why} /></p></div> : null}
      <p className="lab__count" data-top="" tabIndex={-1}>Step {at + 1} of {lab.learn.length}</p>
      {step.text.split('\n').map((t) => <p key={t}><Rich text={t} /></p>)}
      {q ? (
        <fieldset className="lab-choices">
          <legend><Rich text={q.ask} /></legend>
          {q.options.map((o, i) => (
            <label key={o}><input type="radio" name="lab-pick" checked={shown === i} onChange={() => { setPicked(i); if (i === q.right) onDone(); }} /><span><Rich text={o} /></span></label>
          ))}
        </fieldset>
      ) : null}
      <div role="status">
        {q ? (shown === null ? null : shown === q.right ? <p className="lab__say is-ok"><Rich text={q.why} /></p> : <p className="lab__say is-no">Not this one. Read the step again and try another answer.</p>)
          : done ? <p className="lab__say is-ok">Well done. This step is finished.</p> : <p className="lab__say"><b>To finish this step:</b> <Rich text={step.look ?? ''} /></p>}
        {opens ? <p className="lab__say is-first"><b>First:</b> <Rich text={opens} /></p> : null}
      </div>
      {last && lab.goodToKnow ? <div className="lab__know"><h2>Good to know</h2><ul>{lab.goodToKnow.map((t) => <li key={t}><Rich text={t} /></li>)}</ul></div> : null}
      <div className="lab__do">
        {at ? <button type="button" className="bbtn" onClick={() => go(at - 1)}>Back</button> : null}
        <button type="button" className={'bbtn' + (done ? ' bbtn--primary' : '')} onClick={() => go(at + 1)}>{last ? 'Go to the test' : done ? 'Next step' : 'Skip this step'}</button>
      </div>
      {q && !done ? null : <button type="button" className="lab__link" onClick={onRedo}>Do this step again{later ? ' (and the steps after it)' : ''}</button>}
      <Words lab={lab} open={at === 0} />
    </>
  );
}

interface TestProps {
  lab: Lab; p: Progress; reqs: ReturnType<typeof requirements>; stale: boolean; note: string; showing: boolean; next: LabInfo | undefined;
  onCheck: () => void; onHint: (id: string, n: number) => void; onAgain: () => void; onShow: (on: boolean) => void;
}
function Test({ lab, p, reqs, stale, note, showing, next, onCheck, onHint, onAgain, onShow }: TestProps) {
  const [sure, setSure] = useState(false), many = lab.parts.length > 1;
  const byId = new Map<string, Result>((p.results ?? []).map((r) => [r.id, r])), all = !!p.results && passed(p.results);
  const open = (p.results ?? []).filter((r) => !r.hidden), good = open.filter((r) => r.mark === 'pass').length;
  // Hidden cases: the page never says what they are. For the first one that fails it gives a hint.
  const cases = reqs.filter((r) => r.hidden), ran = (p.results ?? []).filter((r) => r.hidden), held = ran.filter((r) => r.mark === 'pass').length;
  const missed = cases.find((r) => p.found.includes(r.id) && ran.some((x) => x.id === r.id && x.mark !== 'pass')), missedRes = missed && byId.get(missed.id);
  const caseText = ran.length ? `${held} of ${ran.length} passed.` : '';
  const item = (r: (typeof reqs)[number]): ReactNode => {
    const res = byId.get(r.id), ready = lab.noHelp || res?.mark === 'pass' ? 0 : hintsReady(p, r), opened = p.opened[r.id] ?? [];
    return (
      <li key={r.id} className={res ? 'is-' + res.mark : undefined}>
        <p><Rich text={r.text} /></p>
        {res ? <p className="lab__why"><b>{WORDS[res.mark]}{res.why ? '. ' : ''}</b>{res.why ? <Rich text={res.why} /> : null}</p> : null}
        {hintsOf(r, ready, opened)}
      </li>
    );
  };
  const hintsOf = (r: (typeof reqs)[number], ready: number, opened: readonly number[]): ReactNode => r.hints.slice(0, ready).map((h, n) => (opened.includes(n) ? <p key={n} className="lab__hint" data-hint={`${r.id}.${n}`} tabIndex={-1}><b>Hint {n + 1}. </b><Rich text={h} /></p>
          : <button key={n} type="button" className="lab__link" onClick={() => onHint(r.id, n)}>Open hint {n + 1}{n === 2 ? ' (counts as help)' : ''}</button>));
  return (
    <>
      {lab.parts.map((part, i) => (
        <section key={i} className="lab__task">
          <h2 data-top={i ? undefined : ''} tabIndex={-1}>{many ? 'Your task, part ' + (i + 1) : 'Your task'}</h2>
          {part.story.split('\n').map((t) => <p key={t}><Rich text={t} /></p>)}
          <h3>Your answer must do this</h3>
          <ol className="lab__reqs">
            {reqs.filter((r) => r.part === i && !r.hidden).map(item)}
          </ol>
        </section>
      ))}
      {cases.length ? (
        <section className="lab__task lab__cases">
          <h3>Hidden cases</h3>
          <p>{ran.length ? caseText + (all ? '' : ' Your answer misses something that the task asks for.') : `There ${cases.length === 1 ? 'is 1 more case' : `are ${cases.length} more cases`} that you cannot see. They run when everything on the list is right. They only check what the task asks for.`}</p>
          {missed && missedRes?.mark === 'cannot' ? <p className="lab__why"><Rich text={missedRes.why} /></p> : null}
          {missed && !lab.noHelp ? hintsOf(missed, Math.max(1, hintsReady(p, missed)), [0, ...(p.opened[missed.id] ?? [])]) : null}
        </section>
      ) : null}
      <Words lab={lab} open={false} />
      <div className="lab__result" role="status">
        {note ? <p className="lab__say is-no">{note}</p> : null}
        {p.results ? <p className={'lab__say ' + (all ? 'is-ok' : 'is-no')}>{all ? (p.passed === 'help' ? 'Passed with help.' : 'Passed.') : caseText ? `Everything on the list is right. Hidden cases: ${caseText}` : `${good} of ${open.length} are right.`}{stale && !note ? ' You changed your answer after this check.' : ''}</p> : null}
      </div>
      <div className="lab__do">
        <button type="button" className="bbtn bbtn--primary" onClick={onCheck}>Check my answer</button>
        {!lab.noHelp && (p.fails >= ANSWER_AFTER || p.shown) ? <button type="button" className="bbtn" data-answer="" onClick={() => onShow(!showing)}>{showing ? 'Back to my work' : p.shown ? 'Show the answer' : 'Show the answer (counts as help)'}</button> : null}
        {all && next ? <a className="bbtn" href={url(labFile(next.id))}>Next lab</a> : null}
      </div>
      <p className="lab-small">{NOTE}</p>
      <div className="lab__again">
        {sure ? <><p>This removes your work in this lab.</p><button type="button" className="bbtn" autoFocus onClick={() => { setSure(false); onAgain(); }}>Remove it</button> <button type="button" className="bbtn bbtn--quiet" onClick={() => setSure(false)}>Cancel</button></>
          : <button type="button" className="lab__link" onClick={() => setSure(true)}>Start again</button>}
      </div>
    </>
  );
}
