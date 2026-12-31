// A lab from the first step to a pass: the steps end by themselves, the check, hints, the answer,
// Start again. The blocks of the builder page are never touched.
import { readdirSync } from 'node:fs';
import { SITE, pageTest, sleep } from './lib.mjs';

const LABS = readdirSync(new URL('../../src/labs/defs', import.meta.url)).filter((f) => f !== 'index.ts').length;
const MINE = '{"layout":2,"nodes":[{"id":"n1","type":"start","x":0,"y":0,"props":{}}],"edges":[]}';
const START = JSON.stringify({ layout: 2, nodes: [['n0', 'start', { workflowName: 'Test', fileName: 'test.yml' }], ['n1', 'checkout', {}], ['n2', 'runCommand', { name: 'Run the tests', command: './run-tests.sh', isTest: true }]].map(([id, type, props], i) => ({ id, type, x: 0, y: i * 130, props })), edges: [['n0', 'n1'], ['n1', 'n2']].map(([from, to]) => ({ from, to })) });
await pageTest('labs', 'labs/events.html', async (p, ok) => {
  await p.eval(`localStorage.setItem('flowshelf-builder-v1', ${JSON.stringify(MINE)}); 1`);
  await p.goto(p.url);
  await p.until(`document.querySelectorAll('.bnode').length === 2`, 'the blocks of the first step', 15000);
  ok(await p.count('h1') === 1 && await p.count('main') === 1, 'one h1 and one main');
  await sleep(300); await p.shot('labs-learn');

  // Five blocks saved by an older form of this lab: the lab opens new.
  await p.eval(`(()=>{const five={layout:2,nodes:['start','checkout','setupNode','runCommand','runCommand'].map((type,i)=>({id:'n'+i,type,x:0,y:i*120,props:{}})),edges:[]};
    localStorage.setItem('flowshelf-labs-events-learn0-flowshelf-builder-v1', JSON.stringify(five));
    localStorage.setItem('flowshelf-labs-events-progress', JSON.stringify({done:[0,1],at:2})); return 1})()`);
  await p.goto(p.url);
  await p.until(`document.querySelectorAll('.bnode').length > 0`, 'the blocks after a change of the lab', 15000);
  ok(await p.count('.bnode') === 2 && /Step 1 of/.test(await p.text('.lab__side')), 'an old saved lab opens new');

  // Step 1 ends when the run is over: two presses of the arrow keys a second are enough here.
  await p.eval(`document.querySelector('[data-play]').click(); document.querySelector('[data-play]').focus(); 1`);
  for (let i = 0; i < 12 && !/Well done/.test(await p.text('.lab__side')); i++) await p.key('ArrowRight', 'ArrowRight', 39);
  ok(/This step is finished/.test(await p.text('.lab__side')), 'step 1 ends by itself');
  await p.press('Next step');
  await p.eval(`document.querySelectorAll('.lab-choices input')[0].click(); 1`); await sleep(100);
  ok(/Not this one/.test(await p.text('.lab__side')), 'a wrong pick');
  await p.eval(`document.querySelectorAll('.lab-choices input')[1].click(); 1`); await sleep(100);
  ok(/Yes\. Only/.test(await p.text('.lab__side')), 'a right pick');

  // The test: the same answer twice counts once.
  await p.press('Test'); await p.press('Check my answer');
  ok(await p.count('.lab__reqs .is-no') === 3, 'the start fails on three things ' + await p.count('.lab__reqs .is-no'));
  await p.press('Check my answer');
  ok(await p.count('.lab__reqs button') === 3, 'one hint for each');
  ok(/2 more cases that you cannot see\./.test(await p.text('.lab__cases')) && await p.count('.lab__cases .lab__hint') === 0, 'the hidden cases wait');
  await p.shot('labs-test');
  const change = async (name) => { await p.eval(`(()=>{const n=[...document.querySelectorAll('.bnode')].find((e)=>/Run tests/.test(e.textContent)); return 1})()`); await p.eval(`document.querySelector('[data-type="${name}"]').click(); 1`); await sleep(150); };
  await change('checkout'); await p.press('Check my answer'); await change('runCommand'); await p.press('Check my answer');
  await p.press('Show the answer'); await sleep(400);
  ok(/One right answer|one right answer/.test(await p.text('.lab__parts')) && await p.count('.bnode') === 3, 'the answer has its own blocks');
  await p.press('Back to my work');
  ok(await p.count('.bnode') > 3, 'the own work is still there');
  await p.press('Start again'); await p.press('Remove it'); await sleep(300);
  ok(await p.count('.bnode') === 3 && await p.count('.lab__reqs .is-no') === 0, 'Start again');
  // A pass on the list, a miss on a hidden case, then a pass.
  const answer = async (branches) => {
    await p.eval(`(()=>{const k='flowshelf-labs-events-test0-flowshelf-builder-v1',g=JSON.parse(localStorage.getItem(k)??'null')??${START},s=g.nodes.find((n)=>n.type==='start');Object.assign(s.props,{branches:'${branches}',onPR:true,onManual:true});localStorage.setItem(k,JSON.stringify(g)); return 1})()`);
    await p.goto(p.url); await p.until(`document.querySelector('.lab__cases')`, 'the test', 15000); await p.press('Check my answer');
  };
  await answer('**');
  ok(/0 of 2 passed/.test(await p.text('.lab__cases')) && await p.count('.lab__cases .lab__hint') === 1 && !/feature|dev/.test(await p.text('.lab__cases')), 'a missed case gives one hint, not its text');
  await p.eval(`document.querySelector('.lab__cases').scrollIntoView({block:'center'}); 1`); await p.shot('labs-hidden');
  await answer('main, dev');
  ok(/1 of 2 passed/.test(await p.text('.lab__cases')) && await p.count('.lab__cases .lab__hint') === 1 && !/feature|dev/.test(await p.text('.lab__cases')), 'then a hint for the next one');
  await answer('main');
  ok(/2 of 2 passed\.$/.test((await p.text('.lab__cases')).trim()) && /Passed\./.test(await p.text('.lab__result')), 'all cases pass');
  await p.eval(`document.querySelector('.lab__cases').scrollIntoView({block:'center'}); 1`); await p.shot('labs-hidden-pass');
  ok(await p.eval(`localStorage.getItem('flowshelf-builder-v1')`) === MINE, 'the blocks of the builder page are as before');
  ok(await p.eval(`Object.keys(localStorage).every((k)=>!k.startsWith('flowshelf-labs')||k.startsWith('flowshelf-labs-events-'))`), 'only the keys of this lab');
  for (const [w, h, t] of [[1366, 768, 'light'], [1024, 768, 'dark'], [390, 844, 'light']]) {
    await p.size(w, h); await p.theme(t); ok(await p.wide() <= 0, w + ' no sideways scroll'); await p.shot('labs-' + w);
    if (w < 1200) { await p.press('Work area'); await sleep(300); ok(await p.shown('[data-canvas]'), w + ' the canvas is there'); await p.shot('labs-work-' + w); await p.press('Task'); }
  }
  await p.size(1366, 768);
  await p.goto(SITE + '/labs.html'); await sleep(200);
  ok(await p.count('.labs__card') === LABS, LABS + ' labs in the list');
  ok(await p.eval(`[...document.querySelectorAll('.labs__card.is-locked')].every((e)=>!e.closest('a')&&!e.querySelector('a')&&/Coming soon/.test(e.textContent))`), 'a lab with a lock is no link'); await p.shot('labs-list');
});
