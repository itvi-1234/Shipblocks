import { make } from '../../../src/labs/defs/untrusted-text.ts';
import type { FilePart } from '../../../src/labs/types.ts';
import { env } from '../env.ts';
import type { Cases } from '../env.ts';

const lab = make(env), part = lab.parts[0] as FilePart, good = part.answer, start = part.text;
const TITLE = '${{ github.event.issue.title }}', ENTRY = `          TITLE: ${TITLE}\n`, SUM = '      - name: Write the summary\n', SAY = '      - name: Say welcome\n';
const noEnv = good.replace(`        env:\n${ENTRY}`, '').replace(ENTRY, '');
const save = (file: string): string => `      - name: Save\n        id: save\n        env:\n${ENTRY}        run: |\n          echo "TITLE=$TITLE" >> "$${file}"\n`;
const script = (body: string): string => `${SAY}        uses: actions/github-script@${'0123456789'.repeat(4)} # v9.9.9\n        env:\n${ENTRY}        with:\n          script: |\n            await github.rest.issues.createComment({ ...context.repo, issue_number: context.issue.number, body: ${body} });\n`;
const withScript = (body: string): string => good.slice(0, good.indexOf(SAY)) + script(body);
const learn = (lab.learn[1]!.work as { text: string }).text;
export const cases: Cases = {
  right: [
    { name: 'env on the job', answers: [noEnv.replace('    steps:\n', `    env:\n      TITLE: ${TITLE}\n    steps:\n`)] },
    { name: 'printf and braces', answers: [good.replace('echo "New issue: $TITLE"', 'printf "New issue: %s\\n" "${TITLE}"')] },
    { name: 'a group of commands', answers: [good.replace('echo "New issue: $TITLE" >>', '{ echo "New issue"; echo "$TITLE"; } >>')] },
    { name: 'the event file', answers: [good.replace('$TITLE" >>', '$(jq -r .issue.title "$GITHUB_EVENT_PATH")" >>')] },
    { name: 'a script step with context.payload', answers: [withScript('"Welcome: " + context.payload.issue.title')] },
    { name: 'a script step with process.env', answers: [withScript('`Welcome: ${process.env.TITLE}`')] },
    { name: 'a shell variable for the comment', answers: [good.replace(/( +)gh issue comment (.*) --body (".*")/, '$1BODY=$3\n$1gh issue comment $2 --body "$$BODY"')] },
    { name: 'printf inside the comment', answers: [good.replace(/--body ".*"/, () => `--body "$(printf 'Hi %s' "$TITLE")"`)] },
    { name: 'printf into a variable for the summary', answers: [good.replace('echo "New issue: $TITLE" >>', () => `LINE=$(printf 'New issue: %s' "$TITLE")\n          echo "$LINE" >>`)] },
  ],
  wrong: [
    { name: 'only closed issues', answers: [good.replace('[opened]', '[closed]')], fails: ['keeps'] },
    { name: 'no permission to comment', answers: [good.replace('issues: write', 'issues: read')], fails: ['post'] },
    { name: 'no token for gh', answers: [good.replace(/ +GH_TOKEN: .*\n/, '')], fails: ['post'] },
    { name: 'no repo for gh', answers: [good.replace(/ +GH_REPO: .*\n/, '')], fails: ['post'] },
    { name: 'the title only in the log of a script step', answers: [withScript('"Hi"').replace('await github', 'console.log(process.env.TITLE); await github')], fails: ['comment'], cannot: true },
    { name: 'a variable without the title', answers: [good.replace(/( +)gh issue comment (.*) --body (".*")/, '$1BODY="Welcome"\n$1gh issue comment $2 --body "$$BODY"')], fails: ['comment'] },
    { name: 'single quotes around it', answers: [start.replace(`"New issue: ${TITLE}"`, `'New issue: ${TITLE}'`)], fails: ['rules', 'summary', 'comment'] },
    { name: 'through $GITHUB_ENV', answers: [noEnv.replace(SUM, save('GITHUB_ENV') + SUM)], fails: ['summary', 'comment'] },
    { name: 'saved for later steps too', answers: [good.replace(SUM, save('GITHUB_ENV') + SUM)], fails: ['saved'] },
    { name: 'the summary deleted', answers: [good.slice(0, good.indexOf(SUM)) + good.slice(good.indexOf(SAY))], fails: ['keeps', 'summary'] },
    { name: 'the comment deleted', answers: [good.slice(0, good.indexOf(SAY))], fails: ['keeps', 'comment'] },
    { name: 'through the output of another step', answers: [good.replace(SUM, save('GITHUB_OUTPUT') + SUM).replace('New issue: $TITLE', 'New issue: ${{ steps.save.outputs.TITLE }}')], fails: ['rules'] },
    { name: 'the output of another step in env', answers: [noEnv.replace(SUM, `${save('GITHUB_OUTPUT')}${SUM}        env:\n          TITLE: \${{ steps.save.outputs.TITLE }}\n`)], fails: ['summary'], cannot: true },
    { name: 'the title left out', answers: [good.replace('New issue: $TITLE', 'New issue')], fails: ['summary'] },
    { name: 'env in the command as an expression', answers: [good.replace('for: $TITLE', 'for: ${{ env.TITLE }}')], fails: ['rules', 'comment'] },
    { name: 'the title in a script step', answers: [withScript(`"${TITLE}"`)], fails: ['rules', 'comment'] },
  ],
  learn: {
    1: { text: learn.replace(`"${TITLE}"`, `'${TITLE}'`) },
    3: { text: learn.replace('        run: ', () => `        env:\n${ENTRY}        run: `) },
    4: { text: learn.replace('        run: ', () => `        env:\n${ENTRY}        run: `).replace(`echo "${TITLE}"`, 'echo "$TITLE"') },
  },
};
