import { walk } from '../walk.mjs';

await walk('attest', async (w) => {
  const { p, ok } = w, free = { free: true };
  const field = (label) => p.eval(`[...document.querySelectorAll('.s-shell label')].find((l)=>l.textContent.trim()==='${label}')?.control.value`);
  await w.block('Check out code'); await w.add('Save files'); await w.write('Name', 'guide'); await w.open(); await w.write('Files or folder', 'guide.pdf'); await w.done();
  await w.block('Save files'); await w.add('Sign saved files'); await p.settings(); ok(await field('Name of the saved files') === 'guide', 'the new block has the name guide'); await w.done();
  await w.block('Sign saved files'); await w.press('Show settings'); ok(/which repo, commit and workflow made your files.*gh attestation verify/.test(await w.text('.s-about')), 'the block says what it does'); await w.answer(0); await w.done();
  await w.block('Sign saved files'); await w.add('Make a GitHub release'); await w.open(); await w.write('Add these saved files', 'guide'); await w.done();
  await w.answer(2); await w.done();

  // The test, one way through.
  ok(/are right/.test(await w.check()), 'the start of the test'); ok(await w.count('[data-lab-show]') === 0, 'nothing glows in the test');
  await w.block('Save files', free); await w.add('Sign saved files', free); await p.settings(); ok(await field('Name of the saved files') === 'package', 'the sign block has the name package');
  // The last block is below the canvas now.
  await w.press('Close settings', free); await p.clickSel('[data-fit]'); await w.sleep(200);
  await w.block('Make a GitHub release', free); await w.write('Add these saved files', 'package', free);
  ok(/Passed\./.test(await w.check()) && /3 of 3 passed/.test(await w.text('.lab__cases')), 'the test passes');
});
