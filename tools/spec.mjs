// Fetches the Worldwide Agentic Web spec repository (Apache-2.0) at the commit this site
// was built and checked with, into .spec/ (git-ignored). The build, the local server and
// the conformance check come from it; the site itself carries its own copy of the runtime.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const commit = readFileSync(new URL('./SPEC_COMMIT', import.meta.url), 'utf8').trim();
const run = (...args) => execFileSync('git', args, { stdio: 'inherit' });
if (!existsSync('.spec/.git')) {
  run('init', '-q', '.spec');
  run('-C', '.spec', 'remote', 'add', 'origin', 'https://github.com/cognizant-ai-labs/agentic-web.git');
}
let head = '';
try {
  head = execFileSync('git', ['-C', '.spec', 'rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
} catch {
  head = ''; // a new, empty clone
}
if (head !== commit) {
  run('-C', '.spec', 'fetch', '-q', '--depth', '1', 'origin', commit);
  run('-C', '.spec', 'checkout', '-q', '--detach', 'FETCH_HEAD');
}
