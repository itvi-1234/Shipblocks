import { walk } from '../walk.mjs';

await walk('events', async (w) => {
  const { p, ok } = w, bar = () => w.text('[data-play-log]'), file = () => w.text('[data-yaml]');
  const event = () => p.eval(`(()=>{const e=document.querySelector('[data-play-event]'); return e.options[e.selectedIndex].text})()`);
  ok(await w.count('.bnode') === 2 && await event() === 'Push to the main branch', 'two blocks, and a push to main in the list');
  await w.play(); ok(await w.count('.bnode.is-play-ok') === 2, 'both blocks are done'); await w.done();
  await w.event('Push to another branch'); await w.play();
  ok(await w.count('.bnode.is-play-ok') === 0, 'nothing runs'); const why = await bar(); ok(/branch/.test(why) && /main/.test(why), 'the bar says why: ' + why); await w.answer(1); await w.done();
  await w.block('Start'); await w.tick('On a pull request'); await w.open(); await w.event('Pull request'); await w.play(); ok(await w.count('.bnode.is-play-ok') === 2, 'the pull request runs'); await w.done();
  const before = await file(); ok(/workflow_dispatch:/.test(before) && await p.shown('.y-line'), 'the file is open, with the line');
  await w.block('Start'); await w.tick('By hand from the Actions tab'); ok(!/workflow_dispatch:/.test(await file()), 'one line goes away'); await w.done();
  await w.press('Undo'); ok(/workflow_dispatch:/.test(await file()), 'the line comes back'); await w.answer(2); await w.done();

  // The test, one way through.
  const free = { free: true };
  ok(!/Passed/.test(await w.check()), 'the start of the test'); ok(await w.count('[data-lab-show]') === 0, 'nothing glows in the test');
  await w.block('Start', free); await w.write('Branches', 'main', free); await w.tick('On a pull request', free); await w.tick('By hand from the Actions tab', free);
  ok(/Passed\./.test(await w.check()) && /2 of 2 passed/.test(await w.text('.lab__cases')), 'the test passes');
});
