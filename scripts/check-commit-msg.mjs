#!/usr/bin/env node
/**
 * Validates commit messages and PR titles against the repository's
 * Conventional Commits rules documented in CONTRIBUTING.md.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const ALLOWED_TYPES = [
  'feat',
  'fix',
  'perf',
  'refactor',
  'art',
  'style',
  'docs',
  'build',
  'ci',
  'chore',
  'revert',
];

const MAX_HEADER_LENGTH = 100;
const HEADER_RE = new RegExp(
  `^(${ALLOWED_TYPES.join('|')})(\\([a-z0-9][a-z0-9-]*\\))?!?: [^\\s].*$`
);
const SCISSOR_LINE = '# ------------------------ >8 ------------------------';

function gitBin() {
  const macGit = '/Library/Developer/CommandLineTools/usr/bin/git';
  return process.platform === 'darwin' && existsSync(macGit) ? macGit : 'git';
}

function cleanCommitMessage(raw) {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const kept = [];
  for (const line of lines) {
    if (line === SCISSOR_LINE) break;
    if (line.startsWith('#')) continue;
    kept.push(line);
  }
  while (kept.length && kept[0].trim() === '') kept.shift();
  while (kept.length && kept[kept.length - 1].trim() === '') kept.pop();
  return kept;
}

function validateMessage(raw, { allowAutosquash = false, label = 'commit' } = {}) {
  const lines = cleanCommitMessage(raw);
  if (!lines.length) {
    return `${label}: commit message is empty.`;
  }

  const header = lines[0];

  if (header.startsWith('Merge ') || header.startsWith('Revert "')) {
    return null;
  }

  if (allowAutosquash && /^(fixup|squash|amend)! /.test(header)) {
    return null;
  }

  if (header.length > MAX_HEADER_LENGTH) {
    return `${label}: header exceeds ${MAX_HEADER_LENGTH} characters (${header.length}): "${header}"`;
  }

  if (!HEADER_RE.test(header)) {
    return (
      `${label}: header does not match Conventional Commits "<type>[optional (<scope>)][!]: <description>".\n` +
      `  Received: "${header}"\n` +
      `  Allowed types: ${ALLOWED_TYPES.join(', ')}\n` +
      `  Scopes must be lowercase alphanumeric/kebab-case (e.g. feat(render): ...).`
    );
  }

  if (header.endsWith('.')) {
    return `${label}: header description must not end with a period: "${header}"`;
  }

  if (lines.length > 1 && lines[1].trim() !== '') {
    return `${label}: leave one blank line between the header and the body.`;
  }

  return null;
}

function usage() {
  console.error(
    [
      'Usage:',
      '  node scripts/check-commit-msg.mjs <commit-msg-file>',
      '  node scripts/check-commit-msg.mjs --title "<pr-title>"',
      '  node scripts/check-commit-msg.mjs --range "<base>..<head>"',
    ].join('\n')
  );
  process.exit(2);
}

const args = process.argv.slice(2);
if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
  usage();
}

const errors = [];

if (args[0] === '--title') {
  if (!args[1]) usage();
  const err = validateMessage(args[1], { allowAutosquash: false, label: 'PR title' });
  if (err) errors.push(err);
} else if (args[0] === '--range') {
  const range = args[1];
  if (!range) usage();
  const out = execFileSync(
    gitBin(),
    ['log', '--no-merges', '--format=%H%x1f%B%x1e', range],
    { encoding: 'utf8' }
  );
  const entries = out.split('\x1e').map((s) => s.trim()).filter(Boolean);
  for (const entry of entries) {
    const sepIdx = entry.indexOf('\x1f');
    const sha = sepIdx === -1 ? entry : entry.slice(0, sepIdx);
    const body = sepIdx === -1 ? '' : entry.slice(sepIdx + 1);
    const err = validateMessage(body, {
      allowAutosquash: false,
      label: `commit ${sha.slice(0, 8)}`,
    });
    if (err) errors.push(err);
  }
} else {
  const filePath = args[0];
  const content = readFileSync(filePath, 'utf8');
  const err = validateMessage(content, { allowAutosquash: true, label: 'commit-msg' });
  if (err) errors.push(err);
}

if (errors.length) {
  console.error('\nConventional Commit check failed (see CONTRIBUTING.md):\n');
  for (const err of errors) {
    console.error(`  - ${err.replace(/\n/g, '\n    ')}`);
  }
  console.error('\nExample: feat(render): add smooth sightline dither fade\n');
  process.exit(1);
}
