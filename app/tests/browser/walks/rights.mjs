import { walk } from '../walk.mjs';

await walk('rights', async (w) => {
  const { p, ok } = w, free = { free: true };
  // A list that has its name only for a screen reader. It glows too.
  const named = (label) => `.s-shell [aria-label="${label}"]`;
  const pick = async (label, value) => { ok(await p.shown(named(label)) && await p.eval(`document.querySelector('${named(label)}').hasAttribute('data-lab-show')`), 'the list glows: ' + label); await p.eval(`(()=>{const e=document.querySelector('${named(label)}'), x=[...e.options].find((o)=>o.text==='${value}'); e.value=x.value; e.dispatchEvent(new Event('change',{bubbles:true})); return 1})()`); await w.sleep(200); };
  await w.block('Check out code'); await w.press('Show settings'); ok(/Add a permission…/.test(await w.text('.s-shell')), 'the list has the name of the text');
  await pick('Add a permission', 'contents'); await w.open(); await pick('Access to contents', 'write'); await w.done();
  await w.block('Check out code'); await w.press('Show settings'); await w.press('Remove contents'); await w.done();
  await w.press('Close settings'); await w.block('Check out code'); await w.add('Make a GitHub release');
  const blue = await p.eval(`[...document.querySelectorAll('.y-line.is-marked')].map((e)=>e.textContent).join('')`);
  ok(/github-release:/.test(blue) && /permissions:\n +contents: write/.test(blue) && !/job-1:/.test(blue), 'the blue lines are from the new block');
  ok(/contents: write/.test(await w.glow()), 'the line glows'); await p.shot('walk-rights-3-file'); await w.answer(1); await w.done();
  ok(/No step seems to use contents: write/.test(await w.text('.lab-file__found')), 'the checker shows the problem'); ok(/contents: write/.test(await w.glow()), 'the line to change glows');
  await w.replace('write', 'read'); await w.done();

  // The test, one way through.
  ok(/are right/.test(await w.check()), 'the start of the test'); ok(await w.count('[data-lab-show]') === 0, 'nothing glows in the test');
  await w.block('Check out code', free); await w.press('Show settings', free); for (const x of ['contents', 'packages', 'id-token']) await w.press('Remove ' + x, free);
  ok(/Passed\./.test(await w.check()) && /3 of 3 passed/.test(await w.text('.lab__cases')), 'the test passes');
});
