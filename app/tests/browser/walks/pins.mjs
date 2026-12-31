import { walk } from '../walk.mjs';

await walk('pins', async (w) => {
  // The mouse on Next step takes the caret out of the file first. The click of done() does not.
  const leave = () => w.p.eval(`document.activeElement.blur(); 1`);
  const { p, ok } = w, value = () => p.eval(`document.querySelector('.lab-file textarea').value`);
  const glows = async (text) => { const g = await w.glow(); ok(g?.includes(text), `the glow is on ${text}: ${g}`); };
  ok((await value()).match(/uses: .*@/g).length === 3, 'three lines with uses:'); await glows('steps:'); await w.answer(2); await w.done();
  // Both are in the text of the step.
  const id = /[0-9a-f]{40}/.exec(await w.side())[0], note = /# v[\d.]+\d/.exec(await w.side())[0];
  await glows('setup-node@main'); await w.replace('setup-node@main', `setup-node@${id} ${note}`); await leave(); await w.done();
  await w.add('Dependabot file'); await p.shot('walk-pins-3-added');
  ok(await w.count('.y-tabs [role="tab"]') === 2 && await w.text('.y-tabs [aria-selected="true"]') === 'dependabot.yml', 'two files, and the new one is open'); ok(/package-ecosystem: github-actions/.test(await w.text('.y-code')), 'the new file'); await w.done();
  await glows('package-ecosystem: github-actions'); ok(/directory: '\/'[\s\S]*interval: weekly/.test(await w.text('.y-code')), 'the folder and every week'); await w.answer(1); await w.done();

  // The test, one way through.
  const free = { free: true };
  ok(/\d of 4 are right/.test(await w.check()), 'the start of the test'); ok(await w.count('[data-lab-show]') === 0, 'nothing glows in the test');
  for (const [, repo, version, sha] of (await w.side()).matchAll(/(actions\/[\w-]+) (v[\d.]+): ([0-9a-f]{40})/g)) await w.replace(new RegExp(repo + '@\\S+').exec(await value())[0], `${repo}@${sha} # ${version}`, free);
  await w.press('Part 2', free); await p.eval(`document.querySelector('.lab-file textarea').focus(); 1`);
  await p.type('version: 2\nupdates:\n  - package-ecosystem: github-actions\n    directory: /\n    schedule:\n      interval: weekly\n');
  ok(/Passed\./.test(await w.check()) && /2 of 2 passed/.test(await w.text('.lab__cases')), 'the test passes');
});
