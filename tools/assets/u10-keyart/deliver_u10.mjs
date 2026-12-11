#!/usr/bin/env node
/**
 * Encode rendered U10 V5 key-art plates and ending render into responsive
 * browser delivery assets under public/assets/ui/u10/ using Node sharp.
 *
 * Usage:
 *   node tools/assets/u10-keyart/deliver_u10.mjs \
 *     --raw=artifacts/nextgen/u10-v5/title \
 *     --ending=artifacts/nextgen/u10-v5/ending/ending.png \
 *     [--title-only] [--ending-only] [--out=public/assets/ui/u10]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');

function arg(name, fallback = null) {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}

const titleOnly = process.argv.includes('--title-only');
const endingOnly = process.argv.includes('--ending-only');
const rawDir = path.resolve(ROOT, arg('raw', 'artifacts/nextgen/u10-v5/title'));
const endingPath = path.resolve(ROOT, arg('ending', 'artifacts/nextgen/u10-v5/ending/ending.png'));
const outDir = path.resolve(ROOT, arg('out', 'public/assets/ui/u10'));

fs.mkdirSync(outDir, { recursive: true });

async function statsOf(input) {
  const s = await sharp(input).stats();
  return s.channels.map((c) => ({ min: c.min, max: c.max, mean: Math.round(c.mean * 10) / 10 }));
}

async function scaleRgba(buf, width) {
  const height = Math.round((width * 9) / 16);
  return sharp(buf)
    .resize(width, height, { kernel: sharp.kernel.lanczos3 })
    .toBuffer();
}

async function deliverTitle() {
  const required = ['background', 'midground', 'hero', 'foreground', 'fog'];
  for (const name of required) {
    const p = path.join(rawDir, `${name}.png`);
    if (!fs.existsSync(p)) {
      throw new Error(`Missing required title plate: ${p}`);
    }
  }

  // Load 2560x1440 master plates
  const bgRaw = await sharp(path.join(rawDir, 'background.png'))
    .resize(2560, 1440, { kernel: sharp.kernel.lanczos3 })
    .removeAlpha()
    .png()
    .toBuffer();

  const mgRaw = await sharp(path.join(rawDir, 'midground.png'))
    .resize(2560, 1440, { kernel: sharp.kernel.lanczos3 })
    .ensureAlpha()
    .png()
    .toBuffer();

  const heroRaw = await sharp(path.join(rawDir, 'hero.png'))
    .resize(2560, 1440, { kernel: sharp.kernel.lanczos3 })
    .ensureAlpha()
    .png()
    .toBuffer();

  const fgRaw = await sharp(path.join(rawDir, 'foreground.png'))
    .resize(2560, 1440, { kernel: sharp.kernel.lanczos3 })
    .ensureAlpha()
    .png()
    .toBuffer();

  const fgStats = await statsOf(fgRaw);
  if (fgStats[3].max === 0) {
    throw new Error('foreground.png has zero alpha everywhere (must be non-empty)');
  }

  // Soft volumetric breach fog: blur at 2560x1440 and also prepare 0.55 alpha version for static composite
  const fogBlurred = await sharp(path.join(rawDir, 'fog.png'))
    .resize(2560, 1440, { kernel: sharp.kernel.lanczos3 })
    .ensureAlpha()
    .blur(10)
    .png()
    .toBuffer();

  // Scale fog alpha by 0.55 to match CSS .key-art-layered .ka-fog { opacity: .55 }
  const fogRawInfo = await sharp(fogBlurred).raw().toBuffer({ resolveWithObject: true });
  const fogCompData = Buffer.from(fogRawInfo.data);
  for (let i = 3; i < fogCompData.length; i += 4) {
    fogCompData[i] = Math.round(fogCompData[i] * 0.55);
  }
  const fogForComposite = await sharp(fogCompData, {
    raw: { width: fogRawInfo.info.width, height: fogRawInfo.info.height, channels: 4 },
  })
    .png()
    .toBuffer();

  // Save individual plates at responsive sizes
  const plates = [
    { name: 'background', buf: bgRaw, widths: [1280, 2560], opaque: true },
    { name: 'midground', buf: mgRaw, widths: [1280, 2560], opaque: false },
    { name: 'hero', buf: heroRaw, widths: [1280, 2560], opaque: false },
    { name: 'foreground', buf: fgRaw, widths: [1280, 2560], opaque: false },
    { name: 'fog', buf: fogBlurred, widths: [640, 1280], opaque: false },
  ];

  for (const plate of plates) {
    for (const w of plate.widths) {
      const scaled = await scaleRgba(plate.buf, w);
      await sharp(scaled)
        .webp({ quality: plate.opaque ? 90 : 92, alphaQuality: 96, effort: 6 })
        .toFile(path.join(outDir, `${plate.name}-${w}.webp`));
      if (w === 1280) {
        const pngPipe = sharp(scaled).png({ compressionLevel: 9, palette: plate.opaque || plate.name === 'fog' });
        await pngPipe.toFile(path.join(outDir, `${plate.name}-1280.png`));
      }
    }
  }

  // Composite static title-1280/1920/2560 from the exact 5 plates
  const composite2560 = await sharp(bgRaw)
    .composite([
      { input: mgRaw, blend: 'over' },
      { input: heroRaw, blend: 'over' },
      { input: fgRaw, blend: 'over' },
      { input: fogForComposite, blend: 'over' },
    ])
    .flatten({ background: { r: 3, g: 11, b: 17 } })
    .png()
    .toBuffer();

  for (const w of [1280, 1920, 2560]) {
    const scaled = await scaleRgba(composite2560, w);
    await sharp(scaled)
      .webp({ quality: 92, effort: 6 })
      .toFile(path.join(outDir, `title-${w}.webp`));
    if (w === 1280) {
      await sharp(scaled)
        .jpeg({ quality: 90, mozjpeg: true })
        .toFile(path.join(outDir, 'title-1280.jpg'));
    }
  }
  console.log('[deliver_u10] Title plates and composites written to', outDir);
}

async function deliverEnding() {
  if (!fs.existsSync(endingPath)) {
    throw new Error(`Missing ending render: ${endingPath}`);
  }
  const master = await sharp(endingPath)
    .resize(1920, 1080, { kernel: sharp.kernel.lanczos3 })
    .flatten({ background: { r: 3, g: 11, b: 17 } })
    .png()
    .toBuffer();

  for (const w of [1280, 1920]) {
    const scaled = await scaleRgba(master, w);
    await sharp(scaled)
      .webp({ quality: 92, effort: 6 })
      .toFile(path.join(outDir, `ending-${w}.webp`));
    if (w === 1280) {
      await sharp(scaled)
        .jpeg({ quality: 90, mozjpeg: true })
        .toFile(path.join(outDir, 'ending-1280.jpg'));
    }
  }
  console.log('[deliver_u10] Ending assets written to', outDir);
}

if (!endingOnly) await deliverTitle();
if (!titleOnly) await deliverEnding();
