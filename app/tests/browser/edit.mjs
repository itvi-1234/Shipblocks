// Changing a file by hand in the files panel.
import { LOOKS, builderTest, sleep } from './lib.mjs';

const BOX = '[data-file-edit]';
for (const [width, height, theme] of LOOKS) {
  await builderTest('edit-' + width, async (p, ok) => {
    await p.theme(theme);
    const phone = width < 900, shot = (what) => p.shot(`edit-${what}-${width}-${theme}`);
    const value = () => p.eval(`document.querySelector('${BOX}')?.value ?? ''`);
    const shown = () => p.eval(`[...document.querySelectorAll('#yaml-code .y-line')].map((l) => l.textContent).join('')`);
    // Types at the start of line n.
    const at = (n) => p.eval(`(()=>{const e=document.querySelector('${BOX}'); const i=e.value.split('\\n').slice(0,${n}-1).join('\\n').length+(${n}>1?1:0); e.focus(); e.setSelectionRange(i,i); return 1;})()`);
    if (phone) await p.eval(`[...document.querySelectorAll('[role=tab]')].find((b)=>/yaml|file/i.test(b.textContent)).click(); 1`);
    await sleep(200);
    const before = await shown(), blocks = (await p.saved()).nodes.length;
    await p.clickSel('[data-edit]');
    ok(await p.eval(`document.activeElement?.matches('${BOX}')`), 'Edit opens the text, ready to type');
    ok((await value()).trimEnd() === before.trimEnd(), 'it holds the whole file');
    ok(!(await p.count('[data-edit-note]')), 'nothing is said before a change');
    const fits = await p.eval(`(()=>{const t=document.querySelector('${BOX}'), u=t.previousElementSibling; return [t.scrollWidth, Math.max(t.clientWidth,u.scrollWidth), t.scrollHeight, u.offsetHeight].join()})()`);
    const [tw, uw, th, uh] = fits.split(',').map(Number);
    // The space at the right end is not in the width of a text box.
    ok(Math.abs(tw - uw) <= 16 && Math.abs(th - uh) <= 2, 'the colored text lies under the typed one: ' + fits);

    // The name of the workflow.
    const line = (await value()).split('\n').findIndex((l) => l.startsWith('name:')) + 1;
    await at(line); await p.type('# mine\n'); await sleep(100);
    ok((await value()).split('\n')[line - 1] === '# mine', 'typing changes the file');
    ok(await p.shown('[data-edit-note]') && await p.count('.y-mark') <= 1, 'the page says that the file was changed');
    await shot('note');

    // Enter keeps the indent.
    const inside = (await value()).split('\n').findIndex((l) => /^ {4}\S/.test(l)) + 1;
    await p.eval(`(()=>{const e=document.querySelector('${BOX}'); const i=e.value.split('\\n').slice(0,${inside}).join('\\n').length; e.setSelectionRange(i,i); return 1;})()`);
    await p.key('Enter', 'Enter', 13); await sleep(80); await p.type('# deep'); await sleep(80);
    ok((await value()).split('\n')[inside] === '    # deep', 'Enter keeps the indent: ' + JSON.stringify((await value()).split('\n')[inside]));

    // Done shows the changed file, and a reload keeps it.
    await p.key('Escape', 'Escape', 27); await sleep(100);
    ok(!(await p.count(BOX)) && (await shown()).includes('# deep'), 'Escape ends the editing and keeps the change');
    ok((await p.saved()).edits?.main?.text.includes('# deep') && (await p.saved()).nodes.length === blocks, 'it is saved, the blocks are the same');

    // A broken file says so, and a copy asks.
    await p.clickSel('[data-edit]');
    await at(1); await p.type('bad: [\n');
    await p.until(`document.querySelector('.y-mine__bad')`, 'the problem', 8000);
    ok(/^Line \d+/.test(await p.text('.y-mine__bad')), 'a broken file is told: ' + await p.text('.y-mine__bad'));
    ok(/Fix the file you changed/.test(await p.text('[data-problems]')), 'the bar below does not call it ready');
    ok(await p.eval(`document.querySelector('[data-edit-blocks]').disabled`), 'no blocks from a broken file');
    await shot('broken');
    await p.eval(`document.querySelector('.y-bar [aria-label^="Copy"]').click(); 1`); await sleep(150);
    ok(await p.count('[data-before-copy]') === 1, 'a copy asks first');
    await p.clickSel('[data-copy-fix]'); await sleep(100);
    await p.eval(`document.querySelector('.y-mine__bad button').click(); 1`); await sleep(100);
    ok(await p.eval(`(()=>{const e=document.querySelector('${BOX}'); return document.activeElement===e && e.selectionEnd>e.selectionStart})()`), 'its line is selected on a click');
    await p.eval(`(()=>{const e=document.querySelector('${BOX}'); e.setSelectionRange(0,7); document.execCommand('delete'); return 1;})()`);
    await p.until(`!document.querySelector('.y-mine__bad') && !document.querySelector('[data-edit-blocks]').disabled`, 'the file is good again', 8000);

    // Blocks from the file.
    const named = await value();
    const n = named.split('\n').findIndex((l) => l.startsWith('name:'));
    await p.eval(`(()=>{const e=document.querySelector('${BOX}'); const all=e.value.split('\\n'); const i=all.slice(0,${n}).join('\\n').length+1; e.setSelectionRange(i,i+all[${n}].length); document.execCommand('insertText',false,'name: By hand'); return 1;})()`);
    await sleep(700);
    await p.clickSel('[data-edit-blocks]');
    await p.until(`document.querySelector('[data-edit-what]')`, 'the blocks', 8000); await sleep(200);
    ok(/This is your own file/.test(await p.text('[data-edit-note]')) && (await value()).includes('# deep'), 'the blocks are made, the text stays: ' + await p.text('[data-edit-note] p'));
    ok((await p.saved()).nodes.find((x) => x.type === 'start').props.workflowName === 'By hand', 'the new name is in the Start block');
    await p.clickSel('[data-edit-what]');
    await p.until(`document.querySelector('[data-edit-fit] li')`, 'the list of differences', 8000);
    await shot('fit');
    await p.clickSel('[data-edit-drop]'); await sleep(150);
    ok(!(await p.saved()).edits && /By hand/.test(await value()) && !(await value()).includes('# deep'), 'the file of the blocks takes over on a click');

    // Back to the text of the blocks.
    if (!(await p.count(BOX))) await p.clickSel('[data-edit]');
    await at(1); await p.type('# x\n'); await sleep(100);
    await p.clickSel('[data-edit-drop]'); await sleep(100);
    ok(!(await p.count('[data-edit-note]')) && !(await value()).startsWith('# x'), 'Remove my changes brings the old text back');
    ok(await p.eval('document.documentElement.scrollWidth <= innerWidth'), 'nothing is wider than the page');
  }, { width, height });
}
