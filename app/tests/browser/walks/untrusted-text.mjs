import { walk } from '../walk.mjs';

await walk('untrusted-text', async (w) => {
  // The mouse on Next step takes the caret out of the file first. The click of done() does not.
  const leave = () => w.p.eval(`document.activeElement.blur(); 1`);
  const { p, ok } = w, TITLE = '${{ github.event.issue.title }}', value = () => p.eval(`document.querySelector('.lab-file textarea').value`), found = () => w.text('.lab-file__found');
  const glows = async (text) => { const g = await w.glow(); ok(g?.includes(text), `the glow is on ${text}: ${g}`); };
  await glows('echo'); ok(/on: issues/.test(await value()) && (await value()).trimEnd().endsWith(`echo "${TITLE}"`), 'the last line prints the title'); await w.answer(2); await w.done();
  ok(/What the checker says/.test(await found()) && await w.count('.lab-file__found li') === 1, 'one problem below the file');
  await glows('echo'); await w.replace(`"${TITLE}"`, `'${TITLE}'`); ok(await w.count('.lab-file__found li') === 1, 'the problem is still there'); await leave(); await w.done();
  await w.answer(0); await w.done();
  await glows('- name: Show the title'); await w.after('- name: Show the title', `\n        env:\n          TITLE: ${TITLE}`); await leave(); await w.done();
  await glows('echo'); await w.replace(`echo '${TITLE}'`, 'echo "$TITLE"'); ok(!await w.count('.lab-file__found li') && /finds nothing/.test(await found()), 'the problem goes away'); await leave(); await w.done();
  await w.answer(1); await w.done();

  // The test, one way through.
  const free = { free: true };
  ok(/\d of 5 are right/.test(await w.check()), 'the start of the test'); ok(await w.count('[data-lab-show]') === 0, 'nothing glows in the test');
  await w.after('- name: Write the summary', `\n        env:\n          TITLE: ${TITLE}`, free); await w.after('NUMBER:', `\n          TITLE: ${TITLE}`, free);
  await w.replace(`New issue: ${TITLE}`, 'New issue: $TITLE', free); await w.replace(`thanks for: ${TITLE}`, 'thanks for: $TITLE', free);
  ok(/Passed\./.test(await w.check()) && /2 of 2 passed/.test(await w.text('.lab__cases')), 'the test passes');
});
