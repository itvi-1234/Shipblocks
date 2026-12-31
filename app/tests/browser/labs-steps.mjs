// The help around a learn step: a closed list, a block out of sight and a closed file tell what to
// press first, and a step can be done again. By mouse, in the first labs.
import { SITE, pageTest, sleep } from './lib.mjs';

await pageTest('labs-steps', 'labs/blocks.html', async (p, ok) => {
  const side = () => p.text('.lab__side'), first = () => p.text('.lab__say.is-first').catch(() => ''), titles = () => p.eval(`[...document.querySelectorAll('.bnode__title')].map((e)=>e.textContent).join()`);
  const glows = (sel) => p.eval(`!!document.querySelector('[data-lab-show]')?.matches(${JSON.stringify(sel)})`);
  const next = async () => { await p.eval(`document.querySelector('.lab__do button:last-child').click(); 1`); await sleep(250); };
  const block = async (title) => { const r = await p.eval(`(()=>{const r=[...document.querySelectorAll('.bnode__title')].find((e)=>e.textContent===${JSON.stringify(title)}).getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}})()`); await p.click(r.x, r.y); await sleep(250); };
  const again = async () => { await p.eval(`[...document.querySelectorAll('.lab__side .lab__link')].find((b)=>/^Do this step again/.test(b.textContent)).click(); 1`); await sleep(400); };
  await p.until(`document.querySelectorAll('.bnode').length === 2`, 'the lab', 15000);

  // The list was closed on the builder page: in a lab it is open all the same.
  await p.eval(`localStorage.setItem('flowshelf-builder-blocks', 'hidden'); 1`); await p.goto(p.url);
  await p.until(`document.querySelectorAll('.bnode').length === 2`, 'the lab again', 15000); await sleep(200);
  ok(await p.count('[data-palette]') === 1, 'the list of blocks is open');
  await next(); await next(); ok(/Step 3 of/.test(await side()), 'step 3');

  await p.clickSel('[aria-label="Hide the blocks list"]'); await sleep(200);
  await block('Check out code');
  ok(await glows('.bpal__open') && /list of blocks is closed/.test(await first()), 'a closed list: the arrow glows, with a sentence: ' + await first());
  ok(await p.eval(`(()=>{const c=getComputedStyle(document.querySelector('.bpal__open')); return c.outlineOffset==='-3px'&&c.outlineStyle==='solid'})()`), 'the frame is inside the narrow strip, where it can be seen');
  await p.shot('labs-steps-closed');
  await p.clickSel('.bpal__open'); await sleep(250);
  ok(await glows('[data-type="runCommand"]') && !await p.count('.lab__say.is-first'), 'then the block glows');
  ok(await p.eval(`localStorage.getItem('flowshelf-builder-blocks')`) === 'hidden', 'the builder page keeps its own list');
  await p.clickSel('[data-palette] input'); await p.type('cache'); await sleep(200);
  ok(await glows('[data-palette] input') && /Remove the text/.test(await first()), 'a search that hides the block');
  await p.eval(`document.querySelector('[data-palette] input').select(); 1`); await p.key('Backspace', 'Backspace', 8); await sleep(200);
  await p.clickSel('[data-type="runCommand"]'); await sleep(300);
  ok(/Well done/.test(await side()) && await titles() === 'Start,Check out code,Run a command', 'step 3 ends');
  await p.shot('labs-steps-done');

  await again();
  ok(/Step 3 of/.test(await side()) && !/Well done/.test(await side()) && await titles() === 'Start,Check out code', 'step 3 again: ' + await titles());
  await p.goto(p.url); await p.until(`document.querySelectorAll('.bnode').length > 0`, 'the lab after a reload', 15000); await sleep(200);
  ok(/Step 3 of/.test(await side()) && await titles() === 'Start,Check out code', 'the same after a reload');
  await block('Check out code'); await p.clickSel('[data-type="runCommand"]'); await sleep(300); await next();
  ok(/Step 4 of/.test(await side()), 'step 4');
  // Back to a finished step.
  await p.press('Back'); await sleep(200);
  ok(/Well done/.test(await side()), 'step 3 is still done'); await again();
  ok(await titles() === 'Start,Check out code' && !/Well done/.test(await side()), 'done again from a later step');

  // A block out of sight.
  const c = await p.eval(`(()=>{const r=document.querySelector('[data-canvas]').getBoundingClientRect(); return {x:r.x+30,y:r.bottom-30,h:r.height}})()`);
  for (let i = 0; i < 3; i++) await p.drag(c.x, c.y, c.x, c.y - c.h + 60);
  await sleep(300);
  ok(await glows('[data-fit]') && /out of sight/.test(await first()), 'a block out of sight: ' + await first());
  await p.shot('labs-steps-away');
  await p.clickSel('[data-fit]'); await sleep(400); ok(await glows('.bnode'), 'then the block glows');

  // A file.
  await p.goto(SITE + '/labs/limits.html'); await p.until(`document.querySelector('.lab-file textarea')`, 'the file', 15000); await sleep(200);
  const text = () => p.eval(`document.querySelector('.lab-file textarea').value`), was = await text();
  await p.eval(`(()=>{const e=document.querySelector('.lab-file textarea'), i=e.value.indexOf('ubuntu-latest')+13; e.focus(); e.setSelectionRange(i,i); return 1})()`);
  await p.type('\n    timeout-minutes: 10'); await sleep(200);
  ok(/Well done/.test(await side()) && await text() !== was, 'the file step ends'); await again();
  ok(await text() === was && !/Well done/.test(await side()), 'the file is as before');
});
