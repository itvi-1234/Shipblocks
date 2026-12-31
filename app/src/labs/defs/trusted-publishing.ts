import { uses } from '../env.ts';
import { all, cannot, clean, no, PASS, rights, validFile, when } from '../checks.ts';
import { cmdsOf, jobsIn, lineOf, liveSteps, secretsIn, stepsIn } from '../file-checks.ts';
import type { Cmd } from '../../check/shell.ts';
import { makeChecklist } from '../../builder/share/checklist.ts';
import { actionOf } from '../../check/parse.ts';
import type { Job, Step } from '../../check/parse.ts';
import { PUBLISH_ACTIONS } from '../../check/rules.ts';
import { bare, publishes } from '../../check/shell.ts';
import type { Env, FileCase, Lab, Line, PickItem } from '../types.ts';

const ENVIRONMENT = 'pypi', ID = 'id-token';
const byAction = (s: Step): boolean => PUBLISH_ACTIONS.get(actionOf(s)) === 'PyPI';
const command = (s: Step): string => cmdsOf(s).map(publishes).find((p) => p?.to === 'PyPI')?.text ?? '';
const publishStep = (c: FileCase): Step | undefined => stepsIn(c).find((s) => byAction(s) || !!command(s));
// Without a publish step, the job with the name of the starter.
const publishJob = (c: FileCase): Job | undefined => publishStep(c)?.job ?? jobsIn(c).find((j) => j.id === 'publish');
const yaml = (c: FileCase, j: Job): any => c.doc.jobs?.[j.id];
const NONE = no('There is no publish job.');

function noSecret(c: FileCase): Line {
  const j = publishJob(c);
  if (!j) return NONE;
  if (secretsIn(c.doc.env).length) return no('A secret is in `env` at the top of the file, so the publish job can read it.');
  return when(!secretsIn(yaml(c, j)).length, `The job \`${j.id}\` still uses a secret.`);
}
const asks = (v: unknown): boolean => { const r = rights(null, { permissions: v }); return r === 'write-all' || (!!r && typeof r === 'object' && r[ID] === 'write'); };
function identity(c: FileCase): Line {
  const j = publishJob(c);
  if (!j) return NONE;
  // A job without its own list gets that of the file.
  const r = rights(c.doc, yaml(c, j));
  if (r === 'write-all') return no('The publish job has every permission there is.');
  return when(asks(r ?? undefined), 'The publish job cannot ask for an identity token.');
}
function onlyPublish(c: FileCase): Line {
  const j = publishJob(c);
  if (!j) return NONE;
  if (asks(c.doc.permissions)) return no('Every job can ask for an identity token, because `id-token: write` is at the top of the file.');
  const other = jobsIn(c).find((x) => x !== j && asks(yaml(c, x)?.permissions));
  return other ? no(`The job \`${other.id}\` can ask for an identity token too.`) : PASS;
}
function environment(c: FileCase): Line {
  const j = publishJob(c);
  if (!j) return NONE;
  const e = yaml(c, j)?.environment, name = String((e && typeof e === 'object' ? e.name : e) ?? '');
  return when(name.toLowerCase() === ENVIRONMENT, name ? `The publish job uses the environment \`${name}\`.` : 'The publish job uses no environment.');
}
// Does a command build the package? maybe: it has the word build in it, such as make build.
const builds = (x: Cmd): boolean => { const w = bare(x.words); return w[0] === 'build' || w[0] === 'pyproject-build' || (/^(?:uv|hatch|poetry|pdm|flit)$/.test(w[0] ?? '') && w[1] === 'build') || (w.some((y) => /(?:^|\/)setup\.py$/.test(y)) && w.some((y) => /^(?:sdist|bdist_wheel)$/.test(y))); };
const maybe = (x: Cmd): boolean => x.words.some((w) => /build/i.test(w)) && !x.words.includes('install');
function built(c: FileCase, s: Step): Line {
  const own = liveSteps(c, s.job), cmds = own.slice(0, own.indexOf(s) + 1).flatMap(cmdsOf), end = byAction(s) ? cmds.length : cmds.findIndex((x) => publishes(x)?.to === 'PyPI'), before = cmds.slice(0, end);
  if (before.some(builds)) return PASS;
  // Built in a job before it, and handed over as saved files.
  if (own.some((x) => actionOf(x) === 'actions/download-artifact') && s.job.needs.some((n) => { const j = c.report.workflow.jobById.get(n.value); return !!j && liveSteps(c, j).some((x) => cmdsOf(x).some(builds)); })) return PASS;
  return before.some(maybe) ? cannot('The preview cannot tell if the package is built before the publish step. It can read `python -m build` and `uv build`.') : no('No step builds the package before the publish step, so there is nothing to publish.');
}
function keeps(c: FileCase): Line {
  const s = publishStep(c), wf = c.report.workflow;
  if (!s) return no('No step publishes to PyPI.');
  const to = wf.str(wf.get(s.map, 'with')?.value, 'repository-url');
  if (to && !/^https:\/\/upload\.pypi\.org\/legacy\/?$/.test(to)) return no(`The publish step sends the package to \`${to}\`, not to PyPI.`);
  return all(
    when(jobsIn(c).some((j) => j !== s.job && liveSteps(c, j).some((x) => cmdsOf(x).some((cmd) => cmd.words.includes('pytest') && !cmd.words.includes('install')))), 'The test job does not run `pytest`.'),
    () => built(c, s),
    () => (byAction(s) || command(s) === 'uv publish' ? PASS : cannot(`The preview cannot tell if \`${command(s)}\` logs in without a saved token. It can read \`pypa/gh-action-pypi-publish\` and \`uv publish\`.`)),
  );
}

export function make(env: Env): Lab {
  const GET = `      - uses: ${uses(env, 'actions/checkout')}\n`;
  const job = (head: string, input: string): string => `  publish:
${head}    steps:
${GET}      - run: pipx run build
      - uses: ${uses(env, 'pypa/gh-action-pypi-publish')}
${input}`;
  const ON = '    runs-on: ubuntu-latest\n';
  const file = (head: string, input: string): string => `name: Publish
on:
  push:
    branches: [main]
jobs:
  test:
${ON}    steps:
${GET}      - uses: ${uses(env, 'actions/setup-python')}
      - run: python -m pip install -e . pytest
      - run: pytest
${job('    needs: test\n' + ON + head, input)}`;
  const TOKEN = '        with:\n          password: ${{ secrets.PYPI_API_TOKEN }}\n', RIGHT = '    permissions:\n      contents: read\n      id-token: write\n', AT = `    environment: ${ENVIRONMENT}\n`;
  const small = `name: Publish\non: workflow_dispatch\njobs:\n${job(ON, TOKEN)}`;
  // The setup list of the builder, for the PyPI starter. An item is known by the first part of its id.
  const graph = env.b.fromTemplate('testPypi'), list = makeChecklist(graph, env.b.compile(graph), null, env.b.PUBLISH).items;
  const fromList = (id: string): PickItem => ({ id, text: list.find((i) => i.id.split(':')[0] === id)!.title });
  const need = ['pypi-env', 'pypi-branch', 'pypi-pending'];
  return {
    id: 'trusted-publishing',
    why: 'Many people save a password on GitHub to put their package on PyPI. That is like a house key under the door mat: someone can find it and publish bad code with your name. In this lab you publish without a saved password.',
    words: [
      { word: 'PyPI', means: 'The website where people get Python **packages**. A package is code that other people can install. You **publish** it when you put it there.' },
      { word: 'Token', means: 'A long password for programs. When you save it on GitHub, GitHub calls it a **secret**.' },
      { word: 'Trusted publishing', means: 'You tell PyPI which workflow it can trust. Then you do not need a saved token.' },
      { word: 'Identity token', means: 'A short letter from GitHub that says which workflow is running. In the file it is called `id-token`.' },
      { word: 'Permission', means: 'What a job may do. You write it below `permissions:`. A **job** is one part of a workflow.' },
      { word: 'Environment', means: 'A name in the settings of your code on GitHub. A job can use it, and you can add rules to it.' },
    ],
    learn: [
      {
        text: 'On the right is a workflow, a file that tells GitHub what to do. It publishes a package.\n`actions/checkout` gets your code. You need it when a step uses your files.\n`on: workflow_dispatch` means that you start it by hand. `pipx run build` makes the package. The step below it puts the package on PyPI.\nTo log in, it uses a token that is saved on GitHub. You see it in the last line, behind `password:`.\nThe token works from any computer, until you remove it.',
        work: { kind: 'file', name: 'release.yml', text: small },
        show: [{ text: 'password:' }],
        pick: { ask: 'What can go wrong with a saved token?', options: ['Someone can steal it and publish with your name.', 'It works only one time.', 'PyPI does not take tokens.'], right: 0, why: 'Yes. With trusted publishing, no token is saved. GitHub tells PyPI which workflow is running. Then PyPI gives the workflow a token that works only for a short time.' },
      },
      {
        text: 'Let us take the saved token out. Delete the last two lines of the file, `with:` and `password:`.',
        show: [{ text: 'with:' }],
        look: 'delete `with:` and the line with `password:`.',
        sees: (c) => !!c.file && !/^\s*with:/m.test(c.file.text) && all(validFile(c.file), () => clean(c.file!, 'long-lived-token'), () => noSecret(c.file!), () => when(!!publishStep(c.file!), 'gone')).mark === 'pass',
      },
      {
        text: 'The saved token is gone. Now the job needs the short letter from GitHub, the identity token. The job must have the permission to ask for it.\nClick at the end of the line `runs-on: ubuntu-latest` and press Enter. Write these two lines. Start the first one with 4 spaces and the second one with 6:\n`permissions:`\n`id-token: write`',
        show: [{ text: 'runs-on:' }],
        look: 'give the job `publish` the permission `id-token: write`.',
        sees: (c) => !!c.file && all(validFile(c.file), () => clean(c.file!, 'long-lived-token'), () => noSecret(c.file!), () => identity(c.file!), () => onlyPublish(c.file!), () => when(!!publishStep(c.file!), 'gone')).mark === 'pass',
      },
      {
        text: 'The file is ready. But PyPI does not know your workflow yet. You tell PyPI about it on its website. PyPI calls this a **trusted publisher**.\nYou write who owns the code on GitHub, and what the project is called there. You also write the name of the workflow file. An environment is a name for a place with its own rules, such as who must say yes first. If your job uses one, you write that too.\nFor the workflow file, PyPI wants only the name of the file. It does not want the folders in front of it.',
        pick: { ask: 'Your workflow is `.github/workflows/release.yml`. What do you write on PyPI?', options: ['`.github/workflows/release.yml`', '`Publish`', '`release.yml`'], right: 2, why: 'Yes. You write the name of the file, without the folders.' },
      },
      {
        text: 'Is your project new, and not on PyPI yet? You can use trusted publishing for it too.\nThere is no page for your project yet. So you add the publisher in your PyPI account. PyPI calls it a **pending** publisher. Pending means that it waits. Your first upload then makes the project.\nPyPI asks for the same things as before. It also needs to know what the new project is called.',
        pick: { ask: 'What do you write for a new project that you did not write before?', options: ['A password for the project.', 'The name of the project on PyPI.', 'The number of the first version.'], right: 1, why: 'Yes. But be careful: PyPI does not keep this name for you. Until your first upload, another person can take it.' },
      },
    ],
    goodToKnow: ['PyPI does not make you use an environment, but it says that you really should. On GitHub you can then add rules. One rule can be: a person must say yes before each publish.'],
    parts: [
      {
        kind: 'file', name: 'release.yml',
        story: `This workflow has two jobs. The job \`test\` runs the tests. The job \`publish\` waits for it, and then publishes to PyPI with a saved token.\nChange the file to trusted publishing. This is the wish list:\nNo saved token is left.\nOnly the publish job can ask for an identity token.\nThe publish job uses the environment \`${ENVIRONMENT}\`.\nThe publish job still waits for the tests.\nThe package is still built and published.`,
        text: file('', TOKEN), answer: file(AT + RIGHT, ''),
        reqs: [
          { id: 'valid', kind: 'valid', text: 'GitHub can read the file.', check: validFile, hints: ['The spaces at the start of a line are important here. They say what belongs together.', 'The text behind **Not yet** names a line of the file. Look at that line.', 'Start `permissions:` and `environment:` with 4 spaces, the same as `runs-on:`.'] },
          { id: 'rules', kind: 'rule', text: 'The publish step uses no saved token.', check: (c) => clean(c, 'long-lived-token'), where: (c) => { const f = c.report.findings.find((x) => x.rule === 'long-lived-token'); return f ? { line: f.line } : null; }, hints: ['With trusted publishing, the step needs no password.', 'In the job `publish`, look at the last two lines.', 'Delete `with:` and `password:` at the end of the file.'] },
          { id: 'identity', kind: 'file', text: `The publish job can ask GitHub for an identity token, and it uses the environment \`${ENVIRONMENT}\`.`, check: (c) => all(identity(c), () => environment(c)), where: (c) => lineOf(c, publishJob(c)), hints: ['The job needs a permission to ask for the letter from GitHub. It also needs the name of the environment.', 'Look at the lines of the job `publish`, beside `runs-on:`. It has no `permissions:` and no `environment:` yet.', `Below \`runs-on: ubuntu-latest\` in the job \`publish\`, add \`environment: ${ENVIRONMENT}\` and \`permissions:\`, both with 4 spaces in front. Below \`permissions:\`, add \`contents: read\` and \`id-token: write\` with 6 spaces in front.`] },
          { id: 'keeps', kind: 'keeps', text: 'The test job still runs `pytest`. The publish job still builds the package and publishes it to PyPI.', check: keeps, where: (c) => lineOf(c, publishStep(c) ?? publishJob(c)), hints: ['The work of the jobs stays the same.', 'Look at the steps of both jobs. Is one of them gone?', 'Keep `pytest` in the test job. Keep `pipx run build` and `pypa/gh-action-pypi-publish` in the publish job, in this order.'] },
          { id: 'wait', hidden: true, kind: 'rule', text: 'The tests fail. Nothing must be published.', check: (c) => clean(c, 'publish-order'), where: (c) => lineOf(c, publishJob(c)), hints: ['Two jobs start at the same time, when nothing tells one of them to wait.', 'Look at the first lines of the job `publish`. Does one of them name the other job?', 'Write `needs: test` in the job `publish`, with 4 spaces in front.'] },
          { id: 'only', hidden: true, kind: 'file', text: 'The test job runs a bad program. That program must not be able to ask for an identity token.', check: onlyPublish, where: (c) => { const at = c.text.search(/id-token/); return at < 0 ? null : { line: c.text.slice(0, at).split('\n').length }; }, hints: ['What stands at the top of the file goes to every job. Who really needs the letter from GitHub?', 'Look for `id-token` in the whole file. It should be there only one time.', 'Write `id-token: write` only below the `permissions:` of the job `publish`. Delete it in every other place.'] },
          { id: 'secret', hidden: true, kind: 'file', text: 'The saved token has another name in `env`. The publish job must not be able to read it there.', check: noSecret, where: (c) => { const at = c.text.search(/secrets\s*[.[]/); return at < 0 ? null : { line: c.text.slice(0, at).split('\n').length }; }, hints: ['A key that nobody uses can still be stolen.', 'Look for the word `secrets` in the whole file.', 'Delete every line that has `secrets.PYPI_API_TOKEN` in it.'] },
        ],
      },
      {
        kind: 'pick',
        story: `The file is ready. Now you do the settings on the websites. This is what we know:\nYour project is new. It is **not on PyPI yet**.\nThe workflow uses trusted publishing and the environment \`${ENVIRONMENT}\`.\nOnly your default branch may publish. That is the main copy of your code, often called main.\nTick everything you must do before the workflow runs for the first time. Do not tick the rest.`,
        items: [
          fromList('pypi-env'),
          { id: 'token', text: 'Save a PyPI token on GitHub, as the secret `PYPI_API_TOKEN`' },
          fromList('pypi-pending'),
          { id: 'npm', text: 'Make a token for npm (a website for JavaScript packages)' },
          { id: 'trust', text: 'Old project: add a trusted publisher on its page on pypi.org' },
          fromList('pypi-branch'),
          { id: 'crates', text: 'Make a token for crates.io (a website for Rust packages)' },
        ],
        answer: need,
        reqs: [{
          id: 'setup', kind: 'setup', text: 'Everything that the first run needs has a tick. Nothing else has a tick.',
          check: (ids) => {
            const left = need.some((x) => !ids.includes(x)), extra = ids.some((x) => !need.includes(x));
            return left && extra ? no('Something that the first run needs has no tick. Something that it does not need has a tick.') : left ? no('Something that the first run needs has no tick.') : when(!extra, 'Something that the first run does not need has a tick.');
          },
          hints: ['Think of both websites. GitHub must have the environment that your job uses. PyPI must know which workflow it can trust.', 'You need two things on GitHub and one thing on pypi.org. None of them is a token.', 'Tick **Add the environment on GitHub**, **Let only your default branch use the environment** and **New project: add a pending publisher on pypi.org**.'],
        }],
      },
    ],
  };
}
