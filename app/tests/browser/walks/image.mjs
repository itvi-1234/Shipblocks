import { walk } from '../walk.mjs';

await walk('image', async (w) => {
  const { p, ok } = w, free = { free: true };
  // The word on a block after Play.
  const says = async (title, word, n = 1) => ok(await p.eval(`(()=>{const e=[...document.querySelectorAll('.bnode')].filter((x)=>x.querySelector('.bnode__title').textContent===${JSON.stringify(title)})[${n - 1}]; return !!e&&e.classList.contains('is-play-${word}')})()`), `${title} ${n}: ${word}`);
  const LATEST = 'Also move the tag latest, on your default branch', blue = () => p.eval(`document.querySelector('.y-line.is-marked')?.textContent.trim()`);
  ok(await p.eval(`document.querySelector('[data-play-event]').selectedOptions[0].text`) === 'Push to the main branch', 'next to Play it says Push to the main branch');
  await w.play(); await says('Build and push image', 'ok'); await w.done();
  await w.block('Build and push image'); await w.add('Scan the image'); await w.open(); await w.add('Sign the image'); await w.done();
  ok(await blue() === 'sign-image:', 'the blue lines are from the open block');
  for (const [b, id] of [['Build and push image', 'build-image:'], ['Scan the image', 'scan-image:'], ['Sign the image', 'sign-image:']]) { await w.block(b); ok(await blue() === id, 'the file goes to ' + id); }
  await w.answer(1); await w.done();
  await w.block('Build and push image'); await w.tick(LATEST); ok(await w.count('.p-head.is-warn') === 1, 'a yellow dot'); await w.done();
  await w.press('1 thing to check'); ok(/people can get an image that fails it/.test(await w.text('[data-problems]')), 'the warning'); await w.answer(0); await w.done();

  // The test, one way through.
  ok(/are right/.test(await w.check()), 'the start of the test'); ok(await w.count('[data-lab-show]') === 0, 'nothing glows in the test');
  await w.block('Build and push image', free); await w.tick(LATEST, free); await w.tick('Run a command', free); await w.tick('Start', free);
  await w.press('Close settings', free); await w.block('Sign the image', free); await w.tick('Scan the image', free); await p.shot('walk-image-test');
  ok(/Passed\./.test(await w.check()) && /2 of 2 passed/.test(await w.text('.lab__cases')), 'the test passes');
});
