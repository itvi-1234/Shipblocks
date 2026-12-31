import { blocks } from '../../../src/labs/env.ts';
import { env } from '../env.ts';
import type { Cases } from '../env.ts';

const flow = (start: Record<string, unknown>, tests = true, job = {}) => blocks(env, [['start', { onManual: true, ...start }], ['checkout', job], ['setupNode'], ['npmCi'], ...(tests ? [['runTests'] as ['runTests']] : [])]);
export const cases: Cases = {
  right: [{ name: 'main without dev, spelled as patterns', answers: [flow({ branches: 'main, !dev', onPR: true })] }],
  wrong: [
    { name: 'two stars', answers: [flow({ branches: '**', onPR: true })], fails: ['feature', 'dev'] },
    { name: 'one star', answers: [flow({ branches: '*', onPR: true })], fails: ['dev'] },
    { name: 'main added, dev kept', answers: [flow({ branches: 'main, dev', onPR: true })], fails: ['dev'] },
    { name: 'no pull requests', answers: [flow({ branches: 'main' })], fails: ['pr'] },
    { name: 'not by hand', answers: [flow({ branches: 'main', onPR: true, onManual: false })], fails: ['hand'] },
    { name: 'no tests', answers: [flow({ branches: 'main', onPR: true }, false)], fails: ['main'] },
    { name: 'a condition leaves pull requests out', answers: [flow({ branches: 'main', onPR: true }, true, { jobIf: "github.event_name != 'pull_request'" })], fails: ['pr'] },
  ],
  learn: {
    0: { play: { event: 'push', fail: false } },
    2: { graph: flow({ branches: 'main', onPR: true }), play: { event: 'pr', fail: false } },
    3: { graph: flow({ branches: 'main', onPR: true, onManual: false }) },
  },
};
