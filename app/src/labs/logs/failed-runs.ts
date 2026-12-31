// The logs of "Read a failed run". Each one has a line with the word "error" that is not the
// problem, then the error that stopped the run, then more lines.
import { END, entry, exit, NPM_CI, NPM_LOG, pieces, run } from './parts.ts';
import type { Env, LabLog } from '../types.ts';

const CHECKOUT = 'actions/checkout', NODE = 'actions/setup-node', UP = 'actions/upload-artifact', DOWN = 'actions/download-artifact';

export function failedRuns(env: Env): LabLog[] {
  const { use, job, checkout, node } = pieces(env);
  const start = (project: string, title: string, more: string[] = [], rights?: string[]): string[] => [...job(title, [CHECKOUT, NODE, ...more], rights), ...checkout(project), ...node()];
  // A later job that wanted the files of the job that failed.
  const noFiles = (title: string, files: string): string[] => [
    ...job(title, [DOWN]), ...use(DOWN, `name: ${files}`), 'Downloading single artifact', `##[error]Unable to download artifact(s): Artifact not found for name: ${files}`,
    '        Please ensure that your artifact is not expired and the artifact was uploaded using a compatible version of toolkit/upload-artifact.', 'Cleaning up orphan processes',
  ];
  return [
    entry({ id: 'paper-boat', rule: 'npm-lock-out-of-sync', wrong: ['npm-no-lock', 'npm-eresolve', 'npm-missing-script'], at: '2026-11-03T09:14:02Z' },
      [...start('paper-boat', 'test', [UP]), ...run('node scripts/check-names.mjs'), 'Checking 48 files', 'Done: 0 errors, 2 long names', ...run('npm ci'), 2,
        'npm warn EBADENGINE Unsupported engine {', "npm warn EBADENGINE   package: 'fold-lines@2.0.0',", "npm warn EBADENGINE   required: { node: '18 || 20' },", 'npm warn EBADENGINE }'],
      ['npm error code EUSAGE', 'npm error', 'npm error `npm ci` can only install packages when your package.json and package-lock.json are in sync. Please update your lock file with `npm install` before continuing.',
        'npm error', 'npm error Missing: tiny-sail@1.3.0 from lock file', 'npm error Invalid: lock file\'s fold-lines@1.9.2 does not satisfy fold-lines@2.0.0', 'npm error', 'npm error Clean install a project', 'npm error', 'npm error Usage:', 'npm error npm ci', 'npm error', 'npm error Run "npm help ci" for more info'],
      [NPM_LOG, exit(1), ...use(UP, 'name: coverage', 'path: coverage/', 'if-no-files-found: warn'), '##[warning]No files were found with the provided path: coverage/. No artifacts will be uploaded.', ...END]),

    entry({ id: 'slow-train', rule: 'npm-no-lock', wrong: ['npm-lock-out-of-sync', 'npm-eresolve', 'npm-network'], at: '2026-10-21T16:40:37Z' },
      [...start('slow-train', 'build', [UP]), ...run('ls', 'node tools/spell.mjs README.md'), 'README.md', 'package.json', 'src', 'tools', 'README.md: 0 spelling errors', ...run('npm ci'), 1],
      ['npm error code EUSAGE', 'npm error', 'npm error The `npm ci` command can only install with an existing package-lock.json or', 'npm error npm-shrinkwrap.json with lockfileVersion >= 1. Run an install with npm@5 or', 'npm error later to generate a package-lock.json file, then try again.',
        'npm error', 'npm error Clean install a project', 'npm error', 'npm error Usage:', 'npm error npm ci', 'npm error', 'npm error Run "npm help ci" for more info'],
      [NPM_LOG, exit(1), ...END, 14, ...noFiles('deploy', 'site')]),

    entry({ id: 'garden-plan', rule: 'npm-missing-script', wrong: ['npm-no-lock', 'npm-eresolve', 'npm-private-flag'], at: '2026-12-01T07:55:10Z' },
      [...start('garden-plan', 'build', [UP]), ...NPM_CI, ...run('npm test'), '', '> garden-plan@0.8.0 test', '> node --test', '', '✔ draws an empty map (3.1ms)', '✔ shows an error for a bad address (1.8ms)', '✔ keeps the zoom (2.2ms)', 'ℹ tests 3', 'ℹ pass 3', 'ℹ fail 0', ...run('npm run bundle')],
      ['npm error Missing script: "bundle"', 'npm error', 'npm error To see a list of scripts, run:', 'npm error   npm run'],
      [NPM_LOG, exit(1), ...END, 11, ...noFiles('preview', 'bundle')]),

    entry({ id: 'tea-timer', rule: 'npm-eresolve', wrong: ['npm-lock-out-of-sync', 'npm-missing-script', 'npm-network'], at: '2026-11-17T12:03:48Z' },
      [...start('tea-timer', 'test'), ...run('npx --no-install node tools/lint-css.mjs'), 'src/clock.css', '  12:3  warning  Unknown colour name', '1 problem (0 errors, 1 warning)', ...run('npm install --no-audit'), 4,
        'npm warn deprecated old-clock@1.0.6: This package is no longer kept up to date.'],
      ['npm error code ERESOLVE', 'npm error ERESOLVE unable to resolve dependency tree', 'npm error', 'npm error While resolving: tea-timer@3.2.0', 'npm error Found: react@19.0.0', 'npm error node_modules/react', 'npm error   react@"^19.0.0" from the root project', 'npm error',
        'npm error Could not resolve dependency:', 'npm error peer react@"^18.0.0" from round-dial@2.4.1', 'npm error node_modules/round-dial', 'npm error   round-dial@"^2.4.1" from the root project', 'npm error', 'npm error Fix the upstream dependency conflict, or retry', 'npm error this command with --force or --legacy-peer-deps', 'npm error to accept an incorrect (and potentially broken) dependency resolution.'],
      [NPM_LOG, exit(1), ...run('cat coverage/summary.txt'), 'cat: coverage/summary.txt: No such file or directory', exit(1), ...END]),

    entry({ id: 'snow-report', rule: 'npm-network', wrong: ['npm-lock-out-of-sync', 'npm-bad-token', 'npm-eresolve'], at: '2026-12-09T22:31:05Z' },
      [...start('snow-report', 'test (24)'), ...run('node scripts/check-links.mjs'), 'docs/start.md  14 links', 'docs/areas.md  9 links', '23 links, 0 errors', ...run('npm ci'), 71,
        'npm warn deprecated snow-icons@1.1.0: Renamed to winter-icons.'],
      ['npm error code ECONNRESET', 'npm error network aborted', 'npm error network This is a problem related to network connectivity.', 'npm error network In most cases you are behind a proxy or have bad network settings.', 'npm error network', "npm error network If you are behind a proxy, please make sure that the", "npm error network 'proxy' config is set properly.  See: 'npm help config'"],
      [NPM_LOG, exit(1), ...run('npm run report-status'), '', '> snow-report@5.0.2 report-status', '> node scripts/status.mjs', '', "Error: Cannot find package 'winter-icons' imported from /home/runner/work/snow-report/snow-report/scripts/status.mjs", exit(1), ...END]),

    entry({ id: 'stone-path', rule: 'gh-action-not-found', wrong: ['gh-action-file', 'gh-not-accessible', 'gh-artifact'], at: '2026-10-08T10:20:19Z' },
      [...start('stone-path', 'lint'), ...run('node tools/lint.mjs src'), 'Read 31 files', '0 errors, 4 warnings', ...END, 6, ...job('test', [CHECKOUT]).slice(0, -1)],
      ['##[error]Unable to resolve action `example/setup-path@v9`, unable to find version `v9`'],
      [9, ...noFiles('report', 'test-results')]),

    entry({ id: 'lamp-post', rule: 'gh-action-file', wrong: ['gh-artifact', 'gh-cache-lock', 'gh-no-login'], at: '2026-11-26T14:08:51Z' },
      [...job('build', [NODE, UP]), ...node(), ...run('node --version', 'npm --version'), 'v24.11.0', '11.6.1', ...run('echo "Build of $GITHUB_REF_NAME, stop on error: $STOP"'), 'Build of main, stop on error: yes',
        '##[group]Run ./.github/actions/build', 'with:', '  target: web', '##[endgroup]'],
      ["##[error]Can't find 'action.yml', 'action.yaml' or 'Dockerfile' under '/home/runner/work/lamp-post/lamp-post/.github/actions/build'. Did you forget to run actions/checkout before running your local action?"],
      [...use(UP, 'name: web', 'path: dist/', 'if-no-files-found: error'), '##[error]No files were found with the provided path: dist/. No artifacts will be uploaded.', 'Cleaning up orphan processes']),

    entry({ id: 'river-clock', rule: 'gh-invalid-workflow', wrong: ['gh-environment', 'gh-action-not-found', 'gh-billing'], at: '2026-12-14T08:47:33Z' },
      [...start('river-clock', 'start the deploy', [], ['Actions: write', 'Contents: read', 'Metadata: read']), ...run('./scripts/start-deploy.sh deploy.yml', './scripts/say-done.sh'),
        'Stop on the first error: yes', 'Asking GitHub to start deploy.yml on main', 5, 'Waiting for the new run', 5, 'The new run has ended: failure', 'What its page says:'],
      ['  Invalid workflow file: .github/workflows/deploy.yml#L27', '  You have an error in your yaml syntax on line 27'],
      ['No job of deploy.yml was started.', 'Error: the deploy did not run', exit(1), ...run('curl --fail --silent --show-error https://river-clock.example/version'), 'curl: (22) The requested URL returned error: 404', exit(22), ...END]),

    entry({ id: 'big-puzzle', rule: 'gh-memory', wrong: ['gh-timeout', 'gh-disk', 'gh-billing'], at: '2026-10-30T18:22:44Z' },
      [...start('big-puzzle', 'test'), ...NPM_CI, ...run('npm test'), '', '> big-puzzle@1.12.0 test', '> node --test', '', '✔ solves a small puzzle (12.4ms)', '✔ gives an error for a missing piece (2.9ms)', 38, '✔ solves 1000 pieces (38112.6ms)', 64],
      ['/home/runner/work/_temp/5c1e.sh: line 1:  2154 Killed                  npm test', exit(137)],
      [...run('node scripts/upload-times.mjs'), 'Error: times.json is not there', exit(1), ...END]),

    entry({ id: 'photo-wall', rule: 'gh-disk', wrong: ['gh-memory', 'gh-timeout', 'gh-cache-lock'], at: '2026-11-11T11:11:26Z' },
      [...job('image', [CHECKOUT]), ...checkout('photo-wall'), ...run('docker build --tag photo-wall .'), '#0 building with "default" instance using docker driver', '#1 [internal] load build definition from Dockerfile', '#1 DONE 0.0s', '#5 [2/6] WORKDIR /app', '#5 DONE 0.1s',
        '#7 [4/6] RUN npm ci && npm run check', 41, '#7 40.82 Checked 212 files: 0 errors', '#7 DONE 41.3s', '#8 [5/6] COPY photos ./photos', 95],
      ['#8 ERROR: failed to copy files: copy file range failed: no space left on device', '------', ' > [5/6] COPY photos ./photos:', '------', 'ERROR: failed to solve: failed to copy files: copy file range failed: no space left on device'],
      [exit(1), ...run('docker push registry.example/photo-wall'), 'Using default tag: latest', 'The push refers to repository [registry.example/photo-wall]', 'An image does not exist locally with the tag: registry.example/photo-wall', exit(1), ...END]),

    entry({ id: 'chess-club', rule: 'gh-timeout', wrong: ['gh-memory', 'gh-disk', 'gh-billing'], at: '2026-12-03T13:36:09Z' },
      [...start('chess-club', 'browser tests', [UP]), ...NPM_CI, ...run('npm run test:browser'), '', '> chess-club@2.6.1 test:browser', '> node tests/browser.mjs', '', 'Server is ready on port 4173', '✓ opens the board (812ms)', '✓ shows an error when the move is wrong (640ms)', 'Waiting for the second player', 890],
      ["##[error]The action 'Browser tests' has timed out after 15 minutes."],
      [...use(UP, 'name: pictures', 'path: tests/pictures/', 'if-no-files-found: warn'), '##[warning]No files were found with the provided path: tests/pictures/. No artifacts will be uploaded.', ...END.slice(0, -1), 'Cleaning up orphan processes', 'Terminate orphan process: pid (2287) (node)']),

    entry({ id: 'book-swap', rule: 'gh-not-accessible', wrong: ['gh-no-login', 'gh-oidc', 'gh-push-protected'], at: '2026-10-15T15:02:58Z' },
      [...start('book-swap', 'size note'), ...NPM_CI, ...run('npm run size'), '', '> book-swap@4.1.0 size', '> node scripts/size.mjs', '', 'main.js 41.2 kB, 0.3 kB more', 'Size check: no errors', ...run('gh pr comment "$PR" --body-file size.md')],
      ['GraphQL: Resource not accessible by integration (addComment)'],
      [exit(1), ...run('cat note-link.txt'), 'cat: note-link.txt: No such file or directory', exit(1), ...END]),
  ];
}
