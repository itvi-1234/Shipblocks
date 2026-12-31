import { walk } from '../walk.mjs';

await walk('trusted-publishing', async (w) => {
  // The mouse on Next step takes the caret out of the file first. The click of done() does not.
  const leave = () => w.p.eval(`document.activeElement.blur(); 1`);
  const { p, ok } = w, value = () => p.eval(`document.querySelector('.lab-file textarea').value`);
  const glows = async (text) => { const g = await w.glow(); ok(g?.includes(text), `the glow is on ${text}: ${g}`); };
  ok(/password:/.test((await value()).trimEnd().split('\n').at(-1)), 'the token is in the last line'); await glows('password:'); await w.answer(0); await w.done();
  const small = await value();
  await glows('with:'); await w.replace(small.slice(small.indexOf('        with:')), ''); await leave(); await w.done();
  await glows('runs-on: ubuntu-latest'); await w.after('runs-on: ubuntu-latest', '\n    permissions:\n      id-token: write'); await leave(); await w.done();
  await w.answer(2); await w.done();
  await w.answer(1); await w.done();

  // The test, one way through.
  const free = { free: true };
  ok(/\d of 5 are right/.test(await w.check()), 'the start of the test'); ok(await w.count('[data-lab-show]') === 0, 'nothing glows in the test');
  const text = await value();
  await w.replace(text.slice(text.indexOf('        with:')), '', free);
  await w.replace('    needs: test\n    runs-on: ubuntu-latest', '    needs: test\n    runs-on: ubuntu-latest\n    environment: pypi\n    permissions:\n      contents: read\n      id-token: write', free);
  await w.press('Part 2', free);
  for (const t of ['Add the environment on GitHub', 'Let only your default branch use the environment', 'New project: add a pending publisher on pypi.org']) await p.eval(`[...document.querySelectorAll('.lab-picks label')].find((l)=>l.textContent.trim()===${JSON.stringify(t)}).querySelector('input').click(); 1`);
  ok(/Passed\./.test(await w.check()) && /3 of 3 passed/.test(await w.text('.lab__cases')), 'the test passes');
});
