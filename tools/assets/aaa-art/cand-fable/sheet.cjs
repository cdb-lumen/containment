// Contact sheet: each candidate image beside the incumbent it replaces, at full cell size
// and at the size the game shows it. Usage (from the repository root):
//   node tools/assets/aaa-art/cand-fable/sheet.cjs [lookdev dir] [out.jpg]
const path = require('path');
const sharp = require(path.resolve('node_modules/sharp'));

const dir = process.argv[2] || 'artifacts/nextgen/aaa-art/lookdev/fable';
const out = process.argv[3] || path.join(dir, 'sheet.jpg');
const UI = { r: 14, g: 22, b: 30 };
const ROWS = [
  // [label, candidate, incumbent, cell w, cell h, in-game width]
  ['title 1920x1080', 'title.png', 'public/assets/ui/u10/title-1920.webp', 800, 450, 480],
  ['portrait-breacher 1024x1024', 'portrait-breacher.png', 'public/assets/ui/studio/portrait-breacher.png', 450, 450, 300],
  ['threat-brute 1120x476', 'threat-brute.png', 'public/assets/ui/studio/route-threat-brute.webp', 800, 340, 360],
  ['service-medkit 1120x448', 'service-medkit.png', 'public/assets/ui/studio/service-medkit.webp', 800, 320, 280],
  ['weapon-shotgun 1280x720', 'weapon-shotgun.png', 'public/assets/ui/studio/weapon-shotgun.webp', 800, 450, 320],
];
const PAD = 14, LABEL = 24, GAP = 20;

function text(w, h, s, size = 14, fill = '#b8c8d6') {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#0b1118"/><text x="8" y="${Math.round(h * .7)}" font-family="Helvetica" font-size="${size}" fill="${fill}">${s}</text></svg>`);
}
async function cell(file, w, h) {
  return sharp(file).resize(w, h, { fit: 'contain', background: { ...UI, alpha: 1 } }).flatten({ background: UI }).png().toBuffer();
}

(async () => {
  const layers = [];
  const W = PAD * 2 + 800 * 2 + GAP + 480 * 2 + GAP * 2;
  let y = PAD;
  layers.push({ input: text(W - PAD * 2, 30, 'candidate fable (left) vs incumbent (right): full cell, then at in-game display width', 16, '#e6eef5'), left: PAD, top: y });
  y += 30 + 8;
  for (const [label, cand, inc, w, h, small] of ROWS) {
    const sh = Math.round(small * h / w);
    layers.push({ input: text(W - PAD * 2, LABEL, label), left: PAD, top: y });
    y += LABEL;
    const x2 = PAD + 800 + GAP, x3 = x2 + 800 + GAP * 2, x4 = x3 + 480 + GAP;
    layers.push({ input: await cell(path.join(dir, cand), w, h), left: PAD + Math.round((800 - w) / 2), top: y });
    layers.push({ input: await cell(inc, w, h), left: x2 + Math.round((800 - w) / 2), top: y });
    layers.push({ input: await cell(path.join(dir, cand), small, sh), left: x3, top: y });
    layers.push({ input: await cell(inc, small, sh), left: x4, top: y });
    y += h + GAP;
  }
  await sharp({ create: { width: W, height: y, channels: 3, background: UI } }).composite(layers).jpeg({ quality: 90 }).toFile(out);
  console.log(out);
})();
