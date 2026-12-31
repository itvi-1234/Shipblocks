import { walk } from '../walk.mjs';

await walk('forks', async (w) => {
  // The mouse on Next step takes the caret out of the file first. The click of done() does not.
  const leave = () => w.p.eval(`document.activeElement.blur(); 1`);
  const { p, ok } = w, value = () => p.eval(`document.querySelector('.lab-file textarea').value`);
  const glows = async (text) => { const g = await w.glow(); ok(g?.includes(text), `the glow is on ${text}: ${g}`); };
  ok((await value()).split('\n')[1] === 'on: pull_request', 'the event is in the second line'); await glows('on: pull_request'); await w.answer(1); await w.done();
  await glows('on: pull_request'); await w.replace('pull_request', 'pull_request_target'); await leave(); await w.done();
  await glows('actions/checkout'); await w.answer(0); await w.done();
  ok(await w.glow() === null, 'no glow that gives the answer away'); ok(/gh pr checkout/.test(await value()) && /API_TOKEN/.test((await value()).trimEnd().split('\n').at(-1)), 'gh pr checkout, and the secret in the last line'); await w.answer(2); await w.done();
  ok(/workflow_run:/.test(await value()) && /download-artifact/.test(await value()), 'the event and the step');
  await glows('node send.js'); await w.replace('node send.js', 'cat result.txt'); await leave(); await w.done();

  // The test, one way through.
  const free = { free: true }, tick = (text) => p.eval(`[...document.querySelectorAll('.lab-picks label')].find((l)=>l.textContent.trim()===${JSON.stringify(text)}).querySelector('input').click(); 1`);
  ok(/\d of 5 are right/.test(await w.check()), 'the start of the test'); ok(await w.count('[data-lab-show]') === 0, 'nothing glows in the test');
  for (const t of ['Tests that read a secret', 'Tests that get the code with git', 'A report after the build']) await tick(t);
  await w.press('Part 2', free);
  await w.replace('pull_request_target', 'pull_request', free);
  const text = await value();
  await w.replace(text.slice(text.indexOf('        with:'), text.indexOf('      - run: ./run-tests.sh')), '', free);
  await w.replace(text.slice(text.indexOf('        env:')), '', free);
  ok(/Passed\./.test(await w.check()) && /2 of 2 passed/.test(await w.text('.lab__cases')), 'the test passes');
});
