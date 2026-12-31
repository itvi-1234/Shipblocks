import { make } from '../../../src/labs/defs/file.ts';
import type { FilePart } from '../../../src/labs/types.ts';
import { env } from '../env.ts';
import type { Cases } from '../env.ts';

const lab = make(env), good = (lab.parts[0] as FilePart).answer, start = (lab.parts[0] as FilePart).text;
const text = (i: number): string => (lab.learn[i]!.work as { text: string }).text, small = text(2);
export const cases: Cases = {
  right: [{ name: 'names for the steps, and a note', answers: [good.replace('- run: ./say-done.sh', '- name: Bye\n        run: ./say-done.sh # the end')] }],
  wrong: [
    { name: 'only the spaces repaired', answers: [start.replace('  runs-on', '    runs-on')], fails: ['valid'] },
    { name: 'only the step repaired', answers: [start.replace('        run:', '      - run:')], fails: ['valid', 'computer'] },
    { name: 'no new step', answers: [good.replace('      - run: ./say-done.sh\n', '')], fails: ['steps'] },
    { name: 'the new step first', answers: [good.replace('      - run: ./say-done.sh\n', '').replace('    steps:\n', '    steps:\n      - run: ./say-done.sh\n')], fails: ['order'] },
    { name: 'another name', answers: [good.replace('name: Test', 'name: Hello')], fails: ['same'] },
    { name: 'also for pull requests', answers: [good.replace('on: push', 'on: [push, pull_request]')], fails: ['same'] },
  ],
  learn: {
    0: { text: text(0).replace('Test', 'Hello') },
    4: { text: small.replace('    runs-on', '  runs-on') },
    5: { text: small },
    6: { text: small + '      - run: echo Done' },
  },
};
