import type { Cases } from '../env.ts';

export const cases: Cases = {
  right: [
    { name: 'the fix before the mark', answers: [['revoke', 'look', 'cause', 'fix', 'mark', 'log', 'trust', 'notes']] },
    { name: 'trusted publishing before the fix', answers: [['revoke', 'cause', 'trust', 'log', 'look', 'fix', 'mark', 'notes']] },
  ],
  wrong: [
    { name: 'the fix published first', answers: [['fix', 'revoke', 'log', 'look', 'mark', 'cause', 'trust', 'notes']], fails: ['revoke', 'cause'] },
    { name: 'the log deleted before the token is revoked', answers: [['log', 'revoke', 'look', 'mark', 'cause', 'fix', 'trust', 'notes']], fails: ['revoke'] },
    { name: 'the write-up before the cause is removed', answers: [['revoke', 'log', 'look', 'mark', 'notes', 'cause', 'fix', 'trust']], fails: ['last'] },
    { name: 'marked before the look', answers: [['revoke', 'log', 'mark', 'look', 'cause', 'fix', 'trust', 'notes']], fails: ['look'] },
    { name: 'a step is missing', answers: [['revoke', 'log', 'look', 'mark', 'cause', 'fix', 'notes']], fails: ['revoke', 'last'] },
  ],
};
