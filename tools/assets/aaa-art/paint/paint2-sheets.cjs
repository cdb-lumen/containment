const fs = require('node:fs/promises');
const sharp = require('sharp');

const base = 'artifacts/nextgen/aaa-art/';
const output = base + 'lookdev/paint2/';
const pilot = base + 'lookdev/paint/';
const bg = '#101a23';
const entry = (name, ref) => [name, ref];
const portraits = ['breacher', 'cryo', 'pyro', 'arc'].map(rig =>
  entry('portrait-' + rig, 'public/assets/ui/studio/portrait-' + rig + '.png'));
const rows = [
  ...portraits,
  entry('title', base + 'lookdev/astra/title.png'),
  entry('threat-brute', 'public/assets/ui/studio/route-threat-brute.webp'),
  entry('weapon-shotgun', base + 'lookdev/astra/weapon-shotgun.png'),
  ...['reward-pyro', 'reward-spreading-nova', 'lesson-brute', 'route-workshop-ice-road', 'route-armory']
    .map(name => entry(name, base + 'lookdev/engine/' + name + '.webp')),
];

const label = (name, width, height) => Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '">' +
  '<rect width="100%" height="100%" fill="#09121b"/>' +
  '<text x="12" y="18" font-family="Helvetica" font-size="13" fill="#dbe9f4">' + name + '</text></svg>');

async function tile(path, width, height, missing) {
  try {
    await fs.access(path);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return label(missing, width, height);
  }
  return sharp(path).resize(width, height, {
    fit: 'contain', kernel: sharp.kernel.lanczos3, withoutEnlargement: true, background: bg,
  }).flatten({ background: bg }).png().toBuffer();
}

async function sheet(path, width, height, layers) {
  await sharp({ create: { width, height, channels: 3, background: bg } })
    .composite(layers).jpeg({ quality: 91 }).toFile(output + path);
}

async function main() {
  const cw = 400, labelH = 26;
  let y = labelH;
  const layers = ['Structural reference', 'First painted pilot', 'On-model paint pass'].map((name, i) =>
    ({ input: label(name, cw, labelH), left: i * cw, top: 0 }));
  for (const [name, ref] of rows) {
    const ch = name.startsWith('portrait-') ? 300 : 220;
    const cols = [ref, pilot + name + '.png', output + name + '.png'];
    layers.push({ input: label(name, cw * 3, labelH), left: 0, top: y });
    y += labelH;
    const cells = await Promise.all(cols.map((image, i) =>
      tile(image, cw, ch, ['Missing reference', 'No first-pilot image', 'No accepted image'][i])));
    layers.push(...cells.map((input, i) => ({ input, left: i * cw, top: y })));
    y += ch;
  }
  await sheet('sheet.jpg', cw * 3, y, layers);
  await sheet('lineup.jpg', 1200, 300 + labelH, (await Promise.all(portraits.map(async ([name], i) => [
    { input: await tile(output + name + '.png', 300, 300, 'No accepted image'), left: i * 300, top: 0 },
    { input: label(name, 300, labelH), left: i * 300, top: 300 },
  ]))).flat());
}

main().catch(error => { console.error(error); process.exitCode = 1; });
