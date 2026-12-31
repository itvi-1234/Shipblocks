// The logs of "A release you can run twice". again: the version or the tag was already there.
// other: it only looks like that.
import { END, entry, exit, NPM_CI, NPM_LOG, pieces, run } from './parts.ts';
import type { Row } from './parts.ts';
import type { Env, LabLog } from '../types.ts';

const CHECKOUT = 'actions/checkout', NODE = 'actions/setup-node', PYTHON = 'actions/setup-python', JAVA = 'actions/setup-java', PYPI = 'pypa/gh-action-pypi-publish', CRATES = 'rust-lang/crates-io-auth-action';
const WRITE = ['Contents: write', 'Metadata: read'], ID = ['Contents: read', 'Id-token: write', 'Metadata: read'];

export function releases(env: Env): LabLog[] {
  const { use, job, checkout, node } = pieces(env);
  const npm = (project: string, rights?: string[]): Row[] => [...job('publish', [CHECKOUT, NODE], rights), ...checkout(project), ...node(), ...NPM_CI];
  const tests = (project: string, version: string, name: string): string[] => [...run('npm test'), '', `> ${project}@${version} test`, '> node --test', '', `✔ ${name} (2.4ms)`, 'ℹ tests 1', 'ℹ pass 1', 'ℹ fail 0'];
  const pack = (project: string, version: string): Row[] => [...run('npm publish --access public'), 2, 'npm notice', `npm notice 📦  @example/${project}@${version}`, 'npm notice Tarball Contents', 'npm notice 1.1kB LICENSE', 'npm notice 2.4kB README.md', 'npm notice 8.7kB dist/index.js', 'npm notice Tarball Details', `npm notice name: @example/${project}`, `npm notice version: ${version}`, 'npm notice Publishing to https://registry.npmjs.org/ with tag latest and public access', 1];
  const crate = (name: string, version: string, test: string): Row[] => [
    ...job('publish', [CHECKOUT, CRATES], ID), ...checkout(name), ...run('cargo test'), '    Updating crates.io index', '   Compiling serde v1.0.228', `   Compiling ${name} v${version} (/home/runner/work/${name}/${name})`, 21, '    Finished `test` profile [unoptimized + debuginfo] target(s) in 21.40s',
    'running 2 tests', `test ${test} ... ok`, 'test reads_a_file ... ok', 'test result: ok. 2 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.01s', ...use(CRATES), ...run('cargo publish'), '    Updating crates.io index'];
  const push = (project: string): string => `error: failed to push some refs to 'https://github.com/example/${project}'`;
  const put = (project: string): string => `npm error 403 403 Forbidden - PUT https://registry.npmjs.org/@example%2f${project} - `;
  const MAYBE = ['npm error 403 In most cases, you or one of your dependencies are requesting', 'npm error 403 a package version that is forbidden by your security policy, or', 'npm error 403 on a server you do not have access to.'];
  const DEPLOYMENT = 'Deployment 5d0c7a3e-4b1f-4c62-9a57-2e8f0b6d1c94';

  return [
    entry({ id: 'kite-string', group: 'again', rule: 'npm-version-exists', wrong: ['npm-no-rights', 'npm-404-publish', 'npm-dist-tag'], at: '2026-11-05T10:12:40Z' },
      [...npm('kite-string', ID), ...tests('kite-string', '1.4.0', 'gives an error for a short string'), ...pack('kite-string', '1.4.0')],
      ['npm error code E403', put('kite-string') + 'You cannot publish over the previously published versions: 1.4.0.', ...MAYBE],
      [NPM_LOG, exit(1), ...END]),

    entry({ id: 'moon-phase', group: 'again', rule: 'pypi-file-exists', wrong: ['pypi-bad-token', 'pypi-name-mismatch', 'pypi-no-files'], at: '2026-10-27T17:33:12Z' },
      [...job('publish', [CHECKOUT, PYTHON, PYPI], ID), ...checkout('moon-phase'), ...use(PYTHON, 'python-version: 3.13'), 'Installed versions', ...run('python -m pytest -v', 'python -m build'), 'collected 2 items', 'tests/test_phase.py::test_error_on_bad_date PASSED                       [ 50%]', 'tests/test_phase.py::test_full_moon PASSED                               [100%]', '2 passed in 0.08s',
        '* Building wheel from sdist', 6, 'Successfully built moon_phase-2.1.0.tar.gz and moon_phase-2.1.0-py3-none-any.whl', ...use(PYPI, 'packages-dir: dist'), 'Checking dist/moon_phase-2.1.0-py3-none-any.whl: PASSED', 'Checking dist/moon_phase-2.1.0.tar.gz: PASSED',
        'Uploading distributions to https://upload.pypi.org/legacy/', 'Uploading moon_phase-2.1.0-py3-none-any.whl', 1],
      ['WARNING  Error during upload. Retry with the --verbose option for more details.', 'ERROR    HTTPError: 400 Bad Request from https://upload.pypi.org/legacy/', "         File already exists ('moon_phase-2.1.0-py3-none-any.whl'). See https://pypi.org/help/#file-name-reuse for more information."],
      [exit(1), ...END]),

    entry({ id: 'seed-box', group: 'again', rule: 'crates-exists', wrong: ['crates-not-owner', 'crates-bad-token', 'crates-rate'], at: '2026-12-02T09:41:55Z' },
      crate('seed-box', '0.3.0', 'gives_an_error_for_an_empty_box'),
      ['error: crate seed-box@0.3.0 already exists on crates.io index'],
      [exit(101), ...END]),

    entry({ id: 'wind-mill', group: 'again', rule: 'maven-exists', wrong: ['maven-401', 'maven-namespace', 'maven-signature-missing'], at: '2026-11-19T14:26:03Z' },
      [...job('publish', [CHECKOUT, JAVA]), ...checkout('wind-mill'), ...use(JAVA, 'distribution: temurin', 'java-version: 21', 'server-id: central'), ...run('mvn --batch-mode deploy'), '[INFO] Scanning for projects...', '[INFO] Building wind-mill 1.0.0', '[WARNING] The file encoding has not been set.', 9, '[INFO] Tests run: 17, Failures: 0, Errors: 0, Skipped: 0', '[INFO] Building jar: /home/runner/work/wind-mill/wind-mill/target/wind-mill-1.0.0.jar',
        '[INFO] --- gpg:3.2.7:sign (sign-artifacts) @ wind-mill ---', `[INFO] Uploaded bundle successfully, deployment name: Deployment, deploymentId: ${DEPLOYMENT.slice(11)}. Deployment will be published automatically`, `[INFO] Waiting until ${DEPLOYMENT} is validated`, 25],
      ['[ERROR] ', '', `${DEPLOYMENT} failed`, 'pkg:maven/com.example/wind-mill@1.0.0:', " - Component with package url: 'pkg:maven/com.example/wind-mill@1.0.0' already exists"],
      ['', '[INFO] ------------------------------------------------------------------------', '[INFO] BUILD FAILURE', '[INFO] ------------------------------------------------------------------------', '[INFO] Total time:  37.918 s', '[ERROR] Re-run Maven using the -X switch to enable full debug logging.', exit(1), ...END]),

    entry({ id: 'ink-pot', group: 'again', rule: 'gh-tag-exists', wrong: ['gh-push-behind', 'gh-tag-protected', 'gh-push-denied'], at: '2026-10-13T08:09:27Z' },
      [...npm('ink-pot', WRITE), ...tests('ink-pot', '3.0.1', 'gives an error for an empty pot'), ...run('VERSION=$(jq -r .version package.json)', 'echo "Version $VERSION"', 'git tag "v$VERSION"', 'git push origin "v$VERSION"'), 'Version 3.0.1', 1, 'To https://github.com/example/ink-pot'],
      [' ! [rejected]        v3.0.1 -> v3.0.1 (already exists)', push('ink-pot'), 'hint: Updates were rejected because the tag already exists in the remote.'],
      [exit(1), ...END]),

    entry({ id: 'sand-castle', group: 'other', rule: 'npm-no-rights', wrong: ['npm-version-exists', 'npm-name-similar', 'npm-scoped-private'], at: '2026-12-10T19:58:31Z' },
      [...npm('sand-castle'), ...tests('sand-castle', '2.0.0', 'gives an error for wet sand'), ...pack('sand-castle', '2.0.0')],
      ['npm error code E403', put('sand-castle') + 'You do not have permission to publish "@example/sand-castle". Are you logged in as the correct user?', ...MAYBE],
      [NPM_LOG, exit(1), ...END]),

    entry({ id: 'bird-call', group: 'other', rule: 'crates-bad-token', wrong: ['crates-exists', 'crates-email', 'crates-metadata'], at: '2026-11-24T06:17:49Z' },
      [...crate('bird-call', '1.2.0', 'gives_an_error_for_silence'), '   Packaging bird-call v1.2.0 (/home/runner/work/bird-call/bird-call)', '    Packaged 9 files, 38.2KiB (11.0KiB compressed)', '   Verifying bird-call v1.2.0 (/home/runner/work/bird-call/bird-call)', 12, '   Uploading bird-call v1.2.0 (/home/runner/work/bird-call/bird-call)'],
      ['error: failed to publish bird-call v1.2.0 to registry at https://crates.io', '', 'Caused by:', '  the remote server responded with an error (status 403 Forbidden): authentication failed'],
      [exit(101), ...END]),

    entry({ id: 'corner-shop', group: 'other', rule: 'gh-push-behind', wrong: ['gh-tag-exists', 'gh-push-protected', 'gh-push-denied'], at: '2026-10-19T12:44:16Z' },
      [...npm('corner-shop', WRITE), ...tests('corner-shop', '5.2.0', 'gives an error for no price'), ...run('npm version minor --no-git-tag-version', 'git commit --all --message "Release"', 'git push origin HEAD:main'), 'v5.3.0', ' 2 files changed, 3 insertions(+), 3 deletions(-)', 1, 'To https://github.com/example/corner-shop'],
      [' ! [rejected]        HEAD -> main (fetch first)', push('corner-shop'), 'hint: Updates were rejected because the remote contains work that you do not', 'hint: have locally. This is usually caused by another repository pushing to', 'hint: the same ref. If you want to integrate the remote changes, use', "hint: 'git pull' before pushing again.", "hint: See the 'Note about fast-forwards' in 'git push --help' for details."],
      [exit(1), ...END]),

    entry({ id: 'cloud-atlas', group: 'other', rule: 'gh-tag-protected', wrong: ['gh-tag-exists', 'gh-no-login', 'gh-push-behind'], at: '2026-12-16T20:05:22Z' },
      [...npm('cloud-atlas', WRITE), ...tests('cloud-atlas', '2.3.0', 'gives an error for clear sky'), ...run('git tag v2.3.0', 'git push origin v2.3.0'), 1],
      ['remote: error: GH013: Repository rule violations found for refs/tags/v2.3.0.', 'remote: Review all repository rules at https://github.com/example/cloud-atlas/rules?ref=refs%2Ftags%2Fv2.3.0', 'remote:', 'remote: - Cannot create ref due to creations being restricted.', 'remote:',
        'To https://github.com/example/cloud-atlas', ' ! [remote rejected] v2.3.0 -> v2.3.0 (push declined due to repository rule violations)', push('cloud-atlas')],
      [exit(1), ...END]),
  ];
}
