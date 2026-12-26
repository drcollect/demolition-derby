// Build from the pinned Git objects, never from a mutable SDK working tree.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const sdk = process.argv[2];
if (!sdk) throw new Error('Usage: npm run build:phone -- /path/to/controller-plus-sdk');
const revision = 'ae799eefe9eb24729b8b618383e7f55287abbe8f'; // v0.40.2
const git = (...args) => execFileSync('git', ['-C', sdk, ...args]);
const files = git('ls-tree', '-r', '--name-only', revision, 'src').toString().split('\n')
  .filter((f) => /^src\/[\w-]+\.mjs$/.test(f));
const copies = ['LICENSE.md', ...files].map((f) => [f, git('show', revision + ':' + f)]);

execFileSync('npm', ['run', 'build', '--', '--mode', 'phone'], { stdio: 'inherit' });
mkdirSync('dist/controller-plus/src', { recursive: true });
for (const [file, data] of copies) writeFileSync('dist/controller-plus/' + file, data);
