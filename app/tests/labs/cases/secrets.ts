import { blocks } from '../../../src/labs/env.ts';
import { make } from '../../../src/labs/defs/secrets.ts';
import type { FilePart } from '../../../src/labs/types.ts';
import { env } from '../env.ts';
import type { Cases } from '../env.ts';

const lab = make(env), part = lab.parts[0] as FilePart, good = part.answer, start = part.text;
const EXPR = '${{ secrets.UPLOAD_TOKEN }}', ENTRY = `          UPLOAD_TOKEN: ${EXPR}\n`;
const UPLOAD = '      - name: Upload\n', TYPED = /API_KEY: (\S+)/.exec(start)![1]!;
const ADDRESS = 'https://uploads.example.com/v1/files';
const before = (step: string): string => good.replace(UPLOAD, step + UPLOAD);
const fixed = (lines: string): string => before(`      - name: Look at the token\n        env:\n${ENTRY}        run: |\n${lines}`);
const work = lab.learn[4]!.work as { text: string };
const flow = (command: string) => blocks(env, [['start', { branches: 'main' }], ['checkout'], ['runCommand', { name: 'Upload', command }]]);
export const cases: Cases = {
  right: [
    { name: 'the step with all variables stays', answers: [before('      - name: Show settings\n        run: |\n          env\n')] },
    { name: 'another name, and braces', answers: [good.replace('UPLOAD_TOKEN: $', 'KEY: $').replace('$UPLOAD_TOKEN', '${KEY}')] },
    { name: 'the header through a pipe', answers: [good.replace(/curl -H "([^"]+)" (.*)/, 'printf \'header = "Authorization: Bearer %s"\' "$UPLOAD_TOKEN" | curl --config - $2')] },
    { name: 'the header in a shell variable', answers: [good.replace(/( +)curl -H "([^"]+)"/, '$1AUTH="$2"\n$1curl -H "$$AUTH"')] },
    { name: 'the address in env', answers: [good.replace(ENTRY, `${ENTRY}          URL: ${ADDRESS}\n`).replace(`app.tgz ${ADDRESS}`, 'app.tgz "$URL"')] },
    { name: 'the header from printf', answers: [good.replace('"Authorization: Bearer $UPLOAD_TOKEN"', `"$(printf 'Authorization: Bearer %s' "$UPLOAD_TOKEN")"`)] },
  ],
  wrong: [
    { name: 'no file is sent', answers: [good.replace('-F file=@app.tgz ', '')], fails: ['keeps'] },
    { name: 'the file is not made', answers: [good.replace(/ +- name: Pack\n.*\n/, '')], fails: ['keeps'] },
    { name: 'the secret in another header', answers: [good.replace('Bearer $UPLOAD_TOKEN"', 'Bearer x" -A "$UPLOAD_TOKEN"')], fails: ['name'] },
    { name: 'an address from the settings', answers: [good.replace(ENTRY, `${ENTRY}          URL: \${{ vars.URL }}\n`).replace(`app.tgz ${ADDRESS}`, 'app.tgz "$URL"')], fails: ['keeps'], cannot: true },
    ...['bash -c env', 'jq -n env', `awk 'BEGIN{print ENVIRON["UPLOAD_TOKEN"]}'`, `perl -e 'print $ENV{UPLOAD_TOKEN}'`].map((x) => ({ name: x, answers: [good.replace('          curl', () => `          ${x}\n          curl`)], fails: ['rules'], cannot: true })),
    { name: 'the upload deleted', answers: [good.slice(0, good.indexOf(UPLOAD))], fails: ['keeps'] },
    { name: 'printf in place of echo', answers: [fixed('          printf "%s" "$UPLOAD_TOKEN"\n')], fails: ['rules'] },
    { name: 'the typed token under another name', answers: [good.replace(ENTRY, `${ENTRY}          UPLOAD_KEY: ${TYPED}\n`)], fails: ['typed'] },
    { name: 'the typed token stays', answers: [good.replace(ENTRY, `${ENTRY}          API_KEY: ${TYPED}\n`)], fails: ['rules'] },
    { name: 'the typed token behind a #', answers: [good.replace(ENTRY, `${ENTRY}          # API_KEY: ${TYPED}\n`)], fails: ['typed'] },
    { name: 'the pack step gets the secret too', answers: [good.replace('      - name: Pack\n', `      - name: Pack\n        env:\n${ENTRY}`)], fails: ['other'] },
    { name: 'the secret through env in the command', answers: [good.replace('$UPLOAD_TOKEN"', '${{ env.UPLOAD_TOKEN }}"')], fails: ['name'] },
    { name: 'the command does not use it', answers: [good.replace(/-H "[^"]+" /, '')], fails: ['name'] },
    { name: 'single quotes', answers: [good.replace(/-H "([^"]+)"/, "-H '$1'")], fails: ['name'] },
    { name: 'printed by a later step', answers: [good.replace(UPLOAD, `${UPLOAD}        id: up\n`).replace('          curl', '          echo "t=$UPLOAD_TOKEN" >> "$GITHUB_OUTPUT"\n          curl') + '      - run: |\n          echo "${{ steps.up.outputs.t }}"\n'], fails: ['later'] },
    { name: 'the secret stays on the job', answers: [good.replace(`        env:\n${ENTRY}`, '').replace('    steps:\n', `    env:\n      UPLOAD_TOKEN: ${EXPR}\n    steps:\n`)], fails: ['one'] },
    { name: 'the start', answers: [start], fails: ['rules', 'one', 'name'] },
  ],
  learn: {
    0: { graph: flow('./upload.sh') },
    1: { graph: flow(`UPLOAD_TOKEN=${TYPED} ./upload.sh`) },
    4: { text: work.text.replace(UPLOAD, `${UPLOAD}        env:\n${ENTRY}`) },
    5: { text: work.text.replace(UPLOAD, `${UPLOAD}        env:\n${ENTRY}`).replace(`Bearer ${EXPR}`, 'Bearer $UPLOAD_TOKEN') },
  },
};
