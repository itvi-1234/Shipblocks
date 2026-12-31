import { blocks, uses } from '../env.ts';
import { all, cannot, clean, find, no, PASS, valid, validFile, when } from '../checks.ts';
import { cmdsOf, envOf, gotBy, jobsIn, lineOf, liveSteps, nameOfStep, reads, secretsIn, stepsIn } from '../file-checks.ts';
import type { Got } from '../file-checks.ts';
import type { Step } from '../../check/parse.ts';
import type { RuleId } from '../../check/rules.ts';
import type { Env, FileCase, Lab, Line } from '../types.ts';

const URL = 'https://uploads.example.com/v1/files', SECRET = 'UPLOAD_TOKEN', RULES: RuleId[] = ['typed-secret', 'secret-in-command', 'secret-option'];
// Made up for this lab. It has the shape of no real kind of token.
const TYPED = 'q7Zk29LmPw4RtYx8';
const holds = (v: unknown): boolean => secretsIn(v).some((n) => n === SECRET || n === '*');
const isCurl = (x: Got): boolean => x.cmd.words[0] === 'curl';
const sends = (c: FileCase, s: Step): Got | undefined => gotBy(c, s).find((x) => isCurl(x) && x.own.includes(URL));
const upload = (c: FileCase): Step | undefined => stepsIn(c).find((s) => sends(c, s));
function gone(c: FileCase): Line {
  // An address that the preview cannot fill in.
  const s = stepsIn(c).find((x) => gotBy(c, x).some((y) => isCurl(y) && y.own.slice(1).some((w) => /^["']?(?:\$|\u0000)/.test(w))));
  return s ? cannot(`The preview cannot tell where step ${nameOfStep(s)} sends the file. It can read the address \`${URL}\` when it is written in the \`curl\` command.`) : no(`No step sends a file to \`${URL}\` with \`curl\`.`);
}
const namesOf = (c: FileCase, s: Step): string[] => envOf(c, s.map).filter((e) => holds(e.value)).map((e) => e.key);

function onlyThere(c: FileCase): Line {
  const s = upload(c);
  if (!s) return gone(c);
  const { jobs, ...top } = c.doc;
  if (holds(top)) return no('The secret is at the top of the file, so every step gets it.');
  for (const j of jobsIn(c)) {
    const { steps: _steps, ...rest } = jobs?.[j.id] ?? {};
    if (holds(rest)) return no(`The secret is on the job \`${j.id}\`, so every step of the job gets it.`);
  }
  return when(namesOf(c, s).length > 0, 'The upload step has no line with the secret in its `env`.');
}
function noOther(c: FileCase): Line {
  const s = upload(c);
  if (!s) return gone(c);
  const wf = c.report.workflow, other = wf.jobs.flatMap((j) => j.steps).find((x) => x !== s && holds(wf.text.slice(x.from, x.to)));
  return other ? no(`Step ${nameOfStep(other)} gets the secret too.`) : PASS;
}
// The packed file in a curl command: -F name=@file, --data-binary @file or -T file.
const isPack = (w: string): boolean => /^(?:\.\/)?app\.tgz$/.test(w);
function sendsPack(own: string[]): boolean {
  return own.some((w, i) => {
    const flag = own[i - 1] ?? '', form = /^(?:-F)?[\w-]+=@"?([^";]+)/.exec(w)?.[1];
    return (!!form && isPack(form) && (/^(?:-F|--form)$/.test(flag) || w.startsWith('-F'))) || (flag === '--data-binary' && isPack(w.replace(/^@/, '')) && w.startsWith('@')) || (/^(?:-T|--upload-file)$/.test(flag) && isPack(w));
  });
}
function stillUploads(c: FileCase): Line {
  const s = upload(c);
  if (!s) return gone(c);
  if (!sendsPack(sends(c, s)!.own)) return no('The `curl` command does not send the file `app.tgz`.');
  const all = liveSteps(c, s.job), before = all.slice(0, all.indexOf(s) + 1).flatMap((x) => gotBy(c, x)), end = before.findIndex((x) => isCurl(x) && x.own.includes(URL));
  return when(before.slice(0, end).some((x) => x.cmd.words[0] === 'tar' && x.own.some(isPack)), 'No step makes the file `app.tgz` before the upload.');
}
function readsName(c: FileCase): Line {
  const s = upload(c);
  if (!s) return gone(c);
  if (s.run!.value.includes('${{')) return no('There is still a `${{ }}` in the command of the upload step. GitHub writes the value into the command.');
  const names = namesOf(c, s), { own, more } = sends(c, s)!, head = names.some((n) => own.some((w) => new RegExp(`^(?:-H|--header=)?\\s*authorization:\\s*bearer\\s+\\$(?:${n}\\b|\\{${n}\\})`, 'i').test(w)));
  if (head || own.some((w, i) => own[i - 1] === '--oauth2-bearer' && reads([w], names)) || reads(more, names)) return PASS;
  return no(reads(own, names) ? 'The upload command reads the secret, but does not send it behind `Authorization: Bearer`.' : 'The upload command does not read the secret from the `env` of its step.');
}
function savesNothing(c: FileCase): Line {
  const s = upload(c);
  if (!s) return gone(c);
  return when(!/GITHUB_(?:OUTPUT|ENV)\b|\bgithub\.(?:output|env)\b/i.test(s.run!.value), 'The upload step writes to a file that later steps can read.');
}
// Ways to print every variable that the checker does not know.
const DUMPS = /\bENVIRON\b|%ENV\b|\$ENV\b/;
function quiet(c: FileCase): Line {
  const s = stepsIn(c).find((x) => namesOf(c, x).length && cmdsOf(x).some((y) => (/^(?:ba|da|z)?sh$/.test(y.words[0]!) && y.words.some((w) => /^-\w*c$/.test(w))) || y.words.some((w) => DUMPS.test(w)) || (y.words[0] === 'jq' && y.words.some((w) => /\benv\b/.test(w)))));
  return s ? cannot(`The preview cannot tell if step ${nameOfStep(s)} prints the secret. It can read plain commands, such as \`echo\` and \`curl\`.`) : PASS;
}

export function make(env: Env): Lab {
  const file = (steps: string, jobEnv = ''): string => `name: Upload
on: push
jobs:
  upload:
    runs-on: ubuntu-latest
${jobEnv}    steps:
      - uses: ${uses(env, 'actions/checkout')}
${steps}`;
  const PACK = `      - name: Pack
        run: tar -czf app.tgz src
`;
  const send = (token: string, before = ''): string => `      - name: Upload
${before}        run: |
          curl -H "Authorization: Bearer ${token}" -F file=@app.tgz ${URL}
`;
  const EXPR = '${{ secrets.UPLOAD_TOKEN }}', STEP_ENV = `        env:\n          UPLOAD_TOKEN: ${EXPR}\n`;
  // The first two files: no other step, so there is little to read.
  const small = (steps: string): string => file(steps).replace(/ +- uses: .*\n/, '');
  const print = (name: string, more = ''): string => `      - name: ${name}\n${STEP_ENV}        run: echo "$UPLOAD_TOKEN"${more}\n`, PLAIN = print('Plain'), CHANGED = print('Changed', ' | base64');
  return {
    id: 'secrets',
    why: 'A secret is like the key to your house, and a log is like a note on a wall in the street. If you hang your key on that wall, anyone can take it. In this lab you use a key without showing it.',
    words: [
      { word: 'Token', means: 'A long password for programs. Anyone who has it can use it.' },
      { word: 'Secret', means: 'A token or password that you save in the settings of your project on GitHub. The file holds only its name.' },
      { word: 'Step', means: 'One thing that GitHub does for you, such as running a command. A **job** is a group of steps.' },
      { word: 'Log', means: 'The text that your steps print while they work. In a public project, everyone can read it.' },
      { word: '`env`', means: 'A list of names and values in the file. A command can read a value by its name.' },
      { word: '`curl`', means: 'A program that sends files to a website or gets files from it.' },
    ],
    blocks: ['checkout', 'runCommand'],
    learn: [
      {
        text: 'There are two blocks on the right. **Start** says when to run. **Check out code** gets your code, so the next blocks can use it.\nWe want one more: **Run a command**. It runs a command that you write. You need it when no other block does the job. Here it runs a small script that uploads a file.\nClick the block **Check out code**. Then click **Run a command** in the list of blocks. The new block comes below it.\nNow press **Show settings**, at the top right of the canvas. A card opens. There is a sample in **Command**. Delete it and write `./upload.sh`.',
        work: { kind: 'builder', start: blocks(env, [['start', { workflowName: 'Upload', fileName: 'upload.yml', branches: 'main', defaultBranch: 'main' }], ['checkout']]) },
        show: [{ block: 'checkout' }, { add: 'runCommand' }, { field: 'Command' }],
        look: 'add **Run a command** and write `./upload.sh` in **Command**.',
        sees: (c) => !!c.builder && valid(c.builder).mark === 'pass' && find(c.builder, { command: './upload.sh' }).length > 0,
      },
      {
        text: `The script needs a token. First we do it the wrong way.\nClick the block **Run a command** and press **Show settings**. In **Command**, write \`UPLOAD_TOKEN=${TYPED}\` and a space in front of \`./upload.sh\`. This is not a real token.\nNow click the bar below the blocks and read the error. Everyone who can see your file could take the token.`,
        show: [{ block: 'runCommand' }, { field: 'Command' }],
        look: 'write the token in front of the command, so the error comes up.',
        sees: (c) => !!c.builder?.result.problems.some((p) => p.level === 'error' && /password or token/i.test(p.text)),
      },
      {
        text: 'So you save the token as a secret on GitHub. The file on the right has only its name.\n`env:` is a list of names and values for this step. The line below it says: put the secret `UPLOAD_TOKEN` in the name `UPLOAD_TOKEN`.\nThe last line, `echo`, prints the value into the log.\nGitHub helps a little. It looks for the exact text of your secret in the log, and hides it.',
        work: { kind: 'file', name: 'upload.yml', text: small(PLAIN) },
        show: [{ text: 'env:' }],
        pick: { ask: 'What do you see in the log?', options: ['The secret.', '`***`', 'The word `UPLOAD_TOKEN`.'], right: 1, why: 'Yes. GitHub puts three stars in the place of the secret. But do not count on it. The next step shows why.' },
      },
      {
        text: 'The file has a second step now. It is called **Changed**.\nIt sends the secret through `base64`. That writes the same text with other letters. Anyone can turn it back.',
        work: { kind: 'file', name: 'upload.yml', text: small(PLAIN + CHANGED) },
        pick: { ask: 'Which step is more dangerous?', options: ['**Plain**. It prints the secret as it is.', '**Changed**. GitHub may not hide it.', 'Both are the same. GitHub hides both.'], right: 1, why: 'Yes. The changed text is not the exact text of the secret, so GitHub can miss it. Never print a secret, in any form.' },
      },
      {
        text: `\`actions/checkout\` gets your code. You need it when a step uses your files. The next step packs the code into the file \`app.tgz\`. Then \`curl\` sends that file to a website.\nLook at the last line. The secret stands inside the command. GitHub writes the real token there before the command starts. Other programs on the same machine can then often see it.\nThere is a safer way. Click at the end of the line \`- name: Upload\` and press Enter. Write these two lines. Start the first one with 8 spaces and the second one with 10:\n\`env:\`\n\`UPLOAD_TOKEN: ${EXPR}\``,
        work: { kind: 'file', name: 'upload.yml', text: file(PACK + send(EXPR)) },
        show: [{ text: '- name: Upload' }],
        look: 'add `env:` and the line with the secret below `- name: Upload`.',
        sees: (c) => { const s = c.file && upload(c.file); return !!s && validFile(c.file!).mark === 'pass' && namesOf(c.file!, s).includes(SECRET); },
      },
      {
        text: `Now the step has the secret under a name. So the command can use this name.\nGo to the line with \`curl\`. Change \`${EXPR}\` to \`$UPLOAD_TOKEN\`. Keep the double quotes around the text.`,
        show: [{ text: 'curl' }],
        look: 'write `$UPLOAD_TOKEN` in the command.',
        sees: (c) => !!c.file && all(validFile(c.file), () => clean(c.file!, ...RULES), () => readsName(c.file!)).mark === 'pass',
      },
      {
        text: 'Your `env` is on one step. You can also put `env` on the whole job, beside `runs-on`. That line says which machine does the job.\nThe file may look shorter then. But what is on the job goes to all of its steps.',
        show: [{ text: 'runs-on:' }],
        pick: { ask: 'Who can read the secret then?', options: ['Only the upload step.', 'All jobs in the file.', 'Every step of that job, and the programs that they start.'], right: 2, why: 'Yes. Then one careless step is enough to show the secret. So put it only on the step that needs it.' },
      },
    ],
    goodToKnow: ['Was a secret in a log, and everyone could read it? Make a new token and turn the old one off. Then delete the log.'],
    parts: [{
      kind: 'file', name: 'upload.yml',
      story: `This workflow packs your code and uploads it. The upload works, but the file is not safe.\nThe secret \`${SECRET}\` can get into the log in more than one way. Find every way and close it.\nSomeone also wrote a token into the file. It is not a real one, but take it out.\nThe upload must still work, and it must still get the secret.\nNo other step may get the secret. So the upload step must not save it for later steps.`,
      text: file(`${PACK}      - name: Show settings
        run: env
      - name: Look at the token
        run: |
          echo "The token is $UPLOAD_TOKEN"
          echo "$UPLOAD_TOKEN" | base64
${send(EXPR, `        env:\n          API_KEY: ${TYPED}\n`)}`, `    env:\n      UPLOAD_TOKEN: ${EXPR}\n`),
      answer: file(PACK + send('$UPLOAD_TOKEN', STEP_ENV)),
      reqs: [
        { id: 'valid', kind: 'valid', text: 'GitHub can read the file.', check: validFile, hints: ['The spaces at the start of a line are important here. They say what belongs together.', 'The text behind **Not yet** names a line of the file. Look at that line.', 'Keep `run: |` on its own line. Start the command below it with two more spaces.'] },
        { id: 'rules', kind: 'rule', text: 'No step prints the secret. No command has a secret written inside it. The checker finds no typed password in the file.', check: (c) => all(clean(c, ...RULES), () => quiet(c)), where: (c) => { const f = c.report.findings.find((x) => RULES.includes(x.rule)); return f ? { line: f.line } : null; }, hints: ['There are many ways to print a secret. A step can print it as it is, or with other letters. A step can also print a list of everything it knows.', 'The text behind **Not yet** names a line of the file. Look there. Then check again, because there may be more.', 'Delete the step **Look at the token** and the step **Show settings**. Delete the line with `API_KEY`. In the upload command, write `$UPLOAD_TOKEN` in place of `${{ secrets.UPLOAD_TOKEN }}`.'] },
        { id: 'one', kind: 'file', text: 'The upload step has the secret in its own `env`. The job and the top of the file do not have it.', check: onlyThere, where: (c) => lineOf(c, jobsIn(c).flatMap((j) => envOf(c, j.map)).find((e) => holds(e.value)) ?? upload(c)), hints: ['What is in the `env` of a job goes to every step of that job.', 'Look at the `env` above the line `steps:`. Then look at the `env` of the step **Upload**.', `Delete the \`env\` of the job. In the step **Upload**, write \`UPLOAD_TOKEN: ${EXPR}\` below \`env:\`.`] },
        { id: 'keeps', kind: 'keeps', text: `The job still makes the file \`app.tgz\` and sends it to the same address.`, check: stillUploads, where: (c) => lineOf(c, upload(c)), hints: ['A safe file must still do its work.', 'Look at the step **Pack** and at the `curl` command in the step **Upload**.', `Keep the step **Pack**. Keep \`-F file=@app.tgz ${URL}\` in the \`curl\` command.`] },
        { id: 'name', kind: 'keeps', text: 'The upload command reads the secret by its name from `env`. There is no `${{ }}` in the command.', check: readsName, where: (c) => lineOf(c, upload(c)?.run), hints: ['GitHub writes the real value in the place of `${{ }}`. A name with a `$` stays a name.', 'Look at the text behind `Bearer` in the `curl` command.', 'Write `$UPLOAD_TOKEN` behind `Bearer`. Keep the double quotes around the text.'] },
        { id: 'typed', hidden: true, kind: 'file', text: 'A stranger reads every line of the file, also the comments. The token that someone wrote must not be there.', check: (c) => when(!c.text.includes(TYPED), 'The token that someone wrote is still in the file.'), where: (c) => { const at = c.text.indexOf(TYPED); return at < 0 ? null : { line: c.text.slice(0, at).split('\n').length }; }, hints: ['Everyone who can see the file can read all of it. A new name or a `#` in front of a line does not hide anything.', 'Read the file from top to bottom, also the lines that do nothing. Is there a value that looks like a password?', `Delete the whole line with \`${TYPED}\` in it. The upload does not use it.`] },
        { id: 'other', hidden: true, kind: 'file', text: 'The step that packs the code runs a bad program. That program must not find the secret.', check: noOther, where: (c) => { const s = upload(c); return lineOf(c, stepsIn(c).find((x) => x !== s && holds(c.report.workflow.text.slice(x.from, x.to)))); }, hints: ['A step can lose only what it has. Who really needs the key?', 'Look for `secrets.UPLOAD_TOKEN` in the whole file. It should be there only one time.', 'Keep the line with `secrets.UPLOAD_TOKEN` in the step **Upload**. Delete it in every other step.'] },
        { id: 'later', hidden: true, kind: 'file', text: 'Another step runs after the upload. It must find nothing that the upload step saved for it.', check: savesNothing, where: (c) => lineOf(c, upload(c)?.run), hints: ['A step can leave a note for the steps after it. A key must never be on that note.', 'Look at the commands in the step **Upload**. Does one of them write into a file of GitHub?', 'Delete the line that writes to `$GITHUB_OUTPUT` or `$GITHUB_ENV`. The step needs only the `curl` command.'] },
      ],
    }],
  };
}
