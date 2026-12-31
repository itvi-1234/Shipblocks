import { blocks, pinOf, uses } from '../env.ts';
import { all, clean, no, PASS, validFile, when } from '../checks.ts';
import { jobsIn, lineOf, lost, stepsIn } from '../file-checks.ts';
import { actionOf, readUses } from '../../check/parse.ts';
import type { Step } from '../../check/parse.ts';
import type { Env, FileCase, Lab, Line } from '../types.ts';

const CO = 'actions/checkout', NODE = 'actions/setup-node', SAVE = 'actions/upload-artifact', ACTIONS = [CO, NODE, SAVE];
const STEPS = [CO, NODE, 'npm test', SAVE], ENTRY = 'github-actions';
// The comment behind uses: on the same line. It is only in the text, not in the parsed file.
function commentOf(c: FileCase, s: Step): string {
  const wf = c.report.workflow;
  return /\s#\s*(.*)$/.exec(wf.text.slice(s.uses!.to, wf.lineEnd(s.uses!.to)))?.[1]?.trim() ?? '';
}
// what: the commit ids, or the comments with the version.
function onCard(c: FileCase, what: 'id' | 'comment'): Line {
  for (const repo of ACTIONS) {
    const steps = stepsIn(c).filter((s) => actionOf(s) === repo), pin = pinOf(c.env, repo);
    if (!steps.length) return no(`No step uses \`${repo}\`.`);
    for (const s of steps) {
      const u = readUses(s.uses!.value);
      if (what === 'id' && (u.kind !== 'repo' || u.ref.toLowerCase() !== pin.sha)) return no(`Behind \`${repo}@\` is not the commit id from the card.`);
      if (what === 'comment' && !commentOf(c, s).split(/[\s=,()]+/).includes(pin.ref)) return no(`The line with \`${repo}\` has no comment with the version \`${pin.ref}\`.`);
    }
  }
  return PASS;
}
const wrongId = (c: FileCase): Step | undefined => stepsIn(c).find((s) => { const r = actionOf(s), u = s.uses && readUses(s.uses.value); return ACTIONS.includes(r) && u?.kind === 'repo' && u.ref.toLowerCase() !== pinOf(c.env, r).sha; });
const wrongComment = (c: FileCase): Step | undefined => stepsIn(c).find((s) => { const r = actionOf(s); return ACTIONS.includes(r) && !commentOf(c, s).split(/[\s=,()]+/).includes(pinOf(c.env, r).ref); });
function keeps(c: FileCase): Line {
  const jobs = jobsIn(c), miss = jobs.map((j) => lost(c, j, STEPS));
  if (miss.includes(null)) return PASS;
  return no(miss[0] ? `The step with \`${miss[0]}\` is gone, or it is in another place.` : 'The file has no steps.');
}
// anyFolder: the part must name a folder, but it may be the wrong one.
function weekly(c: FileCase, anyFolder = false): Line {
  if (!c.text.trim()) return no('The file is empty.');
  if (!Object.keys(c.doc).length) return no('GitHub cannot read the file. Something is wrong with the spaces or the signs.');
  if (c.doc.version !== 2) return no('The file has no line `version: 2`.');
  const list = Array.isArray(c.doc.updates) ? c.doc.updates.filter((x: unknown) => x && typeof x === 'object') : [];
  if (!list.length) return no('There is no list below `updates:`.');
  const mine = list.filter((x: any) => x['package-ecosystem'] === ENTRY);
  if (!mine.length) return no('No part below `updates:` is for GitHub Actions.');
  const lines = mine.map((x: any): Line => {
    const folders = [x.directory, x.directories].flat().filter(Boolean);
    if (!folders.length) return no('The part for GitHub Actions names no folder.');
    if (!anyFolder && !folders.includes('/')) return no('The part for GitHub Actions does not have the folder `/`.');
    if (x.schedule?.interval !== 'weekly') return no(x.schedule?.interval ? `The part for GitHub Actions says \`${String(x.schedule.interval)}\`. That is not every week.` : 'The part for GitHub Actions does not say how often to look.');
    return when(x['open-pull-requests-limit'] !== 0, 'The part for GitHub Actions has `open-pull-requests-limit: 0`, so Dependabot opens no pull request.');
  });
  return lines.find((l: Line) => l.mark === 'pass') ?? lines[0];
}

export function make(env: Env): Lab {
  const file = (co: string, node: string, save: string): string => `name: Test
on: pull_request
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: ${co}
      - uses: ${node}
      - run: npm test
      - uses: ${save}
        with:
          path: report/
`;
  const tag = (repo: string): string => pinOf(env, repo).ref, major = (repo: string): string => tag(repo).split('.')[0]!, card = (repo: string): string => `\`${repo}\` ${tag(repo)}: \`${pinOf(env, repo).sha}\``;
  return {
    id: 'pins',
    why: 'Your workflow uses code from other people. It is like a guest who comes every day: tomorrow another person can come with the same name. In this lab you say exactly which code may come in.',
    words: [
      { word: 'Action', means: 'A ready step that other people wrote. Your file uses it with `uses:`.' },
      { word: 'Commit', means: 'One saved change of some code. Its **commit id** is a long name with 40 letters and numbers.' },
      { word: 'Branch', means: 'A copy of the code with its own name, such as main. It gets new commits all the time.' },
      { word: 'Tag', means: 'A short name for one commit, such as v7. The owner can move the name to another commit.' },
      { word: 'Comment', means: 'Text behind a `#`. It is for people. GitHub does not use it.' },
      { word: 'Dependabot', means: 'A helper from GitHub. It looks for new versions and opens a **pull request**. That means it asks you: "may I change this?"' },
    ],
    blocks: ['checkout', 'dependabot'],
    learn: [
      {
        text: 'On the right is a workflow, a file that tells GitHub what to do. It uses three actions.\n`actions/checkout` gets your code. You need it when a step uses your files.\n`actions/setup-node` puts Node.js on the machine. You need it to run JavaScript.\n`actions/upload-artifact` saves files from the run, so you can look at them later.\nLook below `steps:`. Find the three lines with `uses:`. Each one has an `@`.\nThe text behind the `@` says which code of the action runs. It can be a branch, a tag or a commit id.\nA branch gets new code all the time. A tag can be moved to other code. A commit id always means the same code.',
        work: { kind: 'file', name: 'test.yml', text: file(uses(env, CO), NODE + '@main', `${SAVE}@${major(SAVE)}`) },
        show: [{ text: 'steps:' }],
        pick: { ask: 'Which action runs the same code every time?', options: [`\`${NODE}\`. It has the branch \`main\`.`, `\`${SAVE}\`. It has the tag \`${major(SAVE)}\`.`, `\`${CO}\`. It has a commit id.`], right: 2, why: 'Yes. Nobody can put other code behind a commit id.' },
      },
      {
        text: `Two actions have no commit id yet. When you write one, you **pin** the action. Then the same code runs every time.\nLet us do it for one of them. Find the line with \`${NODE}@main\`. Take \`main\` away and write this commit id behind the \`@\`:\n\`${pinOf(env, NODE).sha}\`\nNobody can see from this long text which version it is. So write a space and this comment behind it:\n\`# ${tag(NODE)}\``,
        show: [{ text: NODE + '@' }],
        look: `write the commit id and the comment behind \`${NODE}@\`.`,
        sees: (c) => !!c.file && stepsIn(c.file).some((s) => { const u = s.uses && readUses(s.uses.value); return actionOf(s) === NODE && u?.kind === 'repo' && u.ref.toLowerCase() === pinOf(env, NODE).sha && commentOf(c.file!, s).includes(tag(NODE)); }),
      },
      {
        file: true,
        text: 'A pinned action stays the same. That is safe, but after some time it is old. Dependabot can help you. It needs one small file.\nThe blocks on the right can write it. **Start** says when to run, and **Check out code** gets your code. In the list of blocks, click **Dependabot file**. This block needs no line to the other blocks.\nNow there are two files on the right. The new one is called `dependabot.yml`. It is open, so you can read it.',
        work: { kind: 'builder', start: blocks(env, [['start', { workflowName: 'Test', fileName: 'test.yml', onPR: true, defaultBranch: 'main' }], ['checkout']]) },
        show: [{ add: 'dependabot' }],
        look: 'add the block **Dependabot file**.',
        sees: (c) => !!c.builder?.result.files.some((f) => f.path === '.github/dependabot.yml'),
      },
      {
        file: true,
        text: `Find the line \`package-ecosystem: ${ENTRY}\` in \`dependabot.yml\`. It means: "look for new versions of my actions".\nA few lines below it is \`directory:\`. That word means folder. \`interval: weekly\` means every week.\nYour workflows are in the folder \`.github/workflows\`. But look closely at the line with \`directory:\`.`,
        show: [{ text: 'package-ecosystem:' }],
        pick: { ask: 'Which folder does the file name for your actions?', options: ['`.github/workflows`', '`/`', '`.github`'], right: 1, why: 'Yes. For actions you write `/`, and Dependabot then looks in `.github/workflows` by itself. It can also change the version in your comment, when the comment is on the same line.' },
      },
    ],
    goodToKnow: [
      'The owner of an action can lock a version on GitHub. This is called an immutable release. Then nobody can move its tag. But your file does not show if a tag is locked.',
      'GitHub also has a file that pins every action for you: `.github/workflows/actions.lock`. It also pins the actions that your actions use.',
    ],
    parts: [
      {
        kind: 'file', name: 'test.yml',
        story: `Pin all three actions in this file. Here is a card with the version and the commit id of each action:\n${ACTIONS.map(card).join('\n')}\nWrite the version behind each commit id, as a comment. Do not change the rest of the file.`,
        text: file(`${CO}@${major(CO)}`, NODE + '@main', `${SAVE}@${tag(SAVE)}`),
        answer: file(uses(env, CO), uses(env, NODE), uses(env, SAVE)),
        reqs: [
          { id: 'valid', kind: 'valid', text: 'GitHub can read the file.', check: validFile, hints: ['The spaces at the start of a line are important here. They say what belongs together.', 'The text behind **Not yet** names a line of the file. Look at that line.', 'Change only the text behind each `@`. Keep the start of the line as it was.'] },
          { id: 'keeps', kind: 'keeps', text: 'The file still has the same steps, in the same order.', check: keeps, where: (c) => lineOf(c, jobsIn(c)[0]), hints: ['You change which code of an action runs. You do not change which actions you use.', 'Look at the list of steps. Is one of them gone?', 'Press **Start again** to get the first file back. Then change only the text behind each `@`.'] },
          { id: 'card', kind: 'rule', text: 'Every action has the commit id from the card, so it always runs the same code.', check: (c) => all(clean(c, 'pin'), () => onCard(c, 'id')), where: (c) => { const f = c.report.findings.find((x) => x.rule === 'pin'); return f ? { line: f.line } : lineOf(c, wrongId(c)?.uses); }, hints: ['A branch and a tag can get other code. Only one kind of name cannot.', 'Look at the text behind each `@`, and compare it with the card.', 'Write the long commit id from the card behind each `@`. Copy all 40 letters and numbers.'] },
          { id: 'comment', hidden: true, kind: 'file', text: 'Next year, someone reads this file. Behind each commit id, a comment must say the version from the card.', check: (c) => onCard(c, 'comment'), where: (c) => lineOf(c, wrongComment(c)?.uses), hints: ['A computer is happy with a long id. A person also wants to know which version it is.', 'Look at the end of each line with `uses:`. Compare it with the card.', `Write a space and \`# ${tag(CO)}\` behind the commit id of \`${CO}\`. Do the same for the other two actions, with their versions.`] },
        ],
      },
      {
        kind: 'file', name: '.github/dependabot.yml',
        story: 'Your actions are pinned now. Dependabot must tell you when there is a new version.\nWrite the file `.github/dependabot.yml`. Dependabot must look for new versions of your **actions**, and it must do that **every week**.\nThe file is empty, so you write all of it. You saw such a file in the last two steps of Learn.',
        text: '',
        answer: `version: 2
updates:
  - package-ecosystem: ${ENTRY}
    directory: /
    schedule:
      interval: weekly
`,
        reqs: [
          { id: 'weekly', kind: 'file', text: 'Dependabot looks for new versions of your actions every week.', check: (c) => weekly(c, true), where: () => ({ line: 1 }), hints: ['Dependabot must know three things: what to look for, in which folder, and how often.', 'Go back to the last two steps of Learn and open `dependabot.yml` there. You need the first part of it.', `Write \`version: 2\` and below it \`updates:\`. Below that, write \`- package-ecosystem: ${ENTRY}\` with 2 spaces in front. Then write \`directory: /\` and \`schedule:\` with 4 spaces in front. Last, write \`interval: weekly\` with 6 spaces in front.`] },
          { id: 'folder', hidden: true, kind: 'file', text: 'Dependabot starts its weekly look. The folder in the file must lead it to your workflows.', check: (c) => weekly(c), where: (c) => { const at = c.text.search(/\bdirector(?:y|ies):/); return at < 0 ? null : { line: c.text.slice(0, at).split('\n').length }; }, hints: ['Dependabot already knows where workflows are. The folder that you write is not the one you may think of.', 'Look at the line with `directory:`. In the last Learn step you answered a question about it.', 'Write `directory: /`. Dependabot then looks in `.github/workflows` by itself.'] },
        ],
      },
    ],
  };
}
