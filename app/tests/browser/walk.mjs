// Walks through the learn steps of a lab by mouse, only as its text says. Each helper first checks
// that the thing it presses is the one that glows, so the text, the glow and the page agree.
import { pageTest, sleep } from './lib.mjs';
export { sleep };

export async function walk(id, fn) {
  await pageTest('walk-' + id, 'labs/' + id + '.html', async (p, ok) => {
    let step = 1;
    const side = () => p.text('.lab__side'), steps = async () => Number(/Step \d+ of (\d+)/.exec(await side())?.[1] ?? 0);
    const J = JSON.stringify;
    // js: an expression for the element. free: do not ask for the glow.
    const use = async (js, what, { free = false, press = true, at } = {}) => {
      const look = () => p.eval(`(()=>{const e=${js}; if(!e) return null; if(!e.closest('[data-canvas]')) e.scrollIntoView({block:'nearest'}); const r=e.getBoundingClientRect(), g=document.querySelector('[data-lab-show]'); return {x:r.x+r.width/2,y:r.y+r.height/2,glow:!!g&&(g===e||g.contains(e)||e.contains(g)),has:g?(g.getAttribute('aria-label')??g.textContent).slice(0,60):'nothing'}})()`);
      let r = null;
      for (let i = 0; i < 20 && (!r || !(r.glow || free)); i++) { r = await look(); if (!r || !(r.glow || free)) await sleep(50); }
      if (!r) throw new Error(`step ${step}: there is no ${what}`);
      if (!free && !r.glow) ok(false, `step ${step}: ${what} must glow, but the glow is on: ${r.has}`);
      if (press) { await p.click(at?.x ?? r.x, at?.y ?? r.y); await sleep(200); }
      return r;
    };
    // more: a part of the block. n: which one, from 1, when the title is there more than once.
    const node = (title, more = '', n = 1) => `(()=>{const e=[...document.querySelectorAll('.bnode')].filter((x)=>x.querySelector('.bnode__title').textContent===${J(title)})[${n - 1}]; return e ? ${more ? `e.querySelector(${J(more)})` : 'e'} : null})()`;
    const field = (label) => `(()=>{const l=[...document.querySelectorAll('.s-shell label')].find((e)=>e.textContent.trim()===${J(label)}); return l?.control ?? null})()`;
    const button = (text) => `[...document.querySelectorAll('.lab__work button')].find((b)=>b.getClientRects().length&&(b.textContent.trim().startsWith(${J(text)})||(b.getAttribute('aria-label')??'').startsWith(${J(text)})))`;
    // The settings open only with their button, and it glows when a box in them is next.
    const settings = async (o = {}) => { if (!await p.count('.s-shell')) await use(`document.querySelector('[data-open-settings]')`, 'Show settings', { free: o.free }); };
    const w = {
      settings,
      p, ok, sleep, side,
      text: (sel) => p.text(sel), count: (sel) => p.count(sel),
      // Clicks a block on the canvas, a block in the list, a button of the work area.
      block: (title, o = {}) => use(node(title, '.bnode__title', o.n), 'block ' + title, o),
      add: (title, o) => use(`[...document.querySelectorAll('[data-type]')].find((b)=>b.querySelector('.bpal__name').firstChild.textContent===${J(title)})`, title + ' in the list', o),
      async press(text, o) {
        // The texts say: close the card, if there is one.
        if (text === 'Close settings' && !await p.count('.s-shell')) return;
        if (text === 'Remove block') await settings(o);
        if (text === 'Show settings') return settings(o);
        await use(button(text), 'button ' + text, o);
      },
      // Clicks an empty place on the canvas, so no block is selected.
      async empty(o) {
        const at = await p.eval(`(()=>{const r=document.querySelector('[data-canvas]').getBoundingClientRect(); return {x:r.x+14,y:r.bottom-14}})()`);
        await use(`document.querySelector('[data-canvas]')`, 'empty place', { ...o, at });
        if (await p.count('.bnode.is-selected, .s-shell')) ok(false, `step ${step}: a block is still selected`);
      },
      circle: (title, o = {}) => use(node(title, '.bport--out', o.n), 'circle of ' + title, o),
      // Clicks the line between two blocks that stand one under the other.
      async line(from, to, o = {}) {
        const a = await use(node(from, '.bport--out', o.n), from, { free: true, press: false }), b = await use(node(to, '.bport--in', o.m), to, { free: true, press: false });
        const at = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        await use(`document.elementFromPoint(${at.x},${at.y})?.closest('.bedge')`, `line from ${from} to ${to}`, { ...o, at });
      },
      async drag(from, to) { const a = await use(node(from, '.bport--out'), 'circle of ' + from, { press: false }), b = await use(node(to), to, { free: true, press: false }); await p.drag(a.x, a.y, b.x, b.y); await sleep(200); },
      // Writes in a box of the settings, picks from a list there, or clicks a tick.
      async write(label, text, o) { await settings(o); await use(field(label), 'box ' + label, o); await p.eval(`(()=>{const e=${field(label)}; e.focus(); e.select(); return 1})()`); await p.type(text); await p.eval(`${field(label)}.blur(); 1`); await sleep(200); },
      async choose(label, value, o) { await settings(o); await use(field(label), 'list ' + label, { ...o, press: false }); await p.eval(`(()=>{const e=${field(label)}, x=[...e.options].find((y)=>y.text===${J(value)}); if(!x) throw new Error('no choice ${value}'); e.value=x.value; e.dispatchEvent(new Event('change',{bubbles:true})); return 1})()`); await sleep(200); },
      async tick(label, o) { await settings(o); await use(field(label), 'tick ' + label, o); },
      // Next to Play.
      async event(label, o) { await use(`document.querySelector('[data-play-event]')`, 'list next to Play', { ...o, press: false }); await p.eval(`(()=>{const e=document.querySelector('[data-play-event]'), x=[...e.options].find((y)=>y.text===${J(label)}); if(!x) throw new Error('no event ${label}'); e.value=x.value; e.dispatchEvent(new Event('change',{bubbles:true})); return 1})()`); await sleep(150); },
      // Presses Play and steps to the end with the arrow keys.
      async play(o) { await use(`document.querySelector('[data-play]')`, 'Play', o); for (let i = 0; i < 80 && !await p.eval(`!!document.querySelector('.plog.is-done')`); i++) await p.key('ArrowRight', 'ArrowRight', 39); await sleep(150); },
      // Puts the caret at the end of the first line of the file with this text, and writes there.
      async after(find, text, o) { await use(`document.querySelector('.lab-file textarea')`, 'the file', { ...o, press: false }); await p.eval(`(()=>{const e=document.querySelector('.lab-file textarea'),i=e.value.indexOf(${J(find)}); if(i<0) throw new Error('not in the file: '+${J(find)}); const k=e.value.indexOf('\\n',i); e.focus(); e.setSelectionRange(k<0?e.value.length:k,k<0?e.value.length:k); return 1})()`); await p.type(text); },
      // Changes a text of the file. An empty new text removes it.
      async replace(find, text, o) { await use(`document.querySelector('.lab-file textarea')`, 'the file', { ...o, press: false }); await p.eval(`(()=>{const e=document.querySelector('.lab-file textarea'),i=e.value.indexOf(${J(find)}); if(i<0) throw new Error('not in the file: '+${J(find)}); e.focus(); e.setSelectionRange(i,i+${find.length}); return 1})()`); if (text) await p.type(text); else await p.key('Backspace', 'Backspace', 8); await sleep(100); },
      // The line that glows in the file, the panel or the log.
      glow: () => p.eval(`(()=>{const e=document.querySelector('[data-lab-show]'); if(!e) return null; if(e.tagName==='TEXTAREA'){const c=getComputedStyle(e); return e.value.split('\\n')[Math.round((parseFloat(e.style.getPropertyValue('--lab-show-y'))-parseFloat(c.paddingTop))/parseFloat(c.lineHeight))]} return e.textContent})()`),
      answer: async (i) => { await p.eval(`document.querySelectorAll('.lab-choices input')[${i}].click(); 1`); await sleep(120); },
      // The step must be open until now, and over after its last move.
      open: async () => ok(!/Well done|lab__say is-ok/.test(await p.eval(`document.querySelector('.lab__side').innerHTML`)), `step ${step} is still open`),
      async done() {
        for (let i = 0; i < 20 && !await p.count('.lab__side .lab__say.is-ok'); i++) await sleep(50);
        const many = await steps();
        ok(await p.count('.lab__side .lab__say.is-ok') === 1 && (await side()).includes(`Step ${step} of ${many}`), `step ${step} ends`);
        await sleep(80); ok(await p.count('[data-lab-show]') === 0 || await p.count('.lab-choices') > 0, `step ${step}: nothing glows after the end`);
        await p.shot(`walk-${id}-${step}`);
        await p.eval(`document.querySelector('.lab__do button:last-child').click(); 1`); await sleep(250);
        step++;
        if (step <= many) await p.shot(`walk-${id}-${step}-open`);
      },
      // The answer of the test is checked. For the labs that also walk the test.
      check: async () => { await p.eval(`[...document.querySelectorAll('.lab__do button')].find((b)=>b.textContent==='Check my answer').click(); 1`); await sleep(200); return p.text('.lab__result'); },
    };
    await p.until(`document.querySelector('.lab__do')`, 'the lab', 15000); await sleep(300); await p.shot(`walk-${id}-1-open`);
    await fn(w);
    // Every step can be done again, from the last one back: it is open again and has its button.
    if (!await p.count('.lab__switch')) return;
    await p.eval(`document.querySelector('.lab__switch button').click(); 1`); await sleep(150);
    const at = async () => Number(/Step (\d+) of/.exec(await side())[1]), many = await steps();
    while (await at() < many) { await p.eval(`document.querySelector('.lab__do button:last-child').click(); 1`); await sleep(60); }
    let bad = '';
    for (let i = many; i > 0; i--) {
      const link = `[...document.querySelectorAll('.lab__side .lab__link')].find((b)=>/^Do this step again/.test(b.textContent))`;
      if (await at() !== i || !await p.eval(`!!${link}`)) { bad += ` ${i}: no button`; break; }
      await p.eval(`${link}.click(); 1`); await sleep(200);
      const now = await at();
      if (await p.count('.lab__side .lab__say.is-ok')) bad += ` ${i}: over at once`;
      if (now !== i) { console.log(`     step ${i} goes back to step ${now}`); i = now; }
      if (i > 1) { await p.press('Back'); await sleep(80); }
    }
    ok(!bad, 'every step can be done again' + bad);
  });
}
