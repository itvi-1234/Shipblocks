import { walk } from '../walk.mjs';

await walk('jobs', async (w) => {
  const { p, ok } = w, colors = () => p.eval(`new Set([...document.querySelectorAll('.bnode')].map((e)=>e.style.getPropertyValue('--job')).filter(Boolean)).size`);
  const command = async (name, text, o) => { await w.write('Step name', name, o); await w.write('Command', text, o); };
  const loose = () => w.count('.bnode.is-loose');
  ok(await w.count('.bnode') === 2, 'two blocks');
  await w.block('Check out code'); await w.add('Run a command'); ok(await w.count('.s-shell') === 0, 'a new block opens no card'); await command('Tests', './run-tests.sh'); await w.done();
  await w.empty(); await w.add('Check out code'); ok(await loose() === 1, 'the new block is not joined'); await w.circle('Start'); await w.block('Check out code', { n: 2 }); ok(await loose() === 0, 'a line joins them');
  await w.block('Check out code', { n: 2 }); await w.add('Run a command'); await command('Check the code', './check-code.sh'); await w.done();
  ok(await colors() === 2, 'two jobs with their own color'); await w.play(); ok(await w.count('.bnode.is-play-ok') === 5, 'both jobs work'); await w.answer(0); await w.done();
  ok(await w.count('.bnode') === 3 && /Tests/.test(await w.text('[data-nodes]')), 'a small canvas');
  await w.add('Check out code'); ok(await loose() === 1, 'the new block is not joined'); await w.circle('Start'); await w.block('Check out code', { n: 2 }); await w.open(); await w.circle('Run a command'); await w.block('Check out code', { n: 2 });
  ok(await w.count('.bedge') === 4 && await colors() === 2, 'two lines and two jobs'); await w.done();
  await w.press('Make tests fail'); await w.play(); ok(await w.count('.bnode.is-play-skip') === 1, 'the lowest block is skipped'); await w.answer(1); await w.done();
  await w.block('Run a command'); await w.add('Save files'); await w.write('Files or folder', 'report.txt'); await w.done();

  // The test, one way through. see: closes the card and shows every block.
  const free = { free: true }, second = { free: true, n: 2 }, see = async () => { await w.empty(free); await p.clickSel('[data-fit]'); await w.sleep(200); };
  const join = async (from, to, a = 1, b = 1) => { await see(); await w.circle(from, { free: true, n: a }); await w.block(to, { free: true, n: b }); await see(); };
  ok(/are right/.test(await w.check()), 'the start of the test'); ok(await w.count('[data-lab-show]') === 0, 'nothing glows in the test');
  await see(); await w.line('Run a command', 'Run a command', { free: true, n: 1, m: 2 }); await w.press('Remove line', free);
  await see(); await w.line('Run a command', 'Run a command', { free: true, n: 2, m: 3 }); await w.press('Remove line', free);
  await see(); await w.add('Check out code', free); await join('Start', 'Check out code', 1, 2); await join('Check out code', 'Run a command', 2, 2);
  await w.add('Check out code', free); await join('Start', 'Check out code', 1, 3); await join('Run a command', 'Check out code', 1, 3); await join('Run a command', 'Check out code', 2, 3); await join('Check out code', 'Run a command', 3, 3);
  await w.block('Run a command', { free: true, n: 3 }); await w.add('Save files', free); await w.write('Files or folder', 'library.tgz', free);
  ok(/Passed\./.test(await w.check()) && /2 of 2 passed/.test(await w.text('.lab__cases')), 'the test passes: ' + await w.text('.lab__result') + await w.text('.lab__reqs'));
});
