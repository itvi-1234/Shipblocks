import { failedRuns } from '../logs/failed-runs.ts';
import { END, exit, NPM_LOG, pieces, run, text } from '../logs/parts.ts';
import type { Env, Lab } from '../types.ts';

const CHECKOUT = 'actions/checkout', NODE = 'actions/setup-node', DOWN = 'actions/download-artifact';
const LAST = 'Cleaning up orphan processes';

export function make(env: Env): Lab {
  const { use, job, checkout } = pieces(env);
  // Each log is a bit longer than the one before it: about 10, 15, 17 and 60 lines.
  const noLock = text('2026-11-12T10:05:14Z', 'Complete job name: test', 'Syncing repository: example/red-kettle', ...use(NODE, 'node-version: 24', 'cache: npm'),
    '##[error]Dependencies lock file is not found in /home/runner/work/red-kettle/red-kettle. Supported file patterns: package-lock.json,npm-shrinkwrap.json,yarn.lock', 'Post job cleanup.', LAST);
  const wrongType = text('2026-11-12T11:20:41Z', 'Complete job name: build', ...run('npm run lint'), 'src/steam.js', '  8:5  warning  Unused name', '1 problem (0 errors, 1 warning)',
    ...run('npm run build'), 3, "src/boil.ts(14,7): error TS2322: Type 'string' is not assignable to type 'number'.", exit(2), LAST);
  const killed = text('2026-11-14T08:31:57Z', 'Complete job name: test', 'Syncing repository: example/red-kettle', ...run('npm test'), '', '> red-kettle@1.0.0 test', '> node --test', '', '✔ boils a cup (4.1ms)', '✔ boils two cups (6.8ms)', '✔ stops when it is empty (2.2ms)', 47, '/home/runner/work/_temp/a7.sh: line 1:  1998 Killed                  npm test', exit(137), 'Post job cleanup.', LAST);
  const twoJobs = text('2026-11-13T15:48:03Z', ...job('build', [CHECKOUT]), ...checkout('red-kettle'), ...run('npm publish --dry-run'), 'npm error code EPRIVATE', 'npm error This package has been marked as private', "npm error Remove the 'private' field from the package.json to publish it.", NPM_LOG, exit(1), ...END, 8,
    'Complete job name: deploy', ...use(DOWN, 'name: site'), 'Downloading single artifact', '##[error]Unable to download artifact(s): Artifact not found for name: site', LAST);
  return {
    id: 'read-a-log',
    why: 'Sooner or later, a run of your workflow fails. GitHub then shows you a log, and it can be very long. In this lab you learn to find the one line that says what went wrong.',
    words: [
      { word: 'Workflow', means: 'A file with a list of things GitHub does for you, such as running your tests. One time that GitHub does them is called a **run**.' },
      { word: 'Job', means: 'One part of a run. It works on one computer, called a **runner**. A run can have more than one job.' },
      { word: 'Log', means: 'The text that a run writes while it works. It is like a diary of the run.' },
      { word: 'Package', means: 'Code from other people that your project uses. npm is a tool that installs packages. It can also **publish** your own, so that others can install it.' },
      { word: 'Lock file', means: 'A file such as `package-lock.json`. It says exactly which version of each package to install.' },
      { word: 'Exit code', means: 'The number that a command gives when it ends. 0 means that all went well. Other numbers mostly mean that something failed.' },
    ],
    goodToKnow: ['On GitHub you do not have to search the whole log. The page of a run opens the part that failed by itself.'],
    learn: [
      {
        text: 'This is the log of a run that failed. It is a very short one. The numbers on the left only count the lines.\nRead from the last line upwards. The last two lines only clean up. Above them is one long line that says what went wrong. It has the names of some files in it.',
        work: { kind: 'log', text: noLock },
        show: [{ text: LAST }],
        pick: { ask: 'What stopped this run?', options: ['A test failed.', 'GitHub could not get the code.', 'There is no lock file in the project.'], right: 2, why: 'Yes. The line says "lock file is not found". It also names the files that it looked for, such as `package-lock.json`.' },
      },
      {
        text: 'This log is a bit longer. The word "error" is not always bad news. One line says "0 errors, 1 warning". A warning says that something is not perfect. The run went on after it.\nLook for the other lines near the end. Which one tells you what is really wrong?',
        work: { kind: 'log', text: wrongType },
        show: [{ text: '0 errors, 1 warning' }],
        pick: { ask: 'Which line holds the real error?', options: ['The one with `error TS2322`.', 'The one with `0 errors, 1 warning`.', 'The one with `exit code 2`.'], right: 0, why: 'Yes. It names the file, the place in the file and the problem. The line with the exit code only says that something failed. It does not say why.' },
      },
      {
        text: 'Some errors do not explain themselves. Near the end of this log, one line has the word **Killed**. The next line says exit code 137.\nLook also at the lines before them. Three tests passed. There is no line that says that a test failed.',
        work: { kind: 'log', text: killed },
        show: [{ text: 'Killed' }],
        pick: { ask: 'What does exit code 137 mean here?', options: ['137 tests failed.', 'The command `npm test` does not exist.', 'The system stopped the command. Most likely the memory was full.'], right: 2, why: 'Yes. A runner has only so much memory. When it is full, the system stops a command to get memory back. On a runner, that is nearly always what 137 means.' },
      },
      {
        text: 'This log is long, like a real one. You do not have to read all of it. Most lines only say what the runner does.\nIt has two jobs, one below the other. Both have an error.\nThe first job is called **build**. Go down from its name until you see lines that begin with **npm error**.\nThe second job is called **deploy**. It needs files with the name `site` from the first job. Its error is in the line above the last one.',
        work: { kind: 'log', text: twoJobs },
        show: [{ text: 'Complete job name: build' }],
        pick: { ask: 'Which error do you fix first?', options: ['The last one. The files named `site` are missing.', 'The first one. npm does not publish a package that is marked as private.', 'Both. They have nothing to do with each other.'], right: 1, why: 'Yes. The first job stopped, so it did not save its files. That is why the second job could not find them. The first error made the second one.' },
      },
    ],
    parts: [{
      kind: 'log',
      story: 'Five runs failed. Find out why.\nIn each log, click a line of the error that stopped the run. Then choose the cause.\nA log can have more than one error. The first real one counts.',
      pool: failedRuns(env), count: 5,
      hint: 'Read from the top. Go past warnings, tests that passed and lines such as "0 errors". Stop at the first line that says why something failed. Errors below it often happen only because of the first one.',
    }],
  };
}
