import { walk } from '../walk.mjs';

await walk('blocks', async (w) => {
  const { p, ok } = w;
  const command = async (text, o) => { await w.block('Run a command', o); await w.write('Command', text, o); };
  ok(await w.count('.bnode') === 2 && await w.count('[data-type]') === 4, 'two blocks, and four in the list');
  await w.block('Check out code'); ok(!await w.count('.s-shell'), 'a click on a block opens no card'); await w.open();
  await w.press('Show settings'); ok(await w.count('.s-shell') === 1, 'the button opens it'); await w.done();
  await w.press('Close settings'); await w.answer(1); await w.done();
  await w.block('Check out code'); await w.add('Run a command');
  ok(/1 thing to check/.test(await w.text('[data-problems]')), 'a yellow dot'); await w.done();
  await command('./run-tests.sh'); ok(await w.count('.p-head.is-ok') === 1, 'the dot is green'); await w.done();
  await w.play(); ok(await w.count('.bnode.is-play-ok') === 3 && /Open log/.test(await w.text('[data-play-log]')), 'all blocks are green'); await w.done();
  await w.line('Check out code', 'Run a command'); await w.press('Remove line'); ok(/Not joined/.test(await w.text('[data-nodes]')), 'Not joined'); await w.done();
  await w.circle('Check out code'); await w.block('Run a command'); await w.done();
  await w.block('Run a command'); await w.press('Line up'); await w.answer(2); await w.done();
  await w.block('Run a command'); await w.press('Remove block'); ok(await w.count('.bnode') === 2, 'the block is gone'); await w.press('Undo'); await w.done();
  ok(await w.count('.bnode.has-error') === 1 && /1 thing to fix/.test(await w.text('[data-problems]')), 'a red frame');
  await w.block('Check out code'); await w.add('Set up Node.js'); ok(!await w.count('.bnode.has-error'), 'the red frame goes away'); await w.done();
  await p.eval(`document.querySelector('[data-palette] input').focus(); 1`); await p.type('cache'); await w.sleep(200);
  const c = await p.r('[data-type="cache"]'); await p.move(c.cx, c.cy); await w.sleep(400);
  ok(/Keeps downloaded packages/.test(await w.text('.bpeek') ?? ''), 'the small card'); await w.answer(0); await w.done();
  await w.block('Check out code'); ok(await w.count('.y-line.is-marked') > 0, 'the lines of the block turn blue'); await w.answer(1); await w.done();

  // The test, one way through.
  const free = { free: true };
  ok(/0 of 3 are right/.test(await w.check()), 'the start of the test'); ok(await w.count('[data-lab-show]') === 0, 'nothing glows in the test');
  await w.line('Check out code', 'Install npm packages', free); await w.press('Remove line', free);
  for (const [a, b] of [['Check out code', 'Set up Node.js'], ['Set up Node.js', 'Install npm packages'], ['Install npm packages', 'Run a command']]) { await w.circle(a, free); await w.block(b, free); }
  await command('npm test', free);
  ok(/Passed\./.test(await w.check()) && /2 of 2 passed/.test(await w.text('.lab__cases')), 'the test passes');
});
