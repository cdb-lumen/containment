/** Unpack the pinned Matron/pod motion source, without making the previous mesh a build input. */
import {execFileSync} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {MeshoptDecoder} from 'meshoptimizer';

const [name, output] = process.argv.slice(2);
const assets = {matron:'models/matron.glb', 'brood-pod':'brood-growth/brood-pod.glb'};
if (!assets[name] || !output) throw Error('Usage: bridge-contract.mjs <matron|brood-pod> <output.glb>');
const baseline='e095202e0cb22286534335a046139b8be564a542';
const input=execFileSync('git',['show',baseline+':public/assets/'+assets[name]]);
await MeshoptDecoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
const document=await io.readBinary(input);
for (const node of document.getRoot().listNodes()) if (node.getMesh()) node.dispose();
for (const old of [
  ...document.getRoot().listMeshes(), ...document.getRoot().listMaterials(),
  ...document.getRoot().listTextures(), ...document.getRoot().listExtensionsUsed(),
]) old.dispose();
// Retain the five native Matron takes and the pod timeline verbatim. Export
// vocabulary aliases are attached after packing to share compressed samplers.
await writeFile(output,await io.writeBinary(document));
