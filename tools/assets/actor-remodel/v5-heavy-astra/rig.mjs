/** Brute forelimb rig pass. Original MIT.
 *
 * node tools/assets/actor-remodel/v5-heavy-astra/rig.mjs --input=<glb> --output=<glb>[,<glb>]
 *   --limbs=<json> [--weights=<json>] [--pack]
 *
 * 1. Keeps the shipped joint transforms and inverse binds unchanged.
 * 2. Attaches the attack/club sockets to the right claw without moving them in bind space.
 * 3. Publishes the anatomical joints in each bone's local frame as node extras
 *    `k11HeavyPivot` (shoulder, elbow, wrist) and `k11HeavySole` (claw pad).
 *    The legacy bone origins are not at the V5 elbow and wrist: rotate the
 *    forearm about its pivot, not about its origin.
 * 4. With --weights, writes Blender's base/elite skin weights into the matching
 *    vertices (by bind position) of the full and __lod_low meshes.
 * 5. With --pack, re-encodes exactly as i11-models/optimize.mjs does.
 */
import * as T from 'three';
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS, EXTMeshoptCompression} from '@gltf-transform/extensions';
import {MeshoptEncoder, MeshoptDecoder} from 'meshoptimizer';
import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder});
const option = name => process.argv.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const input = option('input'), outputs = option('output')?.split(','), limbs = JSON.parse(await readFile(option('limbs'), 'utf8'));
if (!input || !outputs?.length) throw new Error('--input and --output are required');
const weightsPath = option('weights'), pack = process.argv.includes('--pack');

const original = await readFile(input);
const doc = await io.readBinary(original);
const root = doc.getRoot();
const skin = root.listSkins()[0];
const joints = skin.listJoints();
const node = name => root.listNodes().find(n => n.getName() === name);
const world = n => new T.Matrix4().fromArray(n.getWorldMatrix());
const before = new Map(root.listNodes().map(n => [n, world(n)]));
const changed = new Set();
const SIDES = ['r', 'l'];

// Keep the full bind-space socket transform when reparenting.
for (const name of ['socket_attack', 'socket_club']) {
  const socket = node(name), parent = socket?.getParentNode();
  const side = parent?.getName().match(/^shoulder\.([rl])$/)?.[1];
  if (!side) continue;
  const claw = node('claw.' + side);
  const local = world(claw).invert().multiply(before.get(socket));
  const t = new T.Vector3(), q = new T.Quaternion(), sc = new T.Vector3();
  local.decompose(t, q, sc);
  parent.removeChild(socket);
  claw.addChild(socket);
  socket.setTranslation(t.toArray()).setRotation(q.toArray()).setScale(sc.toArray());
  changed.add(socket);
}
const ibms = skin.getInverseBindMatrices().getArray();
const ibm = joint => new T.Matrix4().fromArray(ibms, joints.indexOf(joint) * 16);

// 4. Skin weights from the Blender source, matched by bind position.
const key = (x, y, z) => `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
const report = {};
if (weightsPath) {
  const sources = JSON.parse(await readFile(weightsPath, 'utf8'));
  const jointIndex = new Map(joints.map((j, i) => [j.getName(), i]));
  for (const mesh of root.listMeshes()) {
    const source = sources[mesh.getName().replace(/__lod_low$/, '')];
    if (!source) continue;
    const lookup = new Map();
    let conflicts = 0;
    source.joints.forEach((names, v) => {
      const p = source.positions.slice(v * 3, v * 3 + 3), k = key(...p);
      const entry = {names, weights: source.weights[v]};
      const old = lookup.get(k);
      if (old && JSON.stringify(old) !== JSON.stringify(entry)) conflicts++;
      if (!old) lookup.set(k, entry);
    });
    for (const primitive of mesh.listPrimitives()) {
      const position = primitive.getAttribute('POSITION');
      const J = primitive.getAttribute('JOINTS_0'), W = primitive.getAttribute('WEIGHTS_0');
      const ja = J.getArray(), wa = W.getArray();
      if (!(wa instanceof Uint16Array) || !W.getNormalized()) throw new Error('expected normalized uint16 weights');
      let missing = 0, updated = 0;
      const p = [];
      for (let v = 0; v < position.getCount(); v++) {
        position.getElement(v, p);
        const entry = lookup.get(key(...p));
        if (!entry) { missing++; continue; }
        const ids = entry.names.map(n => jointIndex.get(n));
        if (ids.some(id => id === undefined)) throw new Error(`unknown joint in ${entry.names}`);
        const q = entry.weights.map(w => Math.round(w * 65535));
        q[0] += 65535 - q.reduce((a, b) => a + b, 0);
        for (let c = 0; c < 4; c++) {
          const next = c < ids.length ? [ids[c], q[c]] : [0, 0];
          if (ja[v * 4 + c] !== next[0] || wa[v * 4 + c] !== next[1]) updated++;
          ja[v * 4 + c] = next[0];
          wa[v * 4 + c] = next[1];
        }
      }
      J.setArray(ja); W.setArray(wa);
      report[mesh.getName()] = {vertices: position.getCount(), missing, changedComponents: updated, sourceConflicts: conflicts};
      if (missing) throw new Error(`${mesh.getName()}: ${missing} vertices have no source weight`);
    }
  }
}

// 3. Anatomical pivots and pad sole in bone-local coordinates.
const base = root.listMeshes().find(m => m.getName() === 'k11-brute-base')?.listPrimitives()[0];
const toLocal = (joint, point) => new T.Vector3(...point).applyMatrix4(ibm(joint)).toArray().map(v => +v.toFixed(5));
for (const s of SIDES) {
  const limb = limbs[s];
  if (!limb) continue;
  for (const [bone, point] of [['shoulder.', limb.shoulder], ['forearm.', limb.elbow], ['claw.', limb.wrist]]) {
    const joint = node(bone + s);
    joint.setExtras({...joint.getExtras(), k11HeavyPivot: toLocal(joint, point)});
  }
  if (!base) continue;
  // The pad sole: the lowest claw-dominant vertices of the base rank.
  const claw = joints.indexOf(node('claw.' + s));
  const position = base.getAttribute('POSITION'), J = base.getAttribute('JOINTS_0').getArray(), W = base.getAttribute('WEIGHTS_0').getArray();
  const points = [];
  for (let v = 0; v < position.getCount(); v++) {
    let best = 0;
    for (let c = 1; c < 4; c++) if (W[v * 4 + c] > W[v * 4 + best]) best = c;
    if (J[v * 4 + best] === claw) points.push(position.getElement(v, []));
  }
  if (!points.length) continue;
  const floor = Math.min(...points.map(p => p[2]));
  const sole = points.filter(p => p[2] < floor + .03);
  const mean = [0, 1, 2].map(i => sole.reduce((a, p) => a + p[i], 0) / sole.length);
  const joint = node('claw.' + s);
  joint.setExtras({...joint.getExtras(), k11HeavySole: toLocal(joint, mean)});
  report['sole.' + s] = {mesh: mean.map(v => +v.toFixed(4)), vertices: sole.length};
}

// 5. Write. Restore authored rest transforms the way optimize.mjs does.
if (pack) doc.createExtension(EXTMeshoptCompression).setRequired(true)
  .setEncoderOptions({method: EXTMeshoptCompression.EncoderMethod.QUANTIZE});
let bytes = await io.writeBinary(doc);
const jsonOf = b => JSON.parse(new TextDecoder().decode(b.subarray(20, 20 + new DataView(b.buffer, b.byteOffset).getUint32(12, true))));
const source = jsonOf(original), packed = jsonOf(bytes);
const nodes = new Map(source.nodes.map(n => [n.name, n]));
const edited = new Set([...changed].map(n => n.getName()));
for (const n of packed.nodes) {
  const old = nodes.get(n.name);
  if (!old || edited.has(n.name)) continue;
  for (const k of ['translation', 'rotation', 'scale', 'matrix']) { if (k in old) n[k] = old[k]; else delete n[k]; }
}
for (const acc of packed.accessors) {
  if (acc.normalized === false) delete acc.normalized;
  if (acc.byteOffset === 0) delete acc.byteOffset;
}
for (const animation of packed.animations ?? []) {
  const indices = new Map(), samplers = [];
  for (const ch of animation.channels) {
    const sampler = animation.samplers[ch.sampler];
    if (sampler.interpolation === 'LINEAR') delete sampler.interpolation;
    const k = JSON.stringify(sampler);
    if (!indices.has(k)) { indices.set(k, samplers.length); samplers.push(sampler); }
    ch.sampler = indices.get(k);
  }
  animation.samplers = samplers;
}
const json = new TextEncoder().encode(JSON.stringify(packed));
const padded = (json.length + 3) & ~3;
const oldJSON = new DataView(bytes.buffer, bytes.byteOffset).getUint32(12, true);
const tail = bytes.subarray(20 + oldJSON);
const result = new Uint8Array(20 + padded + tail.length); result.set(bytes.subarray(0, 12));
const view = new DataView(result.buffer); view.setUint32(8, result.length, true); view.setUint32(12, padded, true); view.setUint32(16, 0x4e4f534a, true);
result.fill(32, 20, 20 + padded); result.set(json, 20); result.set(tail, 20 + padded); bytes = result;
for (const output of outputs) await writeFile(output, bytes);
console.log(JSON.stringify({input, outputs, before: original.length, after: bytes.length, changed: [...edited],
  sha256: createHash('sha256').update(bytes).digest('hex'), ...report}, null, 1));
