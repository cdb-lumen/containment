#!/usr/bin/env node
/**
 * Configures Git to use the versioned .githooks directory when running
 * inside a local checkout. Exits cleanly in read-only or CI environments.
 */

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

if (!existsSync('.git')) {
  process.exit(0);
}

const macGit = '/Library/Developer/CommandLineTools/usr/bin/git';
const git = process.platform === 'darwin' && existsSync(macGit) ? macGit : 'git';

try {
  const current = execFileSync(git, ['config', '--get', 'core.hooksPath'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
  if (current === '.githooks') {
    process.exit(0);
  }
} catch {
  // Not configured yet.
}

try {
  execFileSync(git, ['config', 'core.hooksPath', '.githooks'], {
    stdio: 'ignore',
  });
} catch {
  // Non-fatal in sandboxed or CI environments where .git/config is read-only.
}
