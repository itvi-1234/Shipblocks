// Every lab opens, each learn step shows something, and the starting point of the test does not
// pass. LABS=events,jobs: only these. SHOTS=1: pictures of the first step and of the test.
import { readdirSync } from 'node:fs';
import { SITE, pageTest, sleep } from './lib.mjs';

const ids = process.env.LABS?.split(',') ?? readdirSync(new URL('../../src/labs/defs', import.meta.url)).filter((f) => f !== 'index.ts').map((f) => f.replace('.ts', ''));
await pageTest('labs-all-' + ids[0], 'labs.html', async (p, ok) => {
  for (const id of ids) {
    await p.goto(SITE + '/labs/' + id + '.html');
    await p.until(`document.querySelector('.lab__do')`, id, 15000); await sleep(250);
    if (process.env.SHOTS) await p.shot('lab-' + id + '-learn');
    let steps = 0, empty = '';
    for (; steps < 20 && !await p.count('.lab__task'); steps++) {
      if (!await p.eval(`document.querySelector('.lab__area').children.length > 0`)) empty += ' ' + (steps + 1);
      await p.eval(`document.querySelector('.lab__do button:last-child').click(); 1`); await sleep(120);
    }
    await p.press('Check my answer');
    // A log without an answer stays. A wrong one goes.
    const logs = await p.count('.lab-onelog') || (await p.count('.lab__parts button') > 1 ? (await p.press('Part 2'), await p.count('.lab-onelog')) : 0);
    if (logs) {
      for (let i = 0; i < logs; i++) for (const sel of ['[role=radio]', 'fieldset input']) { await p.eval(`document.querySelectorAll('.lab-onelog')[${i}].querySelector('${sel}').click(); 1`); await sleep(60); }
      const was = await p.text('.lab-scroll');
      await p.press('Check my answer');
      ok(await p.text('.lab-scroll') !== was && /replaced/.test(await p.text('.lab__result')), id + ' replaces the wrong logs');
    }
    const said = await p.text('.lab__result');
    ok(!empty && await p.count('.lab__reqs li') > 0 && /\d+ of \d+ are right/.test(said), `${id}: ${steps} steps, "${said}"${empty && ' empty steps:' + empty}`);
    if (process.env.SHOTS) await p.shot('lab-' + id + '-test');
  }
});
