import { walk } from '../walk.mjs';

await walk('release-twice', async (w) => {
  const { p, ok } = w, free = { free: true };
  // The word on a block after Play.
  const says = async (title, word, n = 1) => ok(await p.eval(`(()=>{const e=[...document.querySelectorAll('.bnode')].filter((x)=>x.querySelector('.bnode__title').textContent===${JSON.stringify(title)})[${n - 1}]; return !!e&&e.classList.contains('is-play-${word}')})()`), `${title} ${n}: ${word}`);
  const bar = async (re) => { const t = await w.text('.plog__now'); ok(re.test(t), 'the bar says ' + re + ': ' + t.slice(0, 90)); };
  await w.event('Run by hand, dry run on'); await w.play(); await bar(/nothing is published, because dry run is on/); await w.answer(1); await w.done();
  await w.block('Publish to npm'); await w.add('Make a GitHub release'); await w.press('Show settings'); ok(/It never runs/.test(await w.text('[data-node-problems]') ?? ''), 'the yellow note');
  await w.choose('Tag', 'version in package.json'); ok(await w.count('[data-node-problems]') === 0, 'the note goes away'); await w.open();
  await w.play(); await w.done();
  await says('Make a GitHub release', 'skip'); await w.event('Push to the main branch'); await w.play(); await says('Publish to npm', 'ok'); await says('Make a GitHub release', 'ok'); await w.done();
  ok(/npm error/.test(await w.glow()), 'the first npm error line glows'); await w.answer(0); await w.done();

  // The test, one way through.
  // A wrong log is replaced after a check, so the logs come first.
  ok(await w.count('[data-lab-show]') === 0, 'nothing glows in the test');
  await w.block('Publish to npm', free); await w.add('Make a GitHub release', free); await w.choose('Tag', 'version in package.json', free);
  await w.press('Part 2', free);
  // The project of each log, a text of its error line, and the cause.
  const LOGS = [
    ['kite-string', 'You cannot publish over', 'This version is already on npm'], ['moon-phase', 'File already exists', 'This version is already on PyPI'],
    ['seed-box', 'already exists on crates.io index', 'This version is already on crates.io'], ['wind-mill', 'already exists', 'This version is already on Maven Central'],
    ['ink-pot', '(already exists)', 'The tag is already there'], ['sand-castle', 'You do not have permission to publish', 'This npm account may not publish the package'],
    ['bird-call', 'authentication failed', 'crates.io does not accept the token'], ['corner-shop', '(fetch first)', 'The branch has newer commits'],
    ['cloud-atlas', 'push declined due to repository rule violations', 'A rule for tags stops this push'],
  ];
  const n = await w.count('.lab-onelog'); ok(n === 3, 'three logs');
  for (let i = 0; i < n; i++) {
    const text = await p.eval(`document.querySelectorAll('.lab-onelog')[${i}].textContent`), log = LOGS.find(([t]) => text.includes(t)) ?? ['', '', ''];
    for (const [sel, t] of [['[role=radio]', log[1]], ['.lab-choices label', log[2]]]) {
      ok(!!t && await p.eval(`(()=>{const e=[...document.querySelectorAll('.lab-onelog')[${i}].querySelectorAll('${sel}')].find((x)=>x.textContent.includes(${JSON.stringify(t)})); e?.click(); return !!e})()`), `log ${i + 1}: ${t}`); await w.sleep(100);
    }
  }
  ok(/Passed\./.test(await w.check()) && /2 of 2 passed/.test(await w.text('.lab__cases')), 'the test passes');
});
