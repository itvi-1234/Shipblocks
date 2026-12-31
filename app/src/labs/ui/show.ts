// The glow on the next thing to press in a learn step. The blocks and the panels are drawn by the
// builder, so the mark is put on the finished page, and again after each change of it.
import { useEffect, useState } from 'react';
import type { RefObject } from 'react';
import type { Graph } from '../../builder/core/types.ts';
import type { Show, ShowButton } from '../types.ts';

const ATTR = 'data-lab-show';
const BUTTONS: Record<ShowButton, string> = {
  play: '[data-play]', event: '[data-play-event]', fail: '.play-switch', log: '.plog__now', undo: '[data-undo]', redo: '[data-redo]', tidy: '[aria-label="Line up"]',
  close: '[aria-label="Close settings"]', empty: '[data-canvas]', settings: '[data-open-settings]', 'remove block': '.s-shell .s-btn--bad', 'remove line': '.s-shell .s-btn--bad', 'show all': '[data-fit]', problems: '.p-head',
  search: '[data-palette] input[type="search"]', 'all blocks': '.bpal__more', file: '.y-fold', copy: '[data-yaml] [aria-label^="Copy"]',
};
// say: what to do first, when the thing itself cannot be seen now.
interface Found { el: Element; y?: number; say?: string }

function find(root: HTMLElement, graph: Graph | null, s: Show): Found | null {
  const one = (sel: string): Found | null => { const el = root.querySelector(sel); return el && el.getClientRects().length ? { el } : null; };
  const id = (type: string, n = 1): string | null => { const x = graph?.nodes.filter((o) => o.type === type)[n - 1]; return x ? CSS.escape(x.id) : null; };
  if ('block' in s) { const i = id(s.block, s.n); return i === null ? null : inView(root, one(`.bnode[data-id="${i}"]`)); }
  if ('circle' in s) { const i = id(s.circle, s.n); return i === null ? null : inView(root, one(`.bnode[data-id="${i}"] .bport--out`)); }
  if ('line' in s) {
    const type = (i: string): string | undefined => graph?.nodes.find((n) => n.id === i)?.type, e = graph?.edges.find((x) => type(x.from) === s.line[0] && type(x.to) === s.line[1]);
    return e ? one(`.bedge[data-from="${CSS.escape(e.from)}"][data-to="${CSS.escape(e.to)}"]`) : null;
  }
  if ('add' in s) return one(`[data-type="${s.add}"]`);
  if ('button' in s) return one(BUTTONS[s.button]);
  if ('field' in s) {
    const label = [...root.querySelectorAll<HTMLLabelElement>('.s-shell label')].find((l) => l.textContent.trim() === s.field), box = label?.control ?? root.querySelector<HTMLElement>(`.s-shell [aria-label="${CSS.escape(s.field)}"]`);
    // In a closed part of the card: its title opens it.
    const fold = box?.closest('details:not([open])')?.querySelector('summary');
    if (fold) return { el: fold };
    return box ? { el: box.matches('[type="checkbox"]') ? box.closest('.s-check') ?? box : box } : null;
  }
  const area = root.querySelector<HTMLTextAreaElement>('.lab-file textarea');
  if (area) { const n = area.value.split('\n').findIndex((l) => l.includes(s.text)); return n < 0 ? null : { el: area, y: n }; }
  const line = [...root.querySelectorAll('.y-line, .lab-log__line')].find((l) => l.textContent.includes(s.text));
  return line?.getClientRects().length ? { el: line } : null;
}

// A block that was moved out of the canvas is not there for the learner.
function inView(root: HTMLElement, f: Found | null): Found | null {
  const c = root.querySelector('[data-canvas]')?.getBoundingClientRect();
  if (!f || !c) return f;
  const r = f.el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
  return x >= c.left && x <= c.right && y >= c.top && y <= c.bottom ? f : null;
}

// What to press first, when the thing is in a closed panel, in another tab or out of the view.
function wayTo(root: HTMLElement, graph: Graph | null, s: Show): Found | null {
  const seen = (sel: string, say?: string): Found | null => { const el = root.querySelector(sel); return el && el.getClientRects().length ? { el, say } : null; };
  const tab = (key: string): Found | null => seen(`#btab-${key}[aria-selected="false"]`);
  const list = 'add' in s || ('button' in s && (s.button === 'search' || s.button === 'all blocks'));
  if (list) {
    const closed = seen('.bpal__open', 'The list of blocks is closed. Click the purple arrow to open it.') ?? tab('blocks');
    if (closed || !('add' in s)) return closed;
    const fold = root.querySelector(`[hidden] [data-type="${s.add}"]`)?.closest('.bpal__group')?.querySelector('.bpal__fold');
    if (fold) return { el: fold, say: 'The block is in a closed group. Click the purple name of the group to open it.' };
    const search = root.querySelector<HTMLInputElement>('[data-palette] input[type="search"]');
    return search?.value ? { el: search, say: 'The list shows only what you search for. Remove the text in the search box.' } : null;
  }
  // Closed settings: their button is there when a block is selected.
  if ('field' in s || ('button' in s && s.button === 'remove block')) return root.querySelector('.s-shell') ? null : seen('[data-open-settings]');
  if ('text' in s || ('button' in s && s.button === 'copy')) return seen('.y-fold[aria-expanded="false"]', 'The file is closed. Click the purple arrow to open it.') ?? tab('yaml');
  if ('block' in s || 'circle' in s) {
    const type = 'block' in s ? s.block : s.circle, there = (graph?.nodes.filter((n) => n.type === type).length ?? 0) >= (s.n ?? 1);
    return there ? tab('canvas') ?? seen('[data-fit]', 'The block is out of sight. Click the purple button **Show all**.') : null;
  }
  return 'line' in s ? tab('canvas') : null;
}

// Gives the sentence for the learner when something else must be opened first.
export function useShow(box: RefObject<HTMLElement | null>, list: readonly Show[] | undefined, step: string, graph: () => Graph | null): string {
  const [say, setSay] = useState('');
  useEffect(() => {
    const root = box.current;
    if (!root || !list?.length) { setSay(''); return; }
    let at = 0, frame = 0, now: Found | null = null, moved: Element | null = null;
    const off = (): void => { now?.el.removeAttribute(ATTR); now = null; };
    const draw = (): void => {
      frame = 0;
      let next: Found | null = null;
      // Nothing to close, or nothing selected: on to the next one.
      for (let s = list[at]; s && 'button' in s && ((s.button === 'close' && !root.querySelector('.s-shell')) || (s.button === 'empty' && !root.querySelector('.bnode.is-selected, .s-shell'))); s = list[at]) at++;
      // Not there, as with a closed card: the thing before it opens it.
      if (at < list.length) for (let i = at; i >= 0 && !next; i--) next = find(root, graph(), list[i]!) ?? wayTo(root, graph(), list[i]!);
      setSay(next?.say ?? '');
      if (now && now.el !== next?.el) off();
      if (!next) return;
      now = next;
      const { el, y } = next;
      if (y !== undefined && el instanceof HTMLElement) {
        const top = parseFloat(getComputedStyle(el).paddingTop) + y * parseFloat(getComputedStyle(el).lineHeight) + 'px';
        if (el.style.getPropertyValue('--lab-show-y') !== top) el.style.setProperty('--lab-show-y', top);
      }
      const value = y === undefined ? '' : 'line';
      if (el.getAttribute(ATTR) !== value) el.setAttribute(ATTR, value);
      // Lists and cards scroll. The canvas has a view of its own.
      if (moved !== el && el.closest('.s-shell__body, .bpal__scroll, .y-code, .lab-log')) el.scrollIntoView({ block: 'nearest' });
      moved = el;
    };
    const soon = (): void => { frame ||= requestAnimationFrame(draw); };
    // The learner used one of the things: the one after it is next.
    const used = (e: Event): void => {
      if (e instanceof KeyboardEvent && e.key !== 'Enter' && e.key !== ' ') return;
      const t = e.target;
      if (!(t instanceof Element)) return;
      for (let i = at; i < list.length; i++) {
        const s = list[i]!;
        // Any click on a block is also a click on the canvas: draw() sees when nothing is selected.
        if ('button' in s && s.button === 'empty') { if (i === at && t.closest('.bld__stage') && !t.closest('.bnode')) break; continue; }
        const typed = 'field' in s || 'text' in s || ('button' in s && (s.button === 'search' || s.button === 'event'));
        // A box counts when its text is done, not at the first click.
        if (typed !== (e.type === 'change') || !find(root, graph(), s)?.el.contains(t)) continue;
        // The last box glows until the step is over: its text may not be right yet.
        at = typed && i === list.length - 1 ? i : i + 1;
        break;
      }
      soon();
    };
    const watch = new MutationObserver(soon);
    watch.observe(root, { childList: true, subtree: true, attributeFilter: ['class', 'data-id', 'hidden', 'open', 'style', 'aria-selected', 'aria-expanded'] });
    for (const type of ['pointerdown', 'keydown', 'change']) root.addEventListener(type, used, true);
    root.addEventListener('input', soon);
    soon();
    return () => {
      watch.disconnect();
      cancelAnimationFrame(frame);
      for (const type of ['pointerdown', 'keydown', 'change']) root.removeEventListener(type, used, true);
      root.removeEventListener('input', soon);
      off();
    };
    // graph is read when it is needed.
  }, [box, list, step]);
  return say;
}
