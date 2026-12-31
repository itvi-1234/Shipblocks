import { walk } from '../walk.mjs';

await walk('final-incident', async (w) => {
  const { p, ok } = w;
  for (const right of [1, 0, 2, 0, 2]) { ok(await w.count('[data-lab-show]') === 0 && /nothing to do here/.test(await w.text('.lab__work')), 'only a question'); await w.answer(right); await w.done(); }

  // The test, one way through.
  const free = { free: true }, list = () => p.eval(`[...document.querySelectorAll('.lab-order__text')].map((e)=>e.textContent)`);
  ok(/\d of 4 are right/.test(await w.check()), 'the start of the test'); ok(await w.count('[data-lab-show]') === 0, 'nothing glows in the test'); ok((await list()).length === 8, 'eight steps');
  const want = ['Revoke', 'Delete the log', 'Look at', 'Mark the bad', 'Repair', 'Publish a new', 'Change to trusted', 'Write down'];
  for (let i = 0; i < want.length; i++) for (let at = (await list()).findIndex((t) => t.startsWith(want[i])); at > i; at--) await w.press('Up: ' + want[i], free);
  ok((await list()).every((t, i) => t.startsWith(want[i])), 'the buttons Up put the steps in order');
  ok(/Passed\./.test(await w.check()) && !await w.count('.lab__cases'), 'the test passes');
});
