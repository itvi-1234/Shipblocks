// My workflows: a new one, a pasted file, and going back to an old one.
import { LOOKS, builderTest, sleep } from './lib.mjs';

const BOX = '[data-file-edit]';
const step = (n) => `      - name: Step ${n}\n        run: echo ${n}\n`;
const job = (n, needs) => `  job${n}:\n${needs}    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n${step(1)}${step(2)}`;
const FILE = 'name: Pasted one\non:\n  push:\n    branches: [main]\njobs:\n' + job(1, '') + job(2, '    needs: job1\n') + '      - name: Only sometimes\n        if: github.actor == \'me\'\n        run: echo hi\n# the end\n';
for (const [width, height, theme] of LOOKS) {
  await builderTest('flows-' + width, async (p, ok) => {
    await p.theme(theme);
    const phone = width < 900, shot = (what) => p.shot(`flows-${what}-${width}-${theme}`);
    const value = () => p.eval(`document.querySelector('${BOX}')?.value ?? null`), menu = async () => { await p.clickSel('[data-popup="templates"]'); await sleep(150); };
    // As a real paste: the event, then the text.
    const paste = (text) => p.eval(`(()=>{const e=document.querySelector('${BOX}'); e.focus(); e.select(); e.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true})); return document.execCommand('insertText',false,${JSON.stringify(text)})})()`);
    const old = (await p.saved()).nodes.length;

    await menu(); await shot('menu');
    ok(await p.count('[data-flow]') === 0, 'only the open workflow at first');
    await p.clickSel('[data-flow-new]'); await sleep(200);
    ok((await p.saved()).nodes.map((n) => n.type).join() === 'start' && await value() === '', 'New workflow: an empty page with a place to paste');
    await shot('new');
    await menu();
    ok(await p.count('[data-flow]') === 1, 'the old one is kept');
    await p.clickSel('[data-flow-paste]'); await sleep(250);
    ok(await p.eval(`document.activeElement?.matches('${BOX}')`) && await p.shown(BOX), 'Paste a file: the caret is in the empty file');
    ok(await paste(FILE), 'the file is pasted');
    await p.until(`document.querySelector('[data-edit-what]')`, 'the blocks of the file', 8000); await sleep(200);
    const now = await p.saved();
    ok(now.nodes.length === 7 && now.nodes[0].props.workflowName === 'Pasted one', 'its blocks are on the canvas: ' + now.nodes.length);
    ok(await value() === FILE, 'the text is as it was pasted');
    ok(/1 part of it does not fit/.test(await p.text('[data-edit-note]')), 'it says what is not in the blocks: ' + await p.text('[data-edit-note] p'));
    await p.clickSel('[data-edit-what]'); await p.until(`document.querySelector('[data-edit-fit] li')`, 'the list', 8000);
    ok(/Only sometimes/.test(await p.text('[data-edit-fit]')), 'the list names the part');
    await shot('pasted');
    if (phone) { await p.clickSel('#btab-canvas'); await sleep(150); }
    ok(await p.count('.bnode') === 7, 'the blocks are drawn');
    await shot('canvas');

    // Another file over it: the picture follows.
    if (phone) { await p.clickSel('#btab-yaml'); await sleep(100); }
    await paste(FILE.replace('Pasted one', 'Pasted two').replace(/  job2:[^]*/, ''));
    await p.until(`JSON.parse(localStorage.getItem('flowshelf-builder-v1')).nodes.length === 4`, 'the blocks of the second file', 8000);
    ok(true, 'a second paste makes new blocks');

    // Back to the first one, also after a reload.
    await p.goto(p.url); await p.until(`document.querySelectorAll('.bnode').length === 4`, 'the pasted one after a reload'); await p.theme(theme);
    await menu(); await shot('list');
    ok(/Pasted two/.test(await p.text('.bflows__now')), 'the open one is named');
    await p.clickSel('[data-flow]'); await sleep(250);
    ok((await p.saved()).nodes.length === old && !(await p.saved()).edits, 'the first workflow is back as it was');
    await menu();
    ok(/Pasted two/.test(await p.text('[data-flow]')), 'the pasted one is in the list');
    await p.clickSel('[data-flow-delete]'); await sleep(100); await p.clickSel('[data-ask-ok]'); await sleep(150);
    await menu();
    ok(await p.count('[data-flow]') === 0, 'Delete takes it out after a question');
    ok(await p.wide() <= 0, 'nothing is wider than the page');
  }, { width, height });
}
