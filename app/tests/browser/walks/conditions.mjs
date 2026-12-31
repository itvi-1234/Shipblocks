import { walk } from '../walk.mjs';

await walk('conditions', async (w) => {
  const { p, ok } = w, free = { free: true };
  // The word on a block after Play.
  const says = async (title, word, n = 1) => ok(await p.eval(`(()=>{const e=[...document.querySelectorAll('.bnode')].filter((x)=>x.querySelector('.bnode__title').textContent===${JSON.stringify(title)})[${n - 1}]; return !!e&&e.classList.contains('is-play-${word}')})()`), `${title} ${n}: ${word}`);
  // The fold in the settings of a job. In a learn step it glows.
  const more = async (glow = true) => { await w.press('Show settings', { free: !glow }); if (glow) ok(/More job settings/.test(await w.glow()), 'More job settings glows'); const r = await p.rect('[data-job-settings] summary'); await p.click(r.cx, r.cy); await w.sleep(200); ok(await p.shown('[data-job-settings] input'), 'More job settings opens'); };
  await w.block('Check out code'); await more(); await w.write('Run only if', "github.event_name == 'push'");
  await w.event('Pull request'); await w.open(); await w.play(); await says('Check out code', 'skip'); await w.done();
  await w.event('Push to the main branch'); await w.play(); await says('Check out code', 'ok');
  await w.event('Run by hand'); await w.play(); await says('Check out code', 'skip'); await w.answer(1); await w.done();
  await w.press('Make tests fail'); await w.play(); await says('Run a command', 'fail'); await says('Run a command', 'skip', 2); await w.answer(2); await w.done();
  await w.block('Check out code', { n: 2 }); await more(); await w.write('Run only if', 'always()'); await w.open();
  await w.play(); await says('Run a command', 'fail'); await says('Run a command', 'ok', 2); await w.done();
  await w.block('Check out code', { n: 2 }); await w.write('Run only if', "startsWith(github.ref, 'refs/heads/main')");
  await w.press('Make tests fail'); ok(await w.count('.play-switch[aria-checked="false"]') === 1, 'the switch is off');
  await w.play(); await w.press('Preview'); ok(/Cannot tell if the job Clean up runs/.test(await w.text('.plog__list')), 'the log cannot tell'); await p.shot('walk-conditions-5-log'); await w.answer(1); await w.done();

  // The test, one way through.
  ok(/are right/.test(await w.check()), 'the start of the test'); ok(await w.count('[data-lab-show]') === 0, 'nothing glows in the test');
  await w.block('Check out code', { n: 2, free: true }); await more(false); await w.write('Run only if', "github.event_name == 'push'", free);
  await w.press('Close settings', free);
  await w.block('Check out code', { n: 3, free: true }); await more(false); await w.write('Run only if', 'always()', free);
  ok(/Passed\./.test(await w.check()) && /3 of 3 passed/.test(await w.text('.lab__cases')), 'the test passes');
});
