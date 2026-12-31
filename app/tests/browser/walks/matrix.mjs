import { walk } from '../walk.mjs';

await walk('matrix', async (w) => {
  const { p, ok } = w, file = () => w.text('[data-yaml]');
  // Its text is also the start of another button.
  const showAll = async () => { ok(await p.eval(`document.querySelector('[data-fit]').hasAttribute('data-lab-show')`), 'Show all glows'); await p.clickSel('[data-fit]'); await w.sleep(200); };
  ok(await w.count('.bnode') === 2, 'two blocks');
  await w.block('Check out code'); await w.add('Set up Node.js'); await w.add('Run a command'); await w.write('Step name', 'Tests'); await w.write('Command', './run-tests.sh'); await w.done();
  ok(/Checks/i.test(await w.text('[data-palette]')) && !/strategy:/.test(await file()), 'a group Checks, and no strategy yet');
  await w.press('Close settings'); await w.block('Run a command'); await w.add('Run on many versions'); ok(/strategy:.*matrix:/s.test(await file()) && await p.shown('.y-line'), 'strategy and matrix in the file'); await w.done();
  await w.block('Run on many versions'); await w.press('Show settings'); ok(await p.eval(`[...document.querySelectorAll('.s-shell label')].find((l)=>l.textContent==='Versions').control.value`) === '22, 24', '22, 24'); await w.tick('Also on Windows');
  await w.play(); await w.press('Preview'); ok(/Run on many versions: .*whole job 4 times/.test(await w.text('.plog__list')), 'the line in the log'); await w.answer(2); await w.done();
  await w.press('Preview'); ok(await w.count('.plog__list') === 0, 'the log is closed'); await showAll(); await w.block('Run on many versions'); await w.tick('Stop the others when one fails'); ok(/fail-fast: false/.test(await file()), 'fail-fast is false'); await w.done();
  await w.answer(0); await w.done();

  // The test, one way through. see: closes the card and shows every block.
  const free = { free: true }, second = { free: true, n: 2 }, see = async () => { await w.empty(free); await p.clickSel('[data-fit]'); await w.sleep(200); };
  const join = async (from, to, a = 1, b = 1) => { await see(); await w.circle(from, { free: true, n: a }); await w.block(to, { free: true, n: b }); await see(); };
  ok(/are right/.test(await w.check()), 'the start of the test'); ok(await w.count('[data-lab-show]') === 0, 'nothing glows in the test');
  await w.block('Run on many versions', free); await w.press('Remove block', free); await join('Set up Node.js', 'Run a command');
  await w.block('Set up Node.js', second); await w.add('Run on many versions', free); await w.write('Versions', '22, 24, 26', free); await w.tick('Also on Windows', free); await w.tick('Stop the others when one fails', free);
  ok(/Passed\./.test(await w.check()) && /2 of 2 passed/.test(await w.text('.lab__cases')), 'the test passes: ' + await w.text('.lab__result') + await w.text('.lab__reqs'));
});
