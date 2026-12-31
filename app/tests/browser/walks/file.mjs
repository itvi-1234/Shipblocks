import { walk } from '../walk.mjs';

await walk('file', async (w) => {
  const { p, ok } = w, found = () => w.text('.lab-file__found');
  // The caret goes to the start of the line with this text.
  const start = (find) => p.eval(`(()=>{const e=document.querySelector('.lab-file textarea'),i=e.value.indexOf(${JSON.stringify(find)}); e.focus(); const k=e.value.lastIndexOf('\\n',i)+1; e.setSelectionRange(k,k); return 1})()`);
  ok(/^name: Test/.test(await w.glow()), 'the first line glows'); await w.replace('Test', 'Hello'); await w.done();
  ok(await w.glow() === 'on: push', 'the second line glows: ' + await w.glow()); await w.answer(1); await w.done();
  await w.answer(1); await w.done();
  ok(/runs-on/.test(await w.glow()), 'runs-on glows'); await w.answer(0); await w.done();
  await start('runs-on'); for (let i = 0; i < 2; i++) await p.key('Delete', 'Delete', 46);
  ok(/cannot be read/.test(await found()) && /Line 5/.test(await found()) && /spaces/.test(await found()), 'the checker names the line: ' + await found()); await w.done();
  await start('runs-on'); await p.type('  '); ok(!/cannot be read/.test(await found()), 'the checker can read it'); await w.done();
  await w.after('run-tests.sh', '\n      - run: echo Done'); await w.done();
  await w.answer(1); await w.done();

  const free = { free: true };
  ok(/0 of 3 are right/.test(await w.check()), 'the start of the test: ' + await w.text('.lab__result'));
  await start('runs-on'); await p.type('  '); await w.replace('        run:', '      - run:', free); await w.after('run-tests.sh', '\n      - run: ./say-done.sh', free);
  ok(/Passed\./.test(await w.check()) && /2 of 2 passed/.test(await w.text('.lab__cases')), 'the test passes');
});
