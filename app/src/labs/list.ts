// The labs, in the order of the page. What a lab holds is in defs/<id>.ts.
export type Work = 'Builder' | 'File' | 'Log' | 'Pick' | 'Order';
export interface LabInfo {
  id: string;
  title: string;
  // One or two sentences: what the lab teaches.
  idea: string;
  minutes: number;
  work: Work[];
  sources: { label: string; href: string }[];
}
export interface Level { id: string; title: string; about: string; labs: LabInfo[] }

const DOCS = 'https://docs.github.com/en/';
const gh = (label: string, path: string): { label: string; href: string } => ({ label, href: DOCS + path });
const SYNTAX = gh('Workflow syntax', 'actions/reference/workflows-and-actions/workflow-syntax');
const EVENTS = gh('Events that start workflows', 'actions/reference/workflows-and-actions/events-that-trigger-workflows');

export const LEVELS: Level[] = [
  {
    id: 'basics', title: 'First steps', about: 'Start here if GitHub Actions is new for you.',
    labs: [
      { id: 'blocks', title: 'Meet the blocks', idea: 'Add blocks, join them with lines, and play them. Start with this lab.', minutes: 20, work: ['Builder'], sources: [gh('Understand GitHub Actions', 'actions/get-started/understand-github-actions'), SYNTAX] },
      { id: 'events', title: 'When does a workflow run?', idea: 'A push or a pull request can start your tests. You choose which ones do.', minutes: 15, work: ['Builder'], sources: [EVENTS, SYNTAX, gh('Run a workflow by hand', 'actions/how-tos/manage-workflow-runs/manually-run-a-workflow')] },
      { id: 'file', title: 'Read the file', idea: 'The blocks write a file. Learn what its lines mean, and why the spaces matter.', minutes: 15, work: ['File'], sources: [SYNTAX, gh('Understand GitHub Actions', 'actions/get-started/understand-github-actions')] },
      { id: 'read-a-log', title: 'Read a failed run', idea: 'A failed run has a long log. Learn to find the one line that says what went wrong.', minutes: 20, work: ['Log'], sources: [gh('See the logs of a run', 'actions/how-tos/monitor-workflows/use-workflow-run-logs')] },
      { id: 'jobs', title: 'Two jobs at the same time', idea: 'Each job gets its own new computer. A job can also wait for other jobs.', minutes: 20, work: ['Builder'], sources: [gh('Use jobs', 'actions/how-tos/write-workflows/choose-what-workflows-do/use-jobs'), gh('GitHub-hosted runners', 'actions/concepts/runners/github-hosted-runners'), gh('Store and share data', 'actions/tutorials/store-and-share-data')] },
    ],
  },
  {
    id: 'solid', title: 'Better checks', about: 'Many versions, faster runs, a database, and when a job must run or stop.',
    labs: [
      { id: 'matrix', title: 'Test on many versions', idea: 'Run the same tests on many versions of Node.js, on Linux and on Windows.', minutes: 15, work: ['Builder'], sources: [SYNTAX] },
      { id: 'cache', title: 'Do not download everything again', idea: 'A cache saves time, but it can be gone. Saved files bring work from one job to the next.', minutes: 20, work: ['Builder'], sources: [gh('Caching', 'actions/reference/workflows-and-actions/dependency-caching'), { label: 'npm ci', href: 'https://docs.npmjs.com/cli/v11/commands/npm-ci' }] },
      { id: 'database', title: 'Tests that need a database', idea: 'GitHub can start a database beside one job. It is gone when the job ends.', minutes: 15, work: ['Builder'], sources: [gh('Service containers', 'actions/tutorials/use-containerized-services/use-docker-service-containers')] },
      { id: 'conditions', title: 'Run a job only sometimes', idea: 'You write a small question. If the answer is yes, the job runs.', minutes: 15, work: ['Builder'], sources: [SYNTAX] },
      { id: 'limits', title: 'Stop old and stuck runs', idea: 'Stop a run that nobody needs any more. Give every job a time limit.', minutes: 15, work: ['File'], sources: [gh('Control concurrency', 'actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency'), SYNTAX] },
    ],
  },
  {
    id: 'security', title: 'Security', about: 'Keys, secrets, strangers and code from other people.',
    labs: [
      { id: 'rights', title: 'Give each job a small key', idea: 'A job can do only what its permissions say. Give each job only what it needs.', minutes: 15, work: ['Builder'], sources: [gh('Use the token of a run', 'actions/tutorials/authenticate-with-github_token'), SYNTAX] },
      { id: 'secrets', title: 'Keep your secrets out of the log', idea: 'A secret can end up in the log by mistake. Learn to use one without showing it.', minutes: 20, work: ['File'], sources: [gh('Secure use', 'actions/reference/security/secure-use')] },
      { id: 'untrusted-text', title: 'Text from strangers is not a command', idea: 'Anyone can write a title. Show it, but never run it.', minutes: 15, work: ['File'], sources: [gh('Script injections', 'actions/concepts/security/script-injections')] },
      { id: 'forks', title: 'Code from strangers', idea: 'A pull request can bring code from a stranger. Keep your secrets away from it.', minutes: 20, work: ['Pick', 'File'], sources: [gh('Use pull_request_target safely', 'actions/reference/security/securely-using-pull_request_target')] },
      { id: 'pins', title: 'Say exactly which code you trust', idea: 'An action can change. A commit id always means the same code.', minutes: 20, work: ['File'], sources: [gh('Secure use', 'actions/reference/security/secure-use'), gh('Dependabot for actions', 'code-security/how-tos/secure-your-supply-chain/secure-your-dependencies/auto-update-actions'), gh('Lock file for actions', 'actions/concepts/security/workflow-dependency-lockfiles')] },
      { id: 'trusted-publishing', title: 'Publish without a saved password', idea: 'PyPI can trust your workflow, so you save no token.', minutes: 20, work: ['File', 'Pick'], sources: [{ label: 'Use a trusted publisher', href: 'https://docs.pypi.org/trusted-publishers/using-a-publisher/' }, { label: 'Add one', href: 'https://docs.pypi.org/trusted-publishers/adding-a-publisher/' }, { label: 'For a new project', href: 'https://docs.pypi.org/trusted-publishers/creating-a-project-through-oidc/' }] },
    ],
  },
  {
    id: 'release', title: 'Release', about: 'Publish only good versions, and prove where they come from.',
    labs: [
      { id: 'gate', title: 'Publish only when all is well', idea: 'Your package goes out only from main, and only when all checks passed.', minutes: 20, work: ['Builder'], sources: [{ label: 'npm trusted publishing', href: 'https://docs.npmjs.com/trusted-publishers' }, SYNTAX] },
      { id: 'release-twice', title: 'Start a release two times', idea: 'You can use a version number only once. See what happens the second time.', minutes: 20, work: ['Builder', 'Log'], sources: [{ label: 'npm unpublish rules', href: 'https://docs.npmjs.com/policies/unpublish' }, { label: 'PyPI: file already there', href: 'https://docs.pypi.org/publishing/troubleshooting/' }, { label: 'crates.io', href: 'https://doc.rust-lang.org/cargo/reference/publishing.html' }, { label: 'Maven Central', href: 'https://central.sonatype.org/faq/can-i-change-a-component/' }] },
      { id: 'attest', title: 'Prove that a file is yours', idea: 'Pack your project once, add a proof, and give people that same file.', minutes: 20, work: ['Builder'], sources: [gh('Artifact attestations', 'actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations')] },
      { id: 'image', title: 'Share your app as an image', idea: 'Look for security problems first. Sign the image only when the scan passed.', minutes: 20, work: ['Builder'], sources: [{ label: 'Sign an image in CI', href: 'https://docs.sigstore.dev/quickstart/quickstart-ci/' }] },
    ],
  },
  {
    id: 'finals', title: 'Finals', about: 'Use everything you learned.',
    labs: [
      { id: 'final-pipeline', title: 'Build it all yourself', idea: 'Tests, lint, publishing and an alert in one workflow. There are no hints and no answer.', minutes: 30, work: ['Builder'], sources: [SYNTAX] },
      { id: 'final-incident', title: 'The night it went wrong', idea: 'A secret token is out, and so is a bad version. What do you do first?', minutes: 10, work: ['Order'], sources: [{ label: 'npm deprecate', href: 'https://docs.npmjs.com/deprecating-and-undeprecating-packages-or-package-versions' }, { label: 'PyPI yank', href: 'https://docs.pypi.org/project-management/yanking/' }, { label: 'cargo yank', href: 'https://doc.rust-lang.org/cargo/commands/cargo-yank.html' }, { label: 'Go modules', href: 'https://go.dev/ref/mod' }] },
    ],
  },
];
export const LABS: LabInfo[] = LEVELS.flatMap((l) => l.labs);
// The labs that people can do now. The others are in the list with a lock and have no page.
// VITE_ALL_LABS=1 opens all of them, to try them before they are out.
const OPEN: readonly string[] = ['blocks', 'events'];
const ALL = (import.meta.env?.VITE_ALL_LABS ?? globalThis.process?.env.VITE_ALL_LABS) === '1';
export const isOpen = (id: string): boolean => ALL || OPEN.includes(id);
export const OPEN_LABS: LabInfo[] = LABS.filter((l) => isOpen(l.id));
export const labById = (id: string): LabInfo | undefined => LABS.find((l) => l.id === id);
export const labFile = (id: string): string => 'labs/' + id + '.html';
// An exercise beside the badges.
export const OUTSIDE = 'final-incident';
