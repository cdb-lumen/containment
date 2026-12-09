#!/usr/bin/env node
/** Merge the two animation-only banks on the original node hierarchy. */
import {execFileSync} from 'node:child_process';
import {mkdir, mkdtemp, readFile, rename, rm, writeFile} from 'node:fs/promises';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const build = join(here, '.build');
const option = name => process.argv.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const actionsPath = option('actions') ?? join(build, 'marine-actions-motion.glb');
const locoPath = option('locomotion') ?? join(build, 'marine-locomotion-motion.glb');
const explicitOutput = option('out');
const output = resolve(explicitOutput ?? join(root, 'public/assets/models/motion/marine-motion.glb'));

async function readBank(path) {
  const bytes = await readFile(path);
  const size = bytes.readUInt32LE(12);
  return {doc: JSON.parse(bytes.toString('utf8', 20, 20 + size)), binary: bytes.subarray(28 + size)};
}

const [actions, loco] = await Promise.all([readBank(actionsPath), readBank(locoPath)]);
const doc = actions.doc;
const {animations, bufferViews, accessors} = loco.doc;
if (animations.some(a => a.name === 'm10-idle')) doc.animations = doc.animations.filter(a => a.name !== 'm10-idle');
const names = new Set(doc.animations.map(a => a.name));
const nodes = new Map(doc.nodes.map((node, i) => [node.name, i]));
const firstView = doc.bufferViews.length;
const firstAccessor = doc.accessors.length;
for (const view of bufferViews) doc.bufferViews.push({...view, buffer: 0, byteOffset: actions.binary.length + (view.byteOffset ?? 0)});
for (const accessor of accessors) doc.accessors.push({...accessor, bufferView: accessor.bufferView + firstView});
for (const animation of animations) {
  if (names.has(animation.name)) throw Error(`Both marine banks define ${animation.name}`);
  names.add(animation.name);
  for (const sampler of animation.samplers) {
    sampler.input += firstAccessor;
    sampler.output += firstAccessor;
  }
  for (const {target} of animation.channels) {
    const name = loco.doc.nodes[target.node].name;
    if (!nodes.has(name)) throw Error(`Animation bone absent from marine skeleton: ${name}`);
    target.node = nodes.get(name);
  }
  doc.animations.push(animation);
}
const binary = Buffer.concat([actions.binary, loco.binary]);
doc.asset.generator = 'M10 Blender-authored marine actions and eight-way footwork; original source rest retained';
if (doc.asset.extras) delete doc.asset.extras.containmentMotionPacking;
doc.buffers = [{byteLength: binary.length}];
const json = Buffer.from(JSON.stringify(doc));
const padded = (json.length + 3) & ~3;
const header = Buffer.alloc(20);
header.write('glTF'); header.writeUInt32LE(2, 4);
header.writeUInt32LE(28 + padded + binary.length, 8);
header.writeUInt32LE(padded, 12); header.write('JSON', 16);
const chunk = Buffer.alloc(8);
chunk.writeUInt32LE(binary.length); chunk.write('BIN\0', 4);
const raw = Buffer.concat([header, json, Buffer.alloc(padded - json.length, 32), chunk, binary]);

await mkdir(dirname(output), {recursive: true});
if (explicitOutput) {
  await writeFile(output, raw);
} else {
  // The shared compactor writes relative to cwd. Stage a whole bank beside
  // the intermediates and rename the packed file into place in one operation.
  await mkdir(build, {recursive: true});
  const stage = await mkdtemp(join(build, 'merge-marine-'));
  try {
    const source = join(stage, 'raw');
    const packed = join(stage, 'public/assets/models/motion');
    await Promise.all([mkdir(source), mkdir(packed, {recursive: true})]);
    await writeFile(join(source, 'marine-motion.glb'), raw);
    execFileSync(process.execPath, [join(root, 'tools/assets/i11-models/compact-motion.mjs'), source], {cwd: stage, stdio: 'inherit'});
    await rename(join(packed, 'marine-motion.glb'), output);
  } finally {
    await rm(stage, {recursive: true, force: true});
  }
}
console.log(`${doc.animations.length} authored marine clips → ${output}`);
