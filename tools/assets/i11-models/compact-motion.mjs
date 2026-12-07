// Compress redundant keys and share identical curves without changing the bind
// hierarchy. The authoring tools also read these animation-only GLBs directly.
import {NodeIO} from '@gltf-transform/core';
import {resample, dedup} from '@gltf-transform/functions';
import {readFile, readdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const directory = 'public/assets/models/motion';
const io = new NodeIO();
const sourceDirectory = process.argv[2] ?? directory;
for (const name of (await readdir(sourceDirectory)).filter(file => file.endsWith('.glb'))) {
 const path = join(directory, name);
 const input = await readFile(join(sourceDirectory, name));
 const source = JSON.parse(input.toString('utf8', 20, 20 + input.readUInt32LE(12)));
 if (source.asset.extras?.containmentMotionPacking === 1) {
  if (sourceDirectory !== directory) await writeFile(path, input);
  continue;
 }
 const doc = await io.readBinary(input);
 await doc.transform(resample({tolerance: 1e-4}), dedup());
 // Preserve original nodes (including tiny rest transforms), channel targets,
 // clip metadata and durations. Rebuild only sampler storage.
 const accessors = [], views = [], pieces = [], cache = new Map();
 let length = 0;
 function store(type, values) {
  // Core glTF permits normalized signed shorts for rotation channels.
  // Position, scale and time keep their native float representation.
  if (type === 'VEC4') values = Int16Array.from(values, v =>
   Math.round(32767*Math.max(-1, Math.min(1, v))));
  const data = Buffer.from(values.buffer, values.byteOffset, values.byteLength);
  const key = type + ':' + data.toString('base64');
  if (cache.has(key)) return cache.get(key);
  const index = accessors.length;
  cache.set(key, index);
  // Small contiguous views keep per-curve JSON compact and let Blender's
  // review exporter copy a bounded range when it retargets a sampler.
  let page = views.at(-1);
  if (!page || page.byteLength + data.length > 1024) {
   page = {buffer: 0, byteOffset: length, byteLength: 0};
   views.push(page);
  }
  const entry = {bufferView: views.length - 1, componentType: type === 'VEC4' ? 5122 : 5126, type, count: values.length / ({SCALAR: 1, VEC3: 3, VEC4: 4}[type])};
  if (type === 'VEC4') entry.normalized = true;
  if (entry.type === 'SCALAR') {
   entry.min = [values[0]];
   entry.max = [values[values.length-1]];
  }
  if (page.byteLength) entry.byteOffset = page.byteLength;
  page.byteLength += data.length;
  accessors.push(entry);
  pieces.push(data);
  length += data.length;
  return index;
 }
 for (const [k, animation] of doc.getRoot().listAnimations().entries()) {
  const definition = source.animations[k];
  const byTarget = new Map(animation.listChannels().map(ch => [
   ch.getTargetNode().getName() + '/' + ch.getTargetPath(), ch.getSampler()
  ]));
  const indices = new Map(), samplers = [];
  const duration = Math.max(...definition.samplers.map(s => source.accessors[s.input].max[0]));
  let hasEnd = false;
  let hold;

  for (const channel of definition.channels) {
   const target = channel.target;
   const curve = byTarget.get(source.nodes[target.node].name + '/' + target.path);
   let times = curve.getInput().getArray(), values = curve.getOutput().getArray();
   if (curve.getOutput().getNormalized()) values = Float32Array.from(values, v => Math.max(-1, v/32767));
   const type = curve.getOutput().getType(), width = curve.getOutput().getElementSize();
   // Blender's matrix decomposition leaves tiny discrepancies around a held
   // transform. Keep the channel during blends, sharing one rounded bind key.
   if (values.every((v, i) => Math.abs(v-values[i%width]) < 1e-4)) {
    const value = values.slice(0,width).map(v => Math.round(v*1e4)/1e4);
    if(type==='VEC4'){
     const norm = Math.hypot(...value);
     for(let i=0;i<width;i++) value[i] /= norm;
    }
    times = Float32Array.of(0);
    values = value;
    hold = {channel, type, value};
   } else if (times[times.length-1] === duration) hasEnd = true;
   const sampler = {input: store('SCALAR',times), output: store(type,values)};
   if (curve.getInterpolation() !== 'LINEAR') sampler.interpolation = curve.getInterpolation();
   const key = JSON.stringify(sampler);
   if (!indices.has(key)) { indices.set(key, samplers.length); samplers.push(sampler); }
   channel.sampler = indices.get(key);
  }
  if (!hasEnd && hold && duration>0) {
   hold.channel.sampler = samplers.length;
   samplers.push({input: store('SCALAR',Float32Array.of(0,duration)),
    output: store(hold.type, Float32Array.of(...hold.value,...hold.value))});
  }
  definition.samplers = samplers;
 }
 source.asset.extras = {...source.asset.extras, containmentMotionPacking: 1};
 Object.assign(source, {accessors, bufferViews: views, buffers: [{byteLength: length}]});
 const json = Buffer.from(JSON.stringify(source));
 const padded = (json.length + 3) & ~3;
 const header = Buffer.from(input.subarray(0,20));
 header.writeUInt32LE(28+padded+length,8);
 header.writeUInt32LE(padded,12);
 const tail = Buffer.alloc(8);
 tail.writeUInt32LE(length); tail.write('BIN\0',4);
 const output = Buffer.concat([header,json,Buffer.alloc(padded-json.length,32),tail,...pieces]);
 await writeFile(path,output);
 console.log(name, input.length, '->', output.length);
}
