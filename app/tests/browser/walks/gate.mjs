import { walk } from '../walk.mjs';

await walk('gate', async (w) => {
  const { p, ok } = w, free = { free: true };
  // The word on a block after Play.
  const says = async (title, word, n = 1) => ok(await p.eval(`(()=>{const e=[...document.querySelectorAll('.bnode')].filter((x)=>x.querySelector('.bnode__title').textContent===${JSON.stringify(title)})[${n - 1}]; return !!e&&e.classList.contains('is-play-${word}')})()`), `${title} ${n}: ${word}`);
  const bar = async (re) => { const t = await w.text('.plog__now'); ok(re.test(t), 'the bar says ' + re + ': ' + t.slice(0, 90)); };
  await w.event('Pull request'); await w.play(); await w.done();
  await says('Publish to npm', 'skip'); await bar(/runs only on your default branch, main/); await w.answer(0); await w.done();
  ok(await p.eval(`document.querySelector('[data-play-event]').selectedOptions[0].text`) === 'Push to the main branch', 'next to Play it says Push to the main branch');
  await w.press('Make tests fail'); await w.open(); await w.play(); await says('Publish to npm', 'skip'); await bar(/Tests failed, so nothing is published/); await w.done();
  await w.block('Publish to npm'); await w.add('Tell me when it fails'); await w.open(); await w.play(); await says('Publish to npm', 'skip'); await says('Tell me when it fails', 'ok'); await w.done();

  // The test, one way through.
  ok(/are right/.test(await w.check()), 'the start of the test'); ok(await w.count('[data-lab-show]') === 0, 'nothing glows in the test');
  await w.block('Start', free); await w.tick('On a pull request', free); await w.block('Run a command', free);
  for (const b of ['Set up Node.js', 'Install npm packages', 'Check code', 'Publish to npm', 'Tell me when it fails']) await w.add(b, free);
  ok(/Passed\./.test(await w.check()) && /3 of 3 passed/.test(await w.text('.lab__cases')), 'the test passes');
});
