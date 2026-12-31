import { walk } from '../walk.mjs';

await walk('database', async (w) => {
  const { p, ok } = w, file = () => w.text('[data-yaml]'), colors = () => p.eval(`new Set([...document.querySelectorAll('.bnode')].map((e)=>e.style.getPropertyValue('--job')).filter(Boolean)).size`);
  ok(await w.count('.bnode') === 2, 'two blocks');
  await w.block('Check out code'); await w.add('Run a command'); await w.write('Step name', 'Tests'); await w.write('Command', './run-tests.sh'); await w.done();
  await w.press('Close settings'); await w.block('Run a command'); await w.add('Database for tests'); ok(/services:.*postgres/s.test(await file()) && /DATABASE_URL/.test(await file()) && await p.shown('.y-line'), 'services and DATABASE_URL in the file'); await w.done();
  await w.block('Database for tests'); await w.write('Version', '16'); await w.done();
  await w.empty(); await w.add('Check out code'); await w.circle('Start'); await w.block('Check out code', { n: 2 }); ok(await w.count('.bnode.is-loose') === 0 && await colors() === 2, 'two jobs with their own color'); await w.answer(1); await w.done();

  // The test, one way through. see: closes the card and shows every block.
  const free = { free: true }, second = { free: true, n: 2 }, see = async () => { await w.empty(free); await p.clickSel('[data-fit]'); await w.sleep(200); };
  const join = async (from, to, a = 1, b = 1) => { await see(); await w.circle(from, { free: true, n: a }); await w.block(to, { free: true, n: b }); await see(); };
  ok(/are right/.test(await w.check()), 'the start of the test'); ok(await w.count('[data-lab-show]') === 0, 'nothing glows in the test');
  await w.block('Database for tests', free); await w.press('Remove block', free); await join('Check out code', 'Run a command');
  await w.block('Run a command', second); await w.add('Database for tests', free); await w.write('Version', '17', free);
  ok(/Passed\./.test(await w.check()) && /2 of 2 passed/.test(await w.text('.lab__cases')), 'the test passes: ' + await w.text('.lab__result') + await w.text('.lab__reqs'));
});
