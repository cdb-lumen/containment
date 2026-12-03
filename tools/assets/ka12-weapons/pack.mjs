/**
 * KA12 weapon shipping packer (MIT):
 * 1. Lossless EXT_meshopt_compression + 16-bit normal/UV quantization (full float32 POSITION & exact socket frames).
 * 2. Embedded 512x512 KTX2 shipping outputs in public/assets/models/<id>.glb (sRGB ETC1S base/emission, linear UASTC+Zstd18 normal).
 * 3. Matching meshopt + 512x512 PNG fallback outputs in public/assets/models/plain/<id>.glb.
 */
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, quantize, prune } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

await MeshoptEncoder.ready;

const WEAPONS = ['pistol', 'rifle', 'shotgun', 'plasma', 'rocket'];
const only = process.argv.find(a => a.startsWith('--only='))?.slice(7);
const sourceDir = resolve(
  process.argv.find(a => a.startsWith('--source='))?.slice(9)
    ?? 'artifacts/nextgen/ka12-final/weapons/models',
);
const targetDir = resolve('public/assets/models');
const plainDir = join(targetDir, 'plain');

const TOKTX_FALLBACK = '/Users/chernodub/.t3/worktrees/containment-game/t3-b65322f4/artifacts/nextgen/marine17/tools/ktx/KTX-Software-4.4.2-Darwin-arm64-tools.pkg/Payload/usr/local/bin/toktx';
const encoder = process.env.TOKTX ?? (existsSync(TOKTX_FALLBACK) ? TOKTX_FALLBACK : 'toktx');

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

function readGLBParts(buf) {
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
  const bin = buf.subarray(28 + jsonLen);
  return { json, bin, jsonLen };
}

function buildGLB(jsonObj, binBuf) {
  const jb = Buffer.from(JSON.stringify(jsonObj));
  const jp = (4 - (jb.length % 4)) % 4;
  const bp = (4 - (binBuf.length % 4)) % 4;
  const head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(28 + jb.length + jp + binBuf.length + bp, 8);
  head.writeUInt32LE(jb.length + jp, 12);
  head.writeUInt32LE(0x4e4f534a, 16);
  const bh = Buffer.alloc(8);
  bh.writeUInt32LE(binBuf.length + bp, 0);
  bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, jb, Buffer.alloc(jp, 32), bh, binBuf, Buffer.alloc(bp)]);
}

await mkdir(plainDir, { recursive: true });
const temp = await mkdtemp(join(tmpdir(), 'ka12-pack-'));
const summary = [];

try {
  for (const name of only ? [only] : WEAPONS) {
    const srcPath = join(sourceDir, `${name}.glb`);
    const rawSource = await readFile(srcPath);
    const { json: rawJson } = readGLBParts(rawSource);

    // 1. Meshopt geometry compression (positions & socket translations preserved verbatim)
    const doc = await io.readBinary(new Uint8Array(rawSource));
    await doc.transform(
      dedup(),
      quantize({
        pattern: /^(NORMAL|TANGENT|TEXCOORD_\d+)$/,
        quantizeNormal: 16,
        quantizeTexcoord: 16,
        cleanup: false,
      }),
      dedup(),
      prune({ propertyTypes: [PropertyType.ACCESSOR] }),
    );
    doc
      .createExtension(EXTMeshoptCompression)
      .setRequired(true)
      .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });

    const meshoptBytes = Buffer.from(await io.writeBinary(doc));
    const { json: optJson, bin: optBin } = readGLBParts(meshoptBytes);

    // Restore exact authored node transforms (float64 muzzle/ejection translations) & verify clean naming
    const rawNodes = new Map(rawJson.nodes.map(n => [n.name, n]));
    for (const node of optJson.nodes) {
      if (/^(Cylinder|Cube|Sphere)\b/.test(node.name ?? '')) {
        throw new Error(`Stray primitive node name in ${name}: ${node.name}`);
      }
      const old = rawNodes.get(node.name);
      if (!old) continue;
      for (const key of ['translation', 'rotation', 'scale', 'matrix', 'extras']) {
        if (key in old) node[key] = old[key];
        else delete node[key];
      }
    }
    for (const mesh of optJson.meshes ?? []) {
      if (/^(Cylinder|Cube|Sphere)\b/.test(mesh.name ?? '')) {
        throw new Error(`Stray primitive mesh name in ${name}: ${mesh.name}`);
      }
    }

    // 2. Strip embedded PNG ranges from BIN core while preserving meshopt bufferViews byte-for-byte
    const originalViews = structuredClone(optJson.bufferViews);
    const ranges = optJson.images
      .map(img => {
        const v = optJson.bufferViews[img.bufferView];
        const start = v.byteOffset ?? 0;
        return [start, start + ((v.byteLength + 3) & ~3)];
      })
      .sort((a, b) => a[0] - b[0]);
    const unique = ranges.filter((r, i) => !i || r[0] !== ranges[i - 1][0]);
    const shift = p => p - unique.reduce((s, [a, b]) => s + (b <= p ? b - a : 0), 0);

    const chunks = [];
    let pos = 0;
    for (const [a, b] of unique) {
      chunks.push(optBin.subarray(pos, a));
      pos = b;
    }
    chunks.push(optBin.subarray(pos));
    const core = Buffer.concat(chunks);

    for (const v of optJson.bufferViews) {
      if ((v.buffer ?? 0) === 0) v.byteOffset = shift(v.byteOffset ?? 0);
      const ext = v.extensions?.EXT_meshopt_compression;
      if (ext && (ext.buffer ?? 0) === 0) ext.byteOffset = shift(ext.byteOffset ?? 0);
    }

    // Classify colour vs linear normal slots from glTF material bindings
    const normalSources = new Set();
    const linearSources = new Set();
    const colourSources = new Set();
    const mark = (set, slot) => {
      if (slot !== undefined) {
        const idx = optJson.textures?.[slot.index]?.source;
        if (idx !== undefined) set.add(idx);
      }
    };
    for (const mat of optJson.materials ?? []) {
      mark(normalSources, mat.normalTexture);
      mark(linearSources, mat.normalTexture);
      mark(linearSources, mat.occlusionTexture);
      mark(linearSources, mat.pbrMetallicRoughness?.metallicRoughnessTexture);
      mark(colourSources, mat.pbrMetallicRoughness?.baseColorTexture);
      mark(colourSources, mat.emissiveTexture);
    }

    const encodedImages = [];
    const texStats = [];
    for (const [index, image] of optJson.images.entries()) {
      const [a, b] = ranges.find(r => r[0] === (originalViews[image.bufferView].byteOffset ?? 0)) ?? [];
      if (a === undefined) throw new Error(`Missing image buffer range for ${name}[${index}]`);
      const inputPng = join(temp, `${name}-${index}.png`);
      const outputKtx = join(temp, `${name}-${index}.ktx2`);
      await writeFile(inputPng, optBin.subarray(a, b));

      const isNormal = normalSources.has(index);
      const isSrgb = colourSources.has(index);
      if (linearSources.has(index) && isSrgb) {
        throw new Error(`Shared colour/linear image slot in ${name}[${index}]`);
      }

      // Keep crisp 512x512 resolution (cap if larger)
      const pngHeader = optBin.subarray(a, b);
      const srcW = pngHeader.readUInt32BE(16);
      const srcH = pngHeader.readUInt32BE(20);
      const limit = 512;
      if (Math.max(srcW, srcH) > limit) {
        execFileSync('sips', ['-Z', String(limit), inputPng], { stdio: 'ignore' });
      }
      const plainBytes = await readFile(inputPng);

      // Bounded 3 threads for toktx
      execFileSync(
        encoder,
        [
          '--t2',
          '--genmipmap',
          '--encode', isNormal ? 'uastc' : 'etc1s',
          '--assign_oetf', isSrgb ? 'srgb' : 'linear',
          ...(isNormal ? ['--uastc_quality', '4', '--zcmp', '18'] : ['--qlevel', '255', '--clevel', '5']),
          '--threads', '3',
          outputKtx,
          inputPng,
        ],
        { stdio: 'pipe' },
      );
      const ktxBytes = await readFile(outputKtx);
      encodedImages.push({ plain: plainBytes, ktx: ktxBytes });
      texStats.push({
        name: image.name,
        width: plainBytes.readUInt32BE(16),
        height: plainBytes.readUInt32BE(20),
        encoding: isNormal ? 'UASTC+Zstd18' : 'ETC1S',
        pngBytes: plainBytes.length,
        ktxBytes: ktxBytes.length,
      });
    }

    const emitVariant = useKtx => {
      const j = structuredClone(optJson);
      const binParts = [core];
      let offset = core.length;
      for (const [i, img] of j.images.entries()) {
        const pad = (4 - (offset % 4)) % 4;
        if (pad) {
          binParts.push(Buffer.alloc(pad));
          offset += pad;
        }
        const data = useKtx ? encodedImages[i].ktx : encodedImages[i].plain;
        const view = j.bufferViews[img.bufferView];
        view.byteOffset = offset;
        view.byteLength = data.length;
        img.mimeType = useKtx ? 'image/ktx2' : 'image/png';
        delete img.uri;
        binParts.push(data);
        offset += data.length;
      }
      if (useKtx) {
        j.extensionsUsed = [...new Set([...(j.extensionsUsed ?? []), 'KHR_texture_basisu'])];
        j.extensionsRequired = [...new Set([...(j.extensionsRequired ?? []), 'KHR_texture_basisu'])];
        for (const t of j.textures ?? []) {
          t.extensions = { ...t.extensions, KHR_texture_basisu: { source: t.source } };
          delete t.source;
        }
      }
      j.buffers[0].byteLength = offset;
      return buildGLB(j, Buffer.concat(binParts));
    };

    const ktxGlb = emitVariant(true);
    const plainGlb = emitVariant(false);
    await writeFile(join(targetDir, `${name}.glb`), ktxGlb);
    await writeFile(join(plainDir, `${name}.glb`), plainGlb);

    const prim = optJson.meshes[0].primitives[0];
    const verts = optJson.accessors[prim.attributes.POSITION].count;
    const tris = optJson.accessors[prim.indices].count / 3;
    summary.push({
      weapon: name,
      vertices: verts,
      triangles: tris,
      rawBytes: rawSource.length,
      ktxGlbBytes: ktxGlb.length,
      plainGlbBytes: plainGlb.length,
      textures: texStats,
    });
  }
  console.log(JSON.stringify(summary, null, 2));
} finally {
  await rm(temp, { recursive: true, force: true });
}
