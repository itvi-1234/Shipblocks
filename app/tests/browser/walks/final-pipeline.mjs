import { walk } from '../walk.mjs';

// No steps here: the whole workflow, built from only Start as the task says.
await walk('final-pipeline', async (w) => {
  const { p, ok } = w, free = { free: true }, second = { free: true, n: 2 };
  const see = async () => { await w.empty(free); await p.clickSel('[data-fit]'); await w.sleep(200); };
  const join = async (from, to, b = 1) => { await see(); await w.circle(from, free); await w.block(to, { free: true, n: b }); await see(); };
  ok(await w.count('.bnode') === 1 && /are right/.test(await w.check()), 'only Start');
  await w.block('Start', free); await w.tick('On a pull request', free);
  for (const b of ['Check out code', 'Set up Node.js', 'Install npm packages', 'Run tests']) await w.add(b, free);
  await see(); await w.block('Check out code', free); await w.add('Run on many versions', free); await w.write('Versions', '24, 26', free);
  await w.add('Database for tests', free);
  await see(); await w.add('Check out code', free); await join('Start', 'Check out code', 2); await w.block('Check out code', second);
  for (const b of ['Set up Node.js', 'Install npm packages', 'Check code']) await w.add(b, free);
  await see(); await w.block('Run tests', free); await w.add('Publish to npm', free); await join('Check code', 'Publish to npm');
  await w.block('Publish to npm', free); await w.add('Make a GitHub release', free); await w.choose('Tag', 'version in package.json', free);
  await w.add('Tell me when it fails', free); await w.add('Dependabot file', free);
  const said = await w.check(); await see(); await p.shot('walk-final-pipeline-end');
  ok(/Passed\./.test(said), 'the test passes: ' + said + ' ' + await w.text('.lab__reqs') + await w.text('.lab__cases'));
});
