// Files changed by hand: what is kept, what undo does, and what is asked before a copy.
import assert from 'node:assert/strict';
import * as Y from 'yaml';
import { makeBuilder } from '../core/guide-files.ts';
import { test } from '../harness.ts';
import { readWorkflow } from '../../src/check/parse.ts';
import { toBlocks } from '../../src/check/to-graph.ts';
import { copyProblems, copyTitle } from '../../src/builder/ui/copy-check.ts';
import { checkEdit } from '../../src/builder/ui/edit-check.ts';
import { readEdits, withEdits } from '../../src/builder/ui/edits.ts';
import { createStore, STORE_KEY } from '../../src/builder/ui/store.ts';

const B = makeBuilder();
function memory() {
  const kept = new Map<string, string>();
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } };
}
function open(template = 'testNpm', storage = memory()) {
  const s = createStore(B, storage);
  if (template) s.actions.loadTemplate(template);
  const files = () => withEdits(s.getState().result, s.getState().edits).files, main = () => files().find((f) => f.main)!;
  return { s, storage, files, main };
}

test('an edit takes the place of the file, and the blocks stay', () => {
  const { s, main } = open(), graph = s.getState().graph, was = main().text;
  assert.equal(main().edited, undefined);
  s.actions.editFile('main', was + '# mine\n');
  assert.equal(main().text, was + '# mine\n');
  assert.equal(main().edited, true);
  assert.equal(s.getState().graph, graph);
  assert.equal(s.getState().result.files.find((f) => f.main)!.text, was);
  // Typed back to what it was: no edit is left.
  s.actions.editFile('main', was);
  assert.deepEqual(s.getState().edits, {});
});

test('an edit is saved in the browser and read again', () => {
  const { s, storage, main } = open();
  s.actions.editFile('main', 'name: mine\n');
  const again = open('', storage);
  assert.equal(again.main().text, 'name: mine\n');
  s.actions.dropEdit('main');
  assert.notEqual(main().text, 'name: mine\n');
  assert.ok(!('edits' in JSON.parse(storage.getItem(STORE_KEY)!)));
  assert.deepEqual(readEdits({ a: { text: 'x' }, b: null, c: { text: 1, base: '' }, d: { text: 'x', base: 'y' } }), { d: { text: 'x', base: 'y' } });
  assert.deepEqual(readEdits([1]), {});
});

test('undo and redo go over edits, and typing is one step', () => {
  const { s, main } = open(), was = main().text;
  s.actions.editFile('main', 'a\n');
  s.actions.editFile('main', 'ab\n');
  s.actions.undo();
  assert.equal(main().text, was);
  s.actions.redo();
  assert.equal(main().text, 'ab\n');
  s.actions.dropEdit('main');
  s.actions.undo();
  assert.equal(main().text, 'ab\n');
});

test('other blocks take the edits away, and undo brings them back', () => {
  const { s, main } = open();
  s.actions.editFile('main', 'a\n');
  s.actions.loadTemplate('testNpm');
  assert.deepEqual(s.getState().edits, {});
  s.actions.undo();
  assert.equal(main().text, 'a\n');
});

test('a change of the blocks keeps the edit and its old base; looked up versions move the base', () => {
  const { s, main } = open(), start = s.getState().graph.nodes.find((n) => n.type === 'start')!.id, old = main().text;
  s.actions.editFile('main', 'a\n');
  s.actions.setProps(start, { workflowName: 'Other name' });
  assert.equal(main().text, 'a\n');
  assert.equal(s.getState().edits.main!.base, old);
  assert.notEqual(s.getState().result.files.find((f) => f.main)!.text, old);
  s.actions.undo();
  s.actions.setPins({ [s.getState().graph.nodes.find((n) => n.type === 'checkout')!.id]: {} });
  assert.equal(s.getState().edits.main!.base, s.getState().result.files.find((f) => f.main)!.text);
});

test('blocks made from the edited workflow keep the edits of the other files', () => {
  const key = Object.keys(B.TEMPLATES).find((k) => B.compile(B.fromTemplate(k)).files.some((f) => !f.main && !f.into))!;
  const { s, files, main } = open(key), other = files().find((f) => !f.main && !f.into)!.path;
  s.actions.editFile(other, 'x\n');
  s.actions.editFile('main', main().text.replace(/^name: .*$/m, 'name: By hand'));
  const made = toBlocks(Y, readWorkflow(Y, main().text), B, main().path.split('/').pop());
  assert.ok(made.graph);
  const mine = main().text;
  s.actions.showFile(mine, made.graph, made.lost.length);
  assert.deepEqual(Object.keys(s.getState().edits).sort(), [other, 'main'].sort());
  assert.equal(main().text, mine, 'the text of the user stays');
  assert.equal(s.getState().edits.main!.shown, made.lost.length);
  // The blocks are a picture of it until one of them changes.
  const text = () => s.getState().result.files.find((f) => f.main)!.text;
  assert.equal(s.getState().edits.main!.base, text());
  s.actions.dropEdit('main');
  assert.match(main().text, /^name: '?By hand'?$/m);
});

test('a copy asks when an edited file is broken, holds a secret or was not checked', async () => {
  const { s, files, main } = open(), look = async (text: string) => {
    s.actions.editFile('main', text);
    s.actions.setCheck('main', main().text, await checkEdit(main(), s.getState().edits.main!.base));
    return copyProblems(s.getState().result, main(), s.getState().checks);
  };
  const was = main().text;
  assert.deepEqual(await look(was + '# mine\n'), []);
  s.actions.editFile('main', was + '# more\n');
  assert.match(copyProblems(s.getState().result, main(), s.getState().checks)[0]!.text, /not checked/);
  assert.match((await look(was + '  bad: [\n'))[0]!.text, /^Line \d+: /);
  const secret = await look(was.replace(/^jobs:/m, 'env:\n  NPM_TOKEN: npm_' + 'a1B2'.repeat(9) + '\njobs:'));
  assert.equal(copyTitle(secret), 'This file may hold a secret');
  assert.ok(!secret.some((p) => p.text.includes('a1B2')), 'the secret itself is not shown');
  assert.ok(files().length);
});

test('a token typed into a helper file is found; its own text gives nothing', async () => {
  for (const key of Object.keys(B.TEMPLATES)) {
    for (const f of B.compile(B.fromTemplate(key)).files) {
      assert.deepEqual(await checkEdit({ ...f, text: f.text + '\n', edited: true }, f.text), [], key + ' ' + f.path);
      if (f.path.startsWith('.github/workflows/')) continue;
      const found = await checkEdit({ ...f, text: f.text + 'TOKEN = "ghp_' + 'a1B2'.repeat(9) + '"\n', edited: true }, f.text);
      assert.deepEqual(found.map((p) => p.code), ['secret'], f.path);
    }
  }
});

test('a file can be pasted when the blocks make none', () => {
  const { s, storage, files, main } = open('');
  s.newFlow();
  s.actions.editFile('main', 'name: Mine\n');
  assert.equal(main().text, 'name: Mine\n');
  assert.equal(open('', storage).main().text, 'name: Mine\n');
  s.actions.editFile('main', '');
  assert.deepEqual(s.getState().edits, {});
  // Also with blocks that make no file at all.
  s.actions.removeNode(s.getState().graph.nodes[0]!.id);
});

test('a new workflow keeps the old one, and each opens as it was left', () => {
  const { s, storage, main } = open(), first = main().text;
  s.actions.editFile('main', first + '# one\n');
  s.newFlow();
  assert.deepEqual(s.getState().graph.nodes.map((n) => n.type), ['start']);
  assert.equal(s.getState().canUndo, false);
  assert.deepEqual(s.flows().map((f) => f.name), ['New workflow', 'Publish to npm']);
  s.actions.editFile('main', 'name: "Two" # mine\n');
  s.openFlow(s.flows()[1]!.id);
  assert.equal(main().text, first + '# one\n');
  assert.equal(s.getState().canUndo, false, 'undo does not go into the other workflow');
  assert.deepEqual(s.flows().map((f) => f.name), ['Publish to npm', 'Two']);
  // After a reload the open one is still known, so it is not kept twice.
  const again = open('', storage);
  assert.deepEqual(again.s.flows(), s.flows());
  again.s.openFlow(again.s.flows()[1]!.id);
  assert.equal(again.main().text, 'name: "Two" # mine\n');
  assert.equal(again.s.flows().length, 2);
  again.s.deleteFlow(again.s.flows()[1]!.id);
  assert.deepEqual(again.s.flows().map((f) => f.name), ['Two']);
});

test('an empty page is not kept, and equal names get a number', () => {
  const { s } = open();
  s.newFlow(); s.newFlow();
  assert.equal(s.flows().length, 2);
  s.actions.loadTemplate('testNpm');
  s.newFlow();
  assert.deepEqual(s.flows().map((f) => f.name), ['New workflow', 'Publish to npm', 'Publish to npm (2)']);
});

test('without room in the browser the open workflow stays', () => {
  const store = memory();
  const { s } = open('testNpm', { ...store, setItem: (k, v) => { if (k !== STORE_KEY) throw new Error('full'); store.setItem(k, v); } });
  const { graph } = s.getState();
  s.newFlow();
  assert.equal(s.getState().graph, graph);
  assert.match(s.getState().toast!.text, /could not save/);
});
