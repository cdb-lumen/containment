// From the checkout root: node tools/assets/aaa-art/cand-astra/illustrate.cjs final title
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../../../..');
const output = path.resolve(root, process.env.CONTAINMENT_ILLUSTRATION_OUTPUT || 'artifacts/nextgen/aaa-art/lookdev/astra');
const work = path.join(output, 'work');
const args = process.argv.slice(2);
const mode = args.shift();
if (!['rough', 'review', 'final', 'sheet', 'prepare'].includes(mode)) {
  console.error('Usage: illustrate.cjs <prepare|rough|review|final|sheet> [shot names or all] [--book=path]');
  process.exit(1);
}

const bookArg = args.find(arg => arg.startsWith('--book='));
const bookPath = bookArg
  ? path.resolve(root, bookArg.slice('--book='.length))
  : path.join(__dirname, 'shots.json');
const book = JSON.parse(fs.readFileSync(bookPath, 'utf8'));
const names = args.filter(arg => !arg.startsWith('--'));
const requested = names.length && !names.includes('all') ? names : Object.keys(book);
for (const name of requested) {
  if (!Object.hasOwn(book, name)) throw new Error('Unknown shot ' + name);
}
const env = { ...process.env, PYTHONDONTWRITEBYTECODE: '1', CONTAINMENT_ILLUSTRATION_BOOK: bookPath };
fs.mkdirSync(work, { recursive: true });

function run(program, options, logName) {
  const log = logName ? path.join(work, logName) : undefined;
  const fd = log ? fs.openSync(log, 'w') : undefined;
  let result;
  try {
    result = spawnSync(program, options, {
      cwd: root,
      env,
      stdio: fd === undefined ? 'inherit' : ['inherit', fd, fd],
    });
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(program + ' failed' + (log ? ' (see ' + log + ')' : ''));
}

function blender(script, options, logName) {
  const flags = ['-b', '-t', '3', '--python-exit-code', '1', '-P'];
  run(process.env.BLENDER || 'blender', [...flags, path.join(__dirname, script), ...options], logName);
}

function mtime(file) {
  return fs.existsSync(file) ? fs.statSync(file).mtimeMs : 0;
}

function cache(outputName, script, dependencies) {
  const lastBuild = mtime(path.join(work, outputName));
  const sources = [path.join(__dirname, script), ...dependencies];
  const changed = sources.some(file => mtime(path.resolve(root, file)) > lastBuild);
  if (mode === 'prepare' || !lastBuild || changed) {
    console.log('Preparing', outputName);
    blender(script, [], outputName + '.log');
  }
}

if (mode !== 'sheet') {
  if (mode === 'prepare' || requested.some(name => book[name].hero)) {
    cache('breacher.blend', 'pose.py', [
      'artifacts/nextgen/k12-work/hero/marine-selection-v2.glb',
      'artifacts/nextgen/title32-studio/breacher-carry.json',
      'tools/assets/k12-hero/hero.py',
      'tools/assets/k12-hero/hold.py',
    ]);
  }
  if (mode === 'prepare' || requested.some(name => book[name].hero || book[name].stage === 'armoury')) {
    cache('arsenal.blend', 'arsenal.py', ['tools/assets/ka12-weapons/weapons.py']);
  }
}

const finish = path.join(__dirname, 'finish.cjs');
if (mode === 'sheet') {
  run(process.execPath, [finish, 'sheet']);
} else if (mode !== 'prepare') {
  // Retain the renderer log and print each shot's elapsed time after Blender exits.
  const log = mode + '-' + requested.join('_') + '.log';
  console.log('Rendering', requested.join(', '), 'at', mode, 'quality');
  blender('render.py', ['--', ...requested, '--pass', mode, '--book', bookPath], log);
  for (const line of fs.readFileSync(path.join(work, log), 'utf8').split('\n')) {
    if (line.startsWith('ILLUSTRATION ')) console.log(line);
  }
  run(process.execPath, [finish, mode, ...requested]);
}
