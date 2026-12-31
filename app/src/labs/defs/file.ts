import { all, no, PASS, validFile, when } from '../checks.ts';
import { jobsIn, jobWith, lineOf, lost, topLine } from '../file-checks.ts';
import { uses } from '../env.ts';
import type { Env, FileCase, Lab, Line } from '../types.ts';

const TESTS = './run-tests.sh', BYE = './say-done.sh', CHECKOUT = 'actions/checkout';
const TOP = 'name: Test\non: push\n', RUNS_ON = '    runs-on: ubuntu-latest\n';
const SMALL = `${TOP}jobs:\n  test:\n${RUNS_ON}    steps:\n      - run: ${TESTS}\n`;
const good = (c: FileCase | undefined): c is FileCase => !!c && validFile(c).mark === 'pass';
const commands = (c: FileCase): string[] => (jobsIn(c)[0]?.steps ?? []).map((s) => (s.run?.value ?? '').trim());

function does(c: FileCase): Line {
  const job = jobsIn(c)[0];
  if (!job) return no('There is no job in the file.');
  const gone = [CHECKOUT, TESTS, BYE].find((w) => lost(c, job, [w]) !== null);
  return gone ? no(`No step of the job has \`${gone}\`.`) : PASS;
}
function same(c: FileCase): Line {
  return all(
    when(c.doc.name === 'Test', 'The line `name: Test` is not the same any more.'),
    when(c.doc.on === 'push', 'The line `on: push` is not the same any more.'),
    when(jobsIn(c).length === 1 && jobsIn(c)[0]!.id === 'test', 'The file does not have one job with the name `test` any more.'),
  );
}

export function make(env: Env): Lab {
  const CO = uses(env, CHECKOUT);
  return {
    id: 'file',
    why: 'The blocks write a file, and GitHub reads that file. Sometimes you see only the file, for example in another project. After this lab you can read it and change a line.',
    words: [
      { word: 'YAML', means: 'The way this file is written. It uses names, colons and spaces.' },
      { word: 'Workflow', means: 'A list of things GitHub does for you. One file holds one workflow.' },
      { word: 'Job', means: 'A part of the work. It runs on one computer.' },
      { word: 'Step', means: 'One thing that a job does. The steps run from top to bottom.' },
      { word: 'Command', means: `A short order for a computer. \`${TESTS}\` starts our tests.` },
    ],
    learn: [
      {
        text: 'Here is the top of a file. It has only two lines.\nEach line has a name, then a colon, then a value. The colon is this sign: `:`. After it comes one space.\nThe first line gives the workflow a name. You can choose any name.\nClick in the first line, behind `Test`. Remove the word `Test` and write `Hello`.',
        show: [{ text: 'name:' }],
        work: { kind: 'file', name: 'test.yml', text: TOP },
        look: 'change the name from `Test` to `Hello`.',
        sees: (c) => c.file?.doc.name === 'Hello',
      },
      {
        text: 'Now look at the second line: `on: push`.\nYou know this from the **Start** block. A **push** means that you send new code to GitHub.',
        show: [{ text: 'on: push' }],
        pick: { ask: 'What does this line say?', options: ['What the workflow does.', 'When the workflow runs.', 'Where the code is.'], right: 1, why: 'Yes. On a push, GitHub begins.' },
      },
      {
        text: `This is a whole workflow. It is small, but it works.\n\`jobs:\` begins the list of jobs. There is one job, and its name is \`test\`.\n\`runs-on:\` says which kind of computer does the job. \`ubuntu-latest\` is a computer with Linux.\n\`steps:\` begins the list of things to do. Here it is only one: run the command \`${TESTS}\`.`,
        show: [{ text: 'steps:' }],
        work: { kind: 'file', name: 'test.yml', text: SMALL },
        pick: { ask: 'You want your tests on a computer with Windows. Which line do you change?', options: ['`on: push`', '`runs-on: ubuntu-latest`', `\`- run: ${TESTS}\``], right: 1, why: 'Yes. This line chooses the computer.' },
      },
      {
        text: 'Look at the empty space at the start of the lines. It is not there to look nice. It says what belongs together.\nThink of folders on your computer. A line with more spaces is **inside** the line above it that has fewer spaces.\n`test:` has 2 spaces. It is inside `jobs:`, which has none.',
        show: [{ text: 'runs-on:' }],
        pick: { ask: '`runs-on:` has 4 spaces. What is it inside?', options: ['The job `test:`.', 'The line `on: push`.', 'Nothing.'], right: 0, why: 'Yes. So GitHub knows: the job `test` runs on this computer.' },
      },
      {
        text: 'What happens when the spaces are wrong? Let us break the file. You can do it, nothing bad happens.\nClick at the very start of the line `runs-on`. Remove two of the four spaces with the key **Delete**.\nNow look below the file. The checker says that the file cannot be read, and it names the line.',
        show: [{ text: 'runs-on:' }],
        work: { kind: 'file', name: 'test.yml', text: SMALL, report: true },
        look: 'remove two spaces in front of `runs-on`.',
        sees: (c) => !!c.file && c.file.report.unreadable && /^ {0,3}runs-on: /m.test(c.file.text),
      },
      {
        text: 'Now repair it.\nClick at the start of the line `runs-on` again. Press the space bar until there are 4 spaces again.\nUse the space bar, and not the **Tab** key. YAML does not take tabs.\nThe checker can read the file now. It still has some tips for you. You learn about them in later labs.',
        show: [{ text: 'runs-on:' }],
        look: 'put 4 spaces in front of `runs-on` again.',
        sees: (c) => good(c.file) && c.file.text.includes(RUNS_ON),
      },
      {
        text: 'Every step begins with a small line: `-`. That is how YAML writes a list.\nLet us add a second step. It writes a word into the log.\nClick at the end of the last line, behind `run-tests.sh`. Press Enter. Press the space bar 6 times. Then write `- run: echo Done`.\nThe `-` must be right below the other `-`.',
        show: [{ text: '- run:' }],
        work: { kind: 'file', name: 'test.yml', text: SMALL.trimEnd() },
        look: 'add the step `- run: echo Done` below the first step.',
        sees: (c) => good(c.file) && commands(c.file).join() === `${TESTS},echo Done`,
      },
      {
        text: 'Some steps do not have `run:`. They have `uses:`.\n`uses:` takes work that somebody made ready for you. It is called an **action**. This one is `actions/checkout`. It gets your code. The block **Check out code** writes this line.\nBehind the `@` is a long number. It says exactly which version of the action you want.\nBehind the `#` is a note. GitHub does not read it.',
        show: [{ text: 'uses:' }],
        work: { kind: 'file', name: 'test.yml', text: `${TOP}jobs:\n  test:\n${RUNS_ON}    steps:\n      - uses: ${CO}\n      - run: ${TESTS}\n` },
        pick: { ask: 'For whom is the text behind the `#`?', options: ['For GitHub.', 'For people who read the file.', 'For the tests.'], right: 1, why: 'Yes. Here it shows the version in a short way, so people can read it.' },
      },
    ],
    goodToKnow: [
      'After a colon there must be a space. `on:push` does not work, `on: push` works.',
      'You do not need to learn all this by heart. The page **Check** on this site shows you the line with the mistake.',
      'The file is in the folder `.github/workflows` of a project. Its name ends with `.yml` or `.yaml`.',
    ],
    parts: [{
      kind: 'file', name: 'test.yml', notes: ['broken'],
      story: `A friend wrote this file by hand. GitHub cannot read it. Repair it.\nThe line \`runs-on\` has the wrong number of spaces. It must be inside the job \`test\`, like \`steps:\`.\nOne step has lost its \`-\`. Each step needs one.\nThen add one more step at the end. It runs the command \`${BYE}\`, after the tests.\nThe first two lines and the name of the job stay as they are.`,
      text: `${TOP}jobs:\n  test:\n  runs-on: ubuntu-latest\n    steps:\n      - uses: ${CO}\n        run: ${TESTS}\n`,
      answer: `${TOP}jobs:\n  test:\n${RUNS_ON}    steps:\n      - uses: ${CO}\n      - run: ${TESTS}\n      - run: ${BYE}\n`,
      reqs: [
        { id: 'valid', kind: 'valid', text: 'GitHub can read the file.', check: validFile, where: (c) => { const f = c.report.findings.find((x) => x.rule === 'broken'); return f ? { line: f.line } : null; }, hints: ['The spaces at the start of a line say what it is inside.', 'Look at the line that the check names, and at the lines beside it.', 'Put 4 spaces in front of `runs-on`. Write `- run:` with 6 spaces in front, right below `- uses:`.'] },
        { id: 'computer', kind: 'file', text: 'The job `test` runs on `ubuntu-latest`.', check: (c) => when(c.doc.jobs?.test?.['runs-on'] === 'ubuntu-latest', 'The job `test` does not have `runs-on: ubuntu-latest`.'), where: (c) => lineOf(c, jobsIn(c)[0]) ?? topLine(c, 'jobs'), hints: ['`runs-on` must be inside `test`.', 'Compare the spaces of `runs-on` and of `steps`.', 'Write `runs-on: ubuntu-latest` with 4 spaces in front.'] },
        { id: 'steps', kind: 'file', text: `The job gets the code, runs \`${TESTS}\` and runs \`${BYE}\`. Each one is a step of its own.`, check: does, where: (c) => lineOf(c, jobsIn(c)[0]) ?? topLine(c, 'jobs'), hints: ['One step does only one thing, `uses` or `run`.', 'Count the `-` below `steps:`. There must be three.', `Below \`- run: ${TESTS}\` write \`- run: ${BYE}\`, with 6 spaces in front of the \`-\`.`] },
        { id: 'order', hidden: true, kind: 'order', text: 'The tests need the code, and the last command comes after the tests.', check: (c) => when(!!jobWith(c, [CHECKOUT, TESTS, BYE]), 'The steps are not in the right order.'), hints: ['The steps run from top to bottom. Read the task again: what comes last?', 'Look at the order of the lines below `steps:`.', `The right order is \`uses\`, then \`${TESTS}\`, then \`${BYE}\`.`] },
        { id: 'same', hidden: true, kind: 'keeps', text: 'The name, the event and the name of the job are as before.', check: same, where: () => ({ line: 1 }), hints: ['The task says that some lines stay as they are.', 'Look at the first two lines and at the name of the job.', 'The first two lines are `name: Test` and `on: push`. The job has the name `test`.'] },
      ],
    }],
  };
}
