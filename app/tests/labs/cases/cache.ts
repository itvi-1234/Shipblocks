import { blocks } from '../../../src/labs/env.ts';
import type { Item } from '../../../src/labs/env.ts';
import { make } from '../../../src/labs/defs/cache.ts';
import type { BuilderPart } from '../../../src/labs/types.ts';
import { env } from '../env.ts';
import type { Cases } from '../env.ts';

const START: Item = ['start', { branches: 'main', onPR: true }], NODE: Item[] = [['setupNode'], ['npmCi']];
const NPM: Item = ['cache', { cacheFor: 'npm' }], LOCK = "${{ runner.os }}-${{ hashFiles('package-lock.json') }}";
const own = (cachePath: string, cacheKey: string): Item => ['cache', { cacheFor: 'my own', cachePath, cacheKey }];
const BUILD: Item = ['runCommand', { name: 'Build', command: 'npm run build', uses: 'deps' }], SIZE: Item = ['runCommand', { name: 'Size', command: 'du -sh dist' }];
const second = (get: Record<string, unknown> = {}, more: Item[] = []): Item[] => [['checkout', {}, ['start', 'saveFiles']], ...more, ['getFiles', get], SIZE];
const flow = (cache: Item, rest: Item[] = second(), build = BUILD, save: Item = ['saveFiles']) => blocks(env, [START, ['checkout'], cache, ...NODE, build, save, ...rest]);
export const cases: Cases = {
  right: [
    { name: 'my own cache with the same folder', answers: [flow(own('~/.npm', LOCK))] },
    { name: 'another name, with Node.js set up', answers: [flow(NPM, second({ artifact: 'site' }, [['setupNode']]), BUILD, ['saveFiles', { artifact: 'site', path: 'dist' }])] },
  ],
  wrong: [
    { name: 'the starter', answers: [(make(env).parts[0] as BuilderPart).start], fails: ['key', 'folder', 'files'] },
    { name: 'the commit id beside the lock hash', answers: [flow(own('~/.npm', '${{ github.sha }}-' + LOCK))], fails: ['steady'] },
    { name: 'the run number', answers: [flow(own('~/.npm', LOCK + '-${{ github.run_number }}'))], fails: ['steady'] },
    { name: 'only the commit id', answers: [flow(own('~/.npm', 'npm-${{ github.sha }}'))], fails: ['key'] },
    { name: 'hashFiles as plain text', answers: [flow(own('~/.npm', "npm-hashFiles('package-lock.json')"))], fails: ['key'] },
    { name: 'hashFiles with one bracket', answers: [flow(own('~/.npm', "npm-$(hashFiles('package-lock.json'))"))], fails: ['key'] },
    { name: 'the commit of the workflow', answers: [flow(own('~/.npm', '${{ github.workflow_sha }}-' + LOCK))], fails: ['steady'] },
    { name: 'the branch', answers: [flow(own('~/.npm', '${{ github.ref_name }}-' + LOCK))], fails: ['steady'] },
    { name: 'only a question about the hash', answers: [flow(own('~/.npm', "${{ hashFiles('**/package-lock.json') != '' }}"))], fails: ['key'], cannot: true },
    { name: 'dist and one more file', answers: [flow(NPM, second(), BUILD, ['saveFiles', { path: 'dist/\npackage.json' }])], fails: ['files'] },
    { name: 'another folder', answers: [flow(own('tmp', LOCK))], fails: ['folder'] },
    { name: 'npm folder and node_modules', answers: [flow(own('~/.npm\nnode_modules', LOCK))], fails: ['folder'] },
    { name: 'cache below the install', answers: [blocks(env, [START, ['checkout'], ...NODE, NPM, BUILD, ['saveFiles'], ...second()])], fails: ['before'] },
    { name: 'cache only in the second job', answers: [blocks(env, [START, ['checkout'], ...NODE, BUILD, ['saveFiles'], ...second({}, [NPM, ...NODE])])], fails: ['before'] },
    { name: 'Get files with another name', answers: [flow(NPM, second({ artifact: 'other' }))], fails: ['valid', 'files'] },
    { name: 'Get files into another folder', answers: [flow(NPM, second({ path: 'out' }))], fails: ['files'] },
    { name: 'the size in the first job', answers: [blocks(env, [START, ['checkout'], NPM, ...NODE, BUILD, ['saveFiles'], SIZE])], fails: ['files'] },
    { name: 'the build deleted', answers: [flow(NPM, second(), ['runCommand', { name: 'Build', command: 'echo done' }])], fails: ['files'] },
    { name: 'built twice', answers: [flow(NPM, second({}, [...NODE, BUILD]))], fails: ['once'] },
  ],
  learn: {
    0: { graph: blocks(env, [START, ['checkout'], ...NODE]) },
    1: { graph: blocks(env, [START, ['checkout'], NPM, ...NODE]) },
    2: { graph: blocks(env, [START, ['checkout'], ...NODE, NPM]) },
    4: { graph: blocks(env, [START, ['checkout'], ['runCommand', { name: 'Build', command: './build.sh' }], ['saveFiles'], ['checkout', {}, ['start', 'saveFiles']], ['getFiles']]) },
  },
};
