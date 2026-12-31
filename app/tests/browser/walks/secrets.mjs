import { walk } from '../walk.mjs';

await walk('secrets', async (w) => {
  // The mouse on Next step takes the caret out of the file first. The click of done() does not.
  const leave = () => w.p.eval(`document.activeElement.blur(); 1`);
  const { p, ok } = w, EXPR = '${{ secrets.UPLOAD_TOKEN }}', value = () => p.eval(`document.querySelector('.lab-file textarea').value`);
  const glows = async (text) => { const g = await w.glow(); ok(g?.includes(text), `the glow is on ${text}: ${g}`); };
  ok(await w.count('.bnode') === 2, 'two blocks');
  await w.block('Check out code'); await w.add('Run a command');
  ok(await p.eval(`(()=>{const [a,b]=['Check out code','Run a command'].map((t)=>[...document.querySelectorAll('.bnode')].find((x)=>x.querySelector('.bnode__title').textContent===t).getBoundingClientRect()); return b.y>a.y})()`), 'the new block is below');
  await w.press('Show settings'); ok(await p.eval(`[...document.querySelectorAll('.s-shell label')].find((l)=>l.textContent.trim()==='Command').control.value.length > 0`), 'there is a sample in Command');
  await w.write('Command', './upload.sh'); await w.done();
  const typed = /UPLOAD_TOKEN=\w+/.exec(await w.side())[0];
  await w.block('Run a command'); await w.write('Command', typed + ' ./upload.sh');
  await p.shot('walk-secrets-2-error');
  ok(/1 thing to fix/.test(await w.text('.p-head')), 'the bar says 1 thing to fix'); await p.clickSel('.p-head'); await w.sleep(200);
  ok(/password or token/i.test(await w.text('[data-problems]')), 'the error in the bar'); await p.shot('walk-secrets-2-bar'); await w.done();
  await glows('env:'); ok(/echo "\$UPLOAD_TOKEN"\n$/.test(await value()), 'the last line has echo'); await w.answer(1); await w.done();
  ok(/name: Changed/.test(await value()) && /base64/.test(await value()), 'a second step'); await w.answer(1); await w.done();
  ok((await value()).trimEnd().split('\n').at(-1).includes(EXPR), 'the secret is in the last line');
  await glows('- name: Upload'); await w.after('- name: Upload', `\n        env:\n          UPLOAD_TOKEN: ${EXPR}`); await leave(); await w.done();
  await glows('curl'); await w.replace(`Bearer ${EXPR}`, 'Bearer $UPLOAD_TOKEN'); await leave(); await w.done();
  await glows('runs-on:'); await w.answer(2); await w.done();

  // The test, one way through.
  const free = { free: true };
  ok(/\d of 5 are right/.test(await w.check()), 'the start of the test'); ok(await w.count('[data-lab-show]') === 0, 'nothing glows in the test');
  const text = await value(), cut = (from, to) => text.slice(text.indexOf(from), text.indexOf(to));
  await w.replace(cut('    env:\n', '    steps:'), '', free);
  await w.replace(cut('      - name: Show settings', '      - name: Upload'), '', free);
  await w.replace(/ +API_KEY: .*/.exec(text)[0], `          UPLOAD_TOKEN: ${EXPR}`, free);
  await w.replace(`Bearer ${EXPR}`, 'Bearer $UPLOAD_TOKEN', free);
  ok(/Passed\./.test(await w.check()) && /3 of 3 passed/.test(await w.text('.lab__cases')), 'the test passes');
});
