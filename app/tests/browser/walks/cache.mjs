import { walk } from '../walk.mjs';

await walk('cache', async (w) => {
  const { p, ok } = w, file = () => w.text('[data-yaml]'), problems = () => w.text('[data-problems]');
  // Its text is also the start of another button.
  const showAll = async () => { ok(await p.eval(`document.querySelector('[data-fit]').hasAttribute('data-lab-show')`), 'Show all glows'); await p.clickSel('[data-fit]'); await w.sleep(200); };
  ok(await w.count('.bnode') === 2, 'two blocks');
  await w.block('Check out code'); await w.add('Set up Node.js'); await w.add('Install npm packages'); await w.done();
  ok(/Files/i.test(await w.text('[data-palette]')), 'a group Files');
  await w.press('Close settings'); await w.block('Check out code'); await w.add('Cache'); ok(/key:.*hashFiles\(.*package-lock\.json/.test(await file()) && await p.shown('.y-line'), 'key and hashFiles in the file'); await w.done();
  await w.block('Cache'); await w.press('Remove block'); await showAll(); await w.block('Install npm packages'); await w.add('Cache');
  await p.clickSel('.p-head'); ok(/Put it above the block that installs packages/.test(await problems()), 'the warning'); await w.done();
  await w.answer(1); await w.done();
  ok(await w.count('.bnode') === 4 && /Build/.test(await w.text('[data-nodes]')), 'a new canvas');
  await w.block('Run a command'); await w.add('Save files'); await w.open(); await w.block('Check out code', { n: 2 }); await w.add('Get files'); ok(await w.count('.bnode.has-error') === 0, 'no red frame'); await w.done();

  // The test, one way through. see: closes the card and shows every block.
  const free = { free: true }, second = { free: true, n: 2 }, see = async () => { await w.empty(free); await p.clickSel('[data-fit]'); await w.sleep(200); };
  const join = async (from, to, a = 1, b = 1) => { await see(); await w.circle(from, { free: true, n: a }); await w.block(to, { free: true, n: b }); await see(); };
  ok(/are right/.test(await w.check()), 'the start of the test'); ok(await w.count('[data-lab-show]') === 0, 'nothing glows in the test');
  await w.block('Cache', free); await w.press('Remove block', free); await join('Install npm packages', 'Run a command');
  await w.block('Check out code', free); await w.add('Cache', free); await see(); await w.block('Run a command', free); await w.add('Save files', free);
  await join('Save files', 'Check out code', 1, 2); await w.block('Check out code', second); await w.add('Get files', free);
  ok(/Passed\./.test(await w.check()) && /3 of 3 passed/.test(await w.text('.lab__cases')), 'the test passes: ' + await w.text('.lab__result') + await w.text('.lab__reqs'));
});
