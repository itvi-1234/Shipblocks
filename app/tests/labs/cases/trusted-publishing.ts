import { make } from '../../../src/labs/defs/trusted-publishing.ts';
import type { FilePart, PickPart } from '../../../src/labs/types.ts';
import { env } from '../env.ts';
import type { Cases } from '../env.ts';

const lab = make(env), part = lab.parts[0] as FilePart, start = part.text, good = part.answer, need = (lab.parts[1] as PickPart).answer;
const RIGHT = '    permissions:\n      contents: read\n      id-token: write\n', TOKEN = '${{ secrets.PYPI_API_TOKEN }}', PUB = / {6}- uses: pypa\/.*\n/;
const small = (lab.learn[0]!.work as { text: string }).text;
const gone = small.replace(`        with:\n          password: ${TOKEN}\n`, '');
export const cases: Cases = {
  right: [
    { name: 'only the one right, environment with a name', answers: [good.replace('      contents: read\n      id-token', '      id-token').replace('environment: pypi', 'environment:\n      name: pypi'), [...need].reverse()] },
    { name: 'uv build and uv publish', answers: [good.replace('pipx run build', 'uv build').replace(PUB, '      - run: uv publish\n'), null] },
    { name: 'python -m build', answers: [good.replace('pipx run build', 'python -m build'), null] },
    { name: 'uv publish', answers: [good.replace(PUB, '      - run: uv publish\n'), null] },
  ],
  wrong: [
    { name: 'the build step deleted', answers: [good.replace('      - run: pipx run build\n', ''), null], fails: ['keeps'] },
    { name: 'a build that the preview cannot read', answers: [good.replace('pipx run build', 'make build'), null], fails: ['keeps'], cannot: true },
    { name: 'the right for the whole file', answers: [good.replace(RIGHT, '').replace('jobs:\n', 'permissions:\n  id-token: write\njobs:\n'), null], fails: ['only'] },
    { name: 'the right on the test job too', answers: [good.replace('  test:\n', '  test:\n' + RIGHT), null], fails: ['only'] },
    { name: 'no right at all', answers: [good.replace(RIGHT, ''), null], fails: ['identity'] },
    { name: 'every right', answers: [good.replace(RIGHT, '    permissions: write-all\n'), null], fails: ['identity'] },
    { name: 'the token under another name', answers: [good.replace(PUB, (m) => `${m}        with:\n          password: \${{ env.PW }}\n`).replace('    environment', `    env:\n      PW: ${TOKEN}\n    environment`), null], fails: ['secret'] },
    { name: 'the token at the top', answers: [good.replace('jobs:\n', `env:\n  PW: ${TOKEN}\njobs:\n`), null], fails: ['secret'] },
    { name: 'the test command deleted', answers: [good.replace('      - run: pytest\n', ''), null], fails: ['keeps'] },
    { name: 'not waiting for the tests', answers: [good.replace('    needs: test\n', ''), null], fails: ['wait'] },
    { name: 'the token kept', answers: [start.replace('    needs: test\n', '    needs: test\n    environment: pypi\n' + RIGHT), null], fails: ['rules'] },
    { name: 'no environment', answers: [good.replace('    environment: pypi\n', ''), null], fails: ['identity'] },
    { name: 'the publish step deleted', answers: [good.replace(PUB, ''), null], fails: ['keeps'] },
    { name: 'twine without a token', answers: [good.replace(PUB, '      - run: twine upload dist/*\n'), null], fails: ['keeps'], cannot: true },
    { name: 'the stored token ticked', answers: [null, [...need, 'token']], fails: ['setup'] },
    { name: 'the publisher of an existing project', answers: [null, ['pypi-env', 'pypi-branch', 'trust']], fails: ['setup'] },
    { name: 'the branch rule left out', answers: [null, ['pypi-env', 'pypi-pending']], fails: ['setup'] },
  ],
  learn: { 1: { text: gone }, 2: { text: gone.replace('ubuntu-latest\n', 'ubuntu-latest\n    permissions:\n      id-token: write\n') } },
};
