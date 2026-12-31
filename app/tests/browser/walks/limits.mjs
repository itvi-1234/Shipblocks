import { walk } from '../walk.mjs';

await walk('limits', async (w) => {
  // The mouse on Next step takes the caret out of the file first. The click of done() does not.
  const leave = () => w.p.eval(`document.activeElement.blur(); 1`);
  const { ok } = w, value = () => w.p.eval(`document.querySelector('.lab-file textarea').value`);
  const glows = async (text) => { const g = await w.glow(); ok(g?.includes(text), `the glow is on ${text}: ${g}`); };
  ok(/jobs:\n {2}test:\n/.test(await value()) && !/timeout-minutes/.test(await value()), 'one job without a time limit');
  await glows('runs-on: ubuntu-latest'); await w.after('runs-on: ubuntu-latest', '\n    timeout-minutes: 10'); await leave(); await w.done();
  await glows('concurrency:'); ok(/minutes: 10/.test(await value()) && /^name: CI\n/.test(await value()), 'the time limit is there, and the name CI'); await w.answer(0); await w.done();
  await w.answer(2); await w.done();
  await glows('group:'); await w.after('group:', '\n  cancel-in-progress: true'); await leave(); await w.done();
  await glows('cancel-in-progress: true'); await w.answer(1); await w.done();

  // The test, one way through.
  const free = { free: true };
  ok(/0 of 4|1 of 4|2 of 4/.test(await w.check()), 'the start of the test'); ok(await w.count('[data-lab-show]') === 0, 'nothing glows in the test');
  await w.after('branches: [main]', "\nconcurrency:\n  group: ${{ github.workflow }}-${{ github.ref }}\n  cancel-in-progress: ${{ github.event_name == 'pull_request' }}", free);
  await w.replace('ubuntu-latest\n    steps', 'ubuntu-latest\n    timeout-minutes: 15\n    steps', free); await w.replace('ubuntu-latest\n    steps', 'ubuntu-latest\n    timeout-minutes: 15\n    steps', free);
  ok(/Passed\./.test(await w.check()) && /3 of 3 passed/.test(await w.text('.lab__cases')), 'the test passes');
});
