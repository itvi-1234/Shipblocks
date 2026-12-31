import { uses } from '../env.ts';
import { all, cannot, clean, no, PASS, runs, validFile, when } from '../checks.ts';
import { cmdsOf, jobWith, lineOf, liveSteps, secretsIn, stepsIn, topLine } from '../file-checks.ts';
import { actionOf } from '../../check/parse.ts';
import { checkWorkflow } from '../../check/rules.ts';
import type { Env, FileCase, Lab, Line, PickItem } from '../types.ts';

const TARGET = 'pull_request_target', TESTS = './run-tests.sh', CODE = ['actions/checkout', TESTS];
const events = (c: FileCase): string[] => c.report.workflow.events.map((e) => e.key);
const danger = (c: FileCase): boolean => c.report.findings.some((f) => f.rule === 'pull-request-code');
// The jobs that run the tests.
const testJobs = (c: FileCase) => c.report.workflow.jobs.filter((j) => liveSteps(c, j).some((s) => runs(s.run?.value ?? '', TESTS)));

function onPull(c: FileCase): Line {
  const e = events(c);
  if (e.includes(TARGET)) return no(`The file still has the event \`${TARGET}\`.`);
  return when(e.includes('pull_request'), 'The file does not have the event `pull_request`.');
}
const NO_TESTS = 'The workflow does not get the code with `actions/checkout` and then run `./run-tests.sh`.';
const keeps = (c: FileCase): Line => when(!!jobWith(c, CODE), NO_TESTS);
function newCode(c: FileCase): Line {
  const job = jobWith(c, CODE);
  if (!job) return no(NO_TESTS);
  // Whose code is it? The last checkout before the tests counts.
  const wf = c.report.workflow, steps = liveSteps(c, job), tests = steps.findLastIndex((x) => runs(x.run?.value ?? '', TESTS));
  const at = steps.findLastIndex((x, i) => i < tests && actionOf(x) === 'actions/checkout'), input = wf.get(steps[at]!.map, 'with')?.value;
  const ref = wf.str(input, 'ref').trim(), repo = wf.str(input, 'repository').trim();
  if (steps.slice(at, tests + 1).some((x) => cmdsOf(x).some((y) => y.words[0] === 'git' && /^(?:checkout|switch|reset|restore|merge|pull|rebase|cherry-pick)$/.test(y.words[1] ?? '')))) return cannot('A `git` command changes the code before the tests. The preview cannot tell which code the tests run then.');
  const fork = /\bpull_request\.head\.repo\.full_name\b/.test(repo), own = !repo || /^\$\{\{\s*github\.repository\s*\}\}$/.test(repo);
  const branch = /\bpull_request\.head\.ref\b|\bgithub\.head_ref\b/.test(ref), head = /\bpull_request\.head\.sha\b/.test(ref);
  if (!fork && !own) return repo.includes('${{') ? cannot(`The preview cannot tell which repo \`${repo}\` is.`) : no(`The checkout gets the code of another repo, \`${repo}\`.`);
  if (head || (fork && branch)) return PASS;
  // Without ref, a checkout of the fork takes its default branch.
  if (fork) return no('The checkout gets the main code of the fork, not the code of the pull request.');
  if (branch) return no('The checkout looks for the branch of the pull request in your project. For a fork, the branch is not there.');
  if (!ref || /\bpull_request\.merge_commit_sha\b|refs\/pull\/|\bgithub\.(?:sha|ref)\b/.test(ref)) return PASS;
  if (!ref.includes('${{') || /\bbase\b|default_branch/.test(ref)) return no(`The checkout gets \`${ref}\`. That is not the code of the pull request.`);
  return cannot(`The preview cannot tell which code \`${ref}\` is. It can read a checkout without \`ref\`.`);
}
// Only the step with the tests. noSecret looks at the whole file.
function cleanStep(c: FileCase): Line {
  const wf = c.report.workflow, steps = testJobs(c).flatMap((j) => liveSteps(c, j)).filter((s) => runs(s.run?.value ?? '', TESTS));
  if (!steps.length) return no('The workflow does not run `./run-tests.sh`.');
  return when(!steps.some((s) => secretsIn(wf.text.slice(s.from, s.to)).some((n) => n !== 'GITHUB_TOKEN')), 'The step that runs the tests gets a secret.');
}
function noSecret(c: FileCase): Line {
  const jobs = testJobs(c), named = (v: unknown): string | undefined => secretsIn(v).find((n) => n !== 'GITHUB_TOKEN');
  if (!jobs.length) return no('The workflow does not run `./run-tests.sh`.');
  if (named(c.doc.env)) return no('A secret is in `env` at the top of the file, so the tests can read it.');
  const hit = jobs.find((j) => named(c.doc.jobs?.[j.id]));
  if (hit) return no('The part of the file that runs the tests can read a secret.');
  return when(!named(c.doc.jobs), 'There is still a secret in the file.');
}

export function make(env: Env): Lab {
  const CO = uses(env, 'actions/checkout'), GET = uses(env, 'actions/download-artifact');
  const file = (name: string, on: string, steps: string, rights = ''): string => `name: ${name}
on:${on.startsWith('\n') ? on : ' ' + on}
${rights}jobs:
  ${name.toLowerCase()}:
    runs-on: ubuntu-latest
    steps:
${steps}`;
  const TOKEN = '          API_TOKEN: ${{ secrets.API_TOKEN }}\n', RUN = `      - run: ${TESTS}\n`, plain = `      - uses: ${CO}\n${RUN}`;
  const byGh = `      - uses: ${CO}
      - run: gh pr checkout \${{ github.event.pull_request.number }}
        env:
          GH_TOKEN: \${{ github.token }}
${RUN}        env:
${TOKEN}`;
  const byGit = `      - uses: ${CO}
      - env:
          COMMIT: \${{ github.event.pull_request.head.sha }}
        run: |
          git fetch origin "$COMMIT"
          git checkout "$COMMIT"
${RUN}        env:
${TOKEN}`;
  const label = `      - run: gh pr edit \${{ github.event.pull_request.number }} --add-label triage
        env:
          GH_TOKEN: \${{ github.token }}
          GH_REPO: \${{ github.repository }}
`;
  const after = '\n  workflow_run:\n    workflows: [Build]\n    types: [completed]';
  const download = (cmd: string): string => `      - uses: ${GET}
        with:
          run-id: \${{ github.event.workflow_run.id }}
          github-token: \${{ github.token }}
          name: report
      - run: ${cmd}
        env:
${TOKEN}`;
  const READ = 'permissions:\n  actions: read\n';
  const items: PickItem[] = [
    { id: 'pull', text: 'Tests on `pull_request`', code: file('Tests', 'pull_request', plain) },
    { id: 'gh', text: 'Tests that read a secret', code: file('Tests', TARGET, byGh) },
    { id: 'label', text: 'Put a label on each new pull request', code: file('Label', TARGET, label, 'permissions:\n  pull-requests: write\n') },
    { id: 'git', text: 'Tests that get the code with `git`', code: file('Commit', TARGET, byGit) },
    { id: 'run', text: 'A report after the build', code: file('Report', after, download('node send.js'), READ) },
  ];
  const isDanger = (x: PickItem): boolean => checkWorkflow(env.Y, x.code!).findings.some((f) => f.rule === 'pull-request-code');
  const bad = file('Tests', TARGET, `      - uses: ${CO}
        with:
          ref: \${{ github.event.pull_request.head.sha }}
          allow-unsafe-pr-checkout: true
${RUN}        env:
${TOKEN}`);
  return {
    id: 'forks',
    why: 'On GitHub, strangers can send you code to help you. But their code is like a guest you do not know. The guest may come in, but your keys must not lie on the table.',
    words: [
      { word: 'Event', means: 'Something that happens on GitHub and starts a **workflow**. A workflow is a file with a list of things GitHub does for you.' },
      { word: 'Fork', means: 'A copy of your project that belongs to another person.' },
      { word: 'Pull request', means: 'Someone asks you: "please add my changes to your code". It can come from a fork.' },
      { word: 'Checkout', means: 'The step that puts code on the machine, so the next steps can use it.' },
      { word: 'Secret', means: 'A password that you save on GitHub, so your workflows can use it.' },
      { word: 'Token', means: 'A key that GitHub gives to a workflow, so it can work with your project.' },
    ],
    learn: [
      {
        text: 'On the right is a small workflow. The second line names the event: `pull_request`. So it runs for every pull request.\nBelow `steps:` are two things. `actions/checkout` gets the code. You need it when a step uses the files of the project. `./run-tests.sh` runs the tests.\nAnyone can make a fork of a public project and send you a pull request. Then your tests run the code of a stranger.\nGitHub is careful with this event. For a fork, the workflow gets a weak token. The token can look at your code, but it cannot change it. The workflow gets no other secrets.',
        work: { kind: 'file', name: 'tests.yml', text: file('Tests', 'pull_request', plain) },
        show: [{ text: 'on:' }],
        pick: { ask: 'The code of a stranger runs here. What can it reach?', options: ['A strong token and all your secrets.', 'A token that can only read, and no other secrets.', 'Your password for GitHub.'], right: 1, why: 'Yes. The guest is in the house, but there is no key on the table.' },
      },
      {
        text: `There is a second event with almost the same name: \`${TARGET}\`.\nThis event is more dangerous. The workflow can read your secrets, and it can get a strong token. That is also true for a pull request from a fork. People use it for work that does not run the new code, such as putting a label on a pull request.\nIn the second line of the file, change \`pull_request\` to \`${TARGET}\`.`,
        show: [{ text: 'on:' }],
        look: `write \`${TARGET}\` in the second line.`,
        sees: (c) => !!c.file && events(c.file).includes(TARGET),
      },
      {
        text: `Now look at the step with \`actions/checkout\`. It does not say which code it wants.\nWith \`${TARGET}\`, GitHub then takes the code from your **default branch**. That is the main copy of your own code. It does not take the new code from the pull request.`,
        show: [{ text: 'actions/checkout' }],
        pick: { ask: 'Which code do the tests run on now?', options: ['The code of your default branch.', 'The new code of the pull request.', 'No code. The step fails.'], right: 0, why: 'Yes. This is your own code, so it is safe. But now the tests say nothing about the new code.' },
      },
      {
        text: 'So some people add a step that gets the code of the pull request. In this file that step is `gh pr checkout`. The tests also get a secret now. It is in the last line, `API_TOKEN`.\nThe new step only puts files on the machine. That is like a letter that is still closed.\nBut the file `run-tests.sh` comes from the stranger too. The stranger can write any command in it.',
        work: { kind: 'file', name: 'tests.yml', text: items[1]!.code! },
        pick: { ask: 'Which step is the first that runs code from the stranger?', options: ['`actions/checkout`', '`gh pr checkout`', '`./run-tests.sh`'], right: 2, why: 'Yes. `gh pr checkout` gets the code, and `./run-tests.sh` runs it. Your secret is near, so the stranger can take it.' },
      },
      {
        text: 'A file can be dangerous too. This workflow starts when another workflow is done. The event is called `workflow_run`. You need it for work that must come after other work. This workflow gets a file that the other workflow made. A stranger with a pull request can choose what is in that file.\nThe step with `actions/download-artifact` gets the file. You need it when another workflow saved a file for you. The last command runs it with `node`, and your secret is near.\nFind `node send.js` and change it to `cat result.txt`. The command `cat` only shows a file. It does not run it.',
        work: { kind: 'file', name: 'report.yml', text: items[4]!.code! },
        show: [{ text: 'node send.js' }],
        look: 'write `cat result.txt` in place of `node send.js`.',
        sees: (c) => !!c.file && !c.file.report.unreadable && !danger(c.file) && events(c.file).includes('workflow_run') && stepsIn(c.file).some((s) => actionOf(s) === 'actions/download-artifact') && stepsIn(c.file).some((s) => runs(s.run?.value ?? '', 'cat result.txt')),
      },
    ],
    goodToKnow: [
      'Installing packages can run code from a stranger too. For example, `npm ci` installs the packages that the pull request asks for.',
      `GitHub now blocks \`${TARGET}\` in public repos. It works only when the owner allows it.`,
      'With this event, new versions of `actions/checkout` do not get the code of a fork. They do it only when the file says `allow-unsafe-pr-checkout: true`. But they cannot stop `gh pr checkout` or `git fetch`.',
    ],
    parts: [
      {
        kind: 'pick',
        story: 'Here are five short files. In some of them, a stranger can run code while your secrets are near.\nTick every file where this can happen. Do not tick the safe files.',
        items, answer: ['gh', 'git', 'run'],
        reqs: [{
          id: 'files', kind: 'rule', text: 'Every dangerous file has a tick. No safe file has a tick.',
          check: (ids) => {
            const left = items.some((x) => isDanger(x) && !ids.includes(x.id)), extra = items.some((x) => !isDanger(x) && ids.includes(x.id));
            return left && extra ? no('A dangerous file has no tick, and a safe file has one.') : left ? no('A dangerous file has no tick.') : when(!extra, 'A safe file has a tick.');
          },
          hints: ['A file is dangerous when two things come together. It runs something from a stranger, and your secrets or a strong token are near.', 'Look at the event of each file first. Then ask: does a step get code or files from the pull request? Does a later step run them?', 'Tick **Tests that read a secret**, **Tests that get the code with** `git` and **A report after the build**. The other two files do not bring these two things together.'],
        }],
      },
      {
        kind: 'file', name: 'tests.yml',
        story: `Someone wanted the tests to read a secret. So they changed the event to \`${TARGET}\`. Now a stranger can run code with your secret near.\nThe tests do not need the secret. Make the file safe.\nThe tests must still run on the new code of the pull request.\nNo secret may be near the tests. That means nowhere in this file.`,
        text: bad, answer: file('Tests', 'pull_request', plain),
        reqs: [
          { id: 'valid', kind: 'valid', text: 'GitHub can read the file.', check: validFile, hints: ['The spaces at the start of a line are important here. They say what belongs together.', 'The text behind **Not yet** names a line of the file. Look at that line.', 'Did you delete all lines below `with:` or `env:`? Then delete that word too.'] },
          { id: 'event', kind: 'rule', text: 'The workflow starts with the event that is made for the code of strangers. That code never runs near your secrets.', check: (c) => all(onPull(c), () => clean(c, 'pull-request-code')), where: (c) => { const f = c.report.findings.find((x) => x.rule === 'pull-request-code'); return onPull(c).mark === 'pass' && f ? { line: f.line } : topLine(c, 'on'); }, hints: ['You saw two events with almost the same name. One of them is careful with forks.', 'Look at the line that starts with `on`. Then look at the lines below `actions/checkout`.', 'Write `on: pull_request` in the second line. Delete `with:` and the two lines below it.'] },
          { id: 'keeps', kind: 'keeps', text: 'The workflow still gets code with `actions/checkout` and then runs `./run-tests.sh`.', check: keeps, where: (c) => lineOf(c, stepsIn(c).find((s) => actionOf(s) === 'actions/checkout') ?? testJobs(c)[0]), hints: ['A safe file must still do its work.', 'Look at the step with `actions/checkout` and at the step with `./run-tests.sh`.', 'Keep `actions/checkout` as the first step and `./run-tests.sh` as the last step.'] },
          { id: 'secret', kind: 'file', text: 'The step that runs the tests gets no secret. Only `GITHUB_TOKEN`, the token that GitHub makes, may be there.', check: cleanStep, where: (c) => lineOf(c, testJobs(c).flatMap((j) => liveSteps(c, j)).find((s) => runs(s.run?.value ?? '', TESTS))), hints: ['The tests run the code of a stranger. What the tests can read, the stranger can read too.', 'Look at the lines below `./run-tests.sh`.', 'At the end of the file, delete `env:` and the line with `API_TOKEN` below it.'] },
          { id: 'code', hidden: true, kind: 'keeps', text: 'A pull request from a fork breaks something. The tests must run on that new code, not on other code.', check: newCode, where: (c) => lineOf(c, stepsIn(c).find((s) => actionOf(s) === 'actions/checkout')), hints: ['Tests help only when they look at the right code. Whose code do the tests get here?', 'Look at the lines between `actions/checkout` and `./run-tests.sh`. Does something there ask for other code?', 'With `pull_request`, a checkout gets the new code by itself. Delete `with:` and the lines below it. Delete every `git` command too.'] },
          { id: 'near', hidden: true, kind: 'file', text: 'A stranger changes `run-tests.sh` and looks for keys everywhere. There must be no secret in the whole file.', check: noSecret, where: (c) => { const at = c.text.search(/secrets\s*[.[]/); return at < 0 ? null : { line: c.text.slice(0, at).split('\n').length }; }, hints: ['A key in the next room is still in the house. The stranger can look around.', 'Look for the word `secrets` in the whole file, not only at the tests.', 'Delete every line with `secrets.API_TOKEN`. If nothing is left below its `env:`, delete `env:` too.'] },
        ],
      },
    ],
  };
}
