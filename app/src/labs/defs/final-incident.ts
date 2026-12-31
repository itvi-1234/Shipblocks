import { all, no, PASS, when } from '../checks.ts';
import type { Env, Lab, Line, OrderPart } from '../types.ts';

const STEPS = {
  fix: 'Publish a new, good version.',
  log: 'Delete the log of that run.',
  notes: 'Write down what happened.',
  look: 'Look at what was published with the token.',
  trust: 'Change to trusted publishing.',
  revoke: 'Revoke the token.',
  mark: 'Mark the bad version so that people do not use it, or ask for its removal.',
  cause: 'Repair the workflow, so that it does not print a token again.',
};
type Step = keyof typeof STEPS;
const ALL = Object.keys(STEPS) as Step[];
const others = (id: Step): Step[] => ALL.filter((x) => x !== id);
// A step as the learner sees it, in bold and without its full stop.
const named = (id: Step): string => `**${STEPS[id].slice(0, -1)}**`;

// Is the first step above the second one?
function before(order: string[], first: Step, second: Step): Line {
  const a = order.indexOf(first), b = order.indexOf(second);
  if (a < 0 || b < 0) return no(`This step is not in your list: ${named(a < 0 ? first : second)}.`);
  return when(a < b, `In your list, ${named(second)} is above ${named(first)}.`);
}

export function make(_env: Env): Lab {
  const part: OrderPart = {
    kind: 'order',
    story: 'It is late at night. A workflow printed your token in a public log. A bad version of your package is out too.\nBelow are eight steps. Put them in a safe order with the buttons **Up** and **Down**.\nMore than one order is right.',
    items: ALL.map((id) => ({ id, text: STEPS[id] })),
    answer: ['revoke', 'log', 'look', 'mark', 'cause', 'fix', 'trust', 'notes'] satisfies Step[],
    reqs: [
      { id: 'revoke', kind: 'order', text: 'The token is revoked before you do anything else.', check: (o) => all(...others('revoke').map((x) => before(o, 'revoke', x))), hints: ['As long as the token works, anyone who copied it can use it.', 'Look at the first step of your list. Does it stop the token?', 'Move **Revoke the token** to the top.'] },
      { id: 'look', kind: 'order', text: 'You look at what was published before you mark the bad version.', check: (o) => before(o, 'look', 'mark'), hints: ['Maybe there are more bad versions than the one you know.', 'Find the step that looks at what was published, and the step that marks the bad version.', 'Move **Look at what was published with the token** above the step that marks the bad version.'] },
      { id: 'cause', kind: 'order', text: 'The workflow is repaired before the good version is published.', check: (o) => before(o, 'cause', 'fix'), hints: ['When you publish again, the same workflow runs again.', 'Find the step that repairs the workflow, and the step that publishes.', 'Move the step that repairs the workflow above **Publish a new, good version**.'] },
      { id: 'last', kind: 'order', text: 'Writing down what happened is the last step.', check: (o) => all(...others('notes').map((x) => before(o, x, 'notes')), o.length === ALL.length ? PASS : no('Your list does not have eight steps.')), hints: ['You can tell the whole story only when it is over.', 'Look at the last step of your list.', 'Move **Write down what happened** to the end.'] },
    ],
  };
  return {
    id: 'final-incident',
    why: 'One day something goes wrong, maybe late at night. A secret is out, and people do things too fast and in the wrong order. When you know the right order before, you can stay calm.',
    words: [
      { word: 'Workflow', means: 'A file with a list of things GitHub does for you. One time that GitHub does them is called a **run**.' },
      { word: 'Log', means: 'The text that a run writes while it works. In a public project, everyone can read it.' },
      { word: 'Token', means: 'A secret text, like a password. A program uses it to log in, for example to publish a package.' },
      { word: 'Revoke', means: 'You switch a token off for good. After that it does not work for anyone, and a copy does not work either.' },
      { word: 'Package', means: 'Code that other people can install and use. You **publish** it on a website such as npm. Each time it gets a new **version** number.' },
      { word: 'Trusted publishing', means: 'A way to publish without a stored token. The website for packages knows your workflow and trusts it.' },
    ],
    goodToKnow: [
      'npm (for JavaScript): **deprecate** shows a message when people install the version. You can remove a version only in some cases. npm has rules for that.',
      'PyPI (for Python): **yank** hides a version. People still get it when they ask for exactly that version.',
      'crates.io (for Rust): **yank** does not delete the files. Projects that already use the version still work.',
      'Maven Central (for Java): you cannot change or remove a version. You can only publish a new one.',
      'Go: **retract** is a line in the file `go.mod`. You write it in a new, higher version.',
    ],
    learn: [
      {
        text: 'A workflow printed a token in its log. Everyone could read that log. You see it and delete the log.',
        pick: { ask: 'Is the token safe now?', options: ['Yes. Nobody can see it any more.', 'No. Someone may have a copy, and it works until you revoke it.', 'Yes, if you were quick.'], right: 1, why: 'Yes, that is right: it is not safe. You cannot know who copied the token. When you revoke it, every copy stops working.' },
      },
      {
        text: 'A bad version of your package is on npm. Other projects may already use it. If you remove it, those projects can break.\nSo npm says: it is better to **deprecate** a version than to remove it.',
        pick: { ask: 'What does deprecate do?', options: ['It shows a message to people who install the version.', 'It deletes the version.', 'It puts the version before it in its place.'], right: 0, why: 'Yes. The version stays on npm, together with your message. You can remove a version only in the cases that the rules of npm allow.' },
      },
      {
        text: 'PyPI is the website for Python packages. There you can **yank** a version. Install tools such as pip then go past it and take another one.\nBut they still take it when someone asks for exactly that version.\nYou can also delete a file on PyPI. But you can never use its name again.',
        pick: { ask: 'Who can still install a yanked version?', options: ['Nobody.', 'Everyone who asks for the newest version.', 'Someone who asks for exactly that version, for example with `==1.2.0`.'], right: 2, why: 'Yes. Projects that need exactly that version still work. New users get another version.' },
      },
      {
        text: 'crates.io is the website for Rust packages. It has **yank** too. New projects do not get the yanked version, but its files are not deleted.\nGo has something like it. You write `retract` in the file `go.mod` and publish that as a new, higher version.\nMany projects have a **lock file**. It says exactly which version of each package they use.',
        pick: { ask: 'A Rust project has the yanked version in its lock file. What happens?', options: ['The project still works with the yanked version.', 'crates.io changes the lock file.', 'The files are gone, so the project stops working.'], right: 0, why: 'Yes. Yank deletes nothing. So it does not help when a secret is inside the package: people can still download it.' },
      },
      {
        text: 'Maven Central is a website for Java packages. When a version is out there, nobody can change it or remove it. That is also true for you.',
        pick: { ask: 'What can you do about a bad version there?', options: ['Upload the same version again.', 'Yank it.', 'Publish a new version.'], right: 2, why: 'Yes. Publish a good version with a new number, and tell people to use that one.' },
      },
    ],
    parts: [part],
  };
}
