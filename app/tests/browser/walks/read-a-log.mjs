import { walk } from '../walk.mjs';

// For each project of the test: a line of the error, and its cause.
const ERRORS = {
  'paper-boat': ['package.json and package-lock.json are in sync', 'package-lock.json does not match package.json'], 'slow-train': ['can only install with an existing package-lock.json', 'There is no package-lock.json'],
  'garden-plan': ['Missing script: "bundle"', 'package.json has no such script'], 'tea-timer': ['unable to resolve dependency tree', 'Two packages need different versions'], 'snow-report': ['code ECONNRESET', 'npm lost the connection'],
  'stone-path': ['Unable to resolve action', 'GitHub cannot find this action or version'], 'lamp-post': ["Can't find 'action.yml'", 'There is no action in this folder'], 'river-clock': ['Invalid workflow file', 'The workflow file has a mistake'],
  'big-puzzle': [' Killed ', 'The step was stopped, most likely out of memory'], 'photo-wall': ['no space left on device', 'The runner disk is full'], 'chess-club': ['has timed out after', 'The job took too long'], 'book-swap': ['Resource not accessible by integration', 'The workflow token may not do this'],
};

await walk('read-a-log', async (w) => {
  const { p, ok } = w, lines = () => p.eval(`[...document.querySelectorAll('.lab-log__line')].map((e)=>e.lastChild.textContent)`);
  const inView = () => p.eval(`(()=>{const e=document.querySelector('[data-lab-show]')?.getBoundingClientRect(), b=document.querySelector('.lab-log').getBoundingClientRect(); return !!e&&e.top>=b.top-1&&e.bottom<=b.bottom+1})()`);
  let l = await lines();
  ok(/Cleaning up/.test(await w.glow()) && /lock file is not found/.test(l.at(-3)) && /package-lock\.json/.test(l.at(-3)), 'above the last two lines is the line that says it'); await w.answer(2); await w.done();
  l = await lines(); ok(/0 errors, 1 warning/.test(await w.glow()) && await inView() && l.some((x) => /TS2322/.test(x)) && l.some((x) => /exit code 2/.test(x)), 'the warning, the error and the exit code'); await w.answer(0); await w.done();
  l = await lines(); const k = l.findIndex((x) => /Killed/.test(x));
  ok(/Killed/.test(await w.glow()) && await inView() && /exit code 137/.test(l[k + 1]) && l.slice(0, k).filter((x) => /✔/.test(x)).length === 3, 'Killed, then 137, after three tests that passed'); await w.answer(2); await w.done();
  l = await lines(); const jobs = l.flatMap((x, i) => (/Complete job name/.test(x) ? [i] : [])), first = l.findIndex((x) => x.startsWith('npm error'));
  ok(jobs.length === 2 && /build/.test(await w.glow()) && await inView() && first > jobs[0] && first < jobs[1], 'two jobs, and npm error in the first one');
  ok(/deploy/.test(l[jobs[1]]) && /Unable to download/.test(l.at(-2)) && /site/.test(l.at(-2)), 'the error of deploy is above the last line'); await w.answer(1); await w.done();

  // The test: read each log, click the line, choose the cause.
  ok(/0 of 5 are right/.test(await w.check()), 'the start of the test'); ok(await w.count('[data-lab-show]') === 0, 'nothing glows in the test');
  ok(await w.count('.lab-onelog') === 5, 'five logs');
  for (const n of [0, 1, 2, 3, 4]) {
    const box = `document.querySelectorAll('.lab-onelog')[${n}]`, log = await p.eval(`${box}.querySelector('.lab-log').textContent`), [line, cause] = ERRORS[Object.keys(ERRORS).find((k) => log.includes(k))];
    await p.eval(`[...${box}.querySelectorAll('.lab-log__line')].find((e)=>e.textContent.includes(${JSON.stringify(line)})).click(); 1`);
    await p.eval(`[...${box}.querySelectorAll('label')].find((e)=>e.textContent===${JSON.stringify(cause)}).querySelector('input').click(); 1`);
  }
  await w.sleep(200); ok(/Picked: line \d+/.test(await w.text('.lab-onelog')), 'the page says which line is picked');
  ok(/Passed\./.test(await w.check()), 'the test passes');
});
