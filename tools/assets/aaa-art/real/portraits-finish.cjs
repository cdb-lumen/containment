// Make selector-size exports and review sheets from the printed Cycles masters.
const path = require('node:path');
const fs = require('node:fs/promises');
const sharp = require('sharp');
const { blend } = require('../blend.cjs');

const root = path.resolve(__dirname, '../../../..');
const base = path.join(root, 'artifacts/nextgen/aaa-art/final');
const out = path.join(base, 'real/portraits');
const rigs = ['breacher', 'cryo', 'pyro', 'arc'];
const panel = '#0b1016';
const grades = { breacher: .09, cryo: .08, pyro: .16, arc: .09 };
const id = rig => 'portrait-' + rig;
const reference = rig => path.join(base, 'paint', ['arc', 'pyro'].includes(rig) ? 'key-fix2' : 'key', id(rig) + '.png');
const files = rig => [reference(rig), path.join(out, id(rig) + '.png'), path.join(out, id(rig) + '-graded.png')];

async function sheet(rows, size, dest) {
  const tiles = [];
  for (const [r, row] of rows.entries()) {
    for (const [c, file] of row.entries()) {
      const input = await sharp(file).resize(size, size, {kernel: 'lanczos3'})
        .flatten({background: panel}).png().toBuffer();
      tiles.push({input, top: r * size, left: c * size});
    }
  }
  await sharp({create: {width: size * rows[0].length, height: size * rows.length, channels: 3, background: panel}})
    .composite(tiles).jpeg({quality: 95, chromaSubsampling: '4:4:4'}).toFile(dest);
}

async function finish(rig) {
  const [ref, real, graded] = files(rig);
  const img = await blend(real, ref, {grade: grades[rig], mix: 0});
  await img.png().toFile(graded);
  await sharp(graded).resize(640, 640, {kernel: 'lanczos3'}).png().toFile(path.join(out, 'ship', id(rig) + '.png'));
  const {centres} = JSON.parse(await fs.readFile(path.join(out, 'work', rig + '-hands.json'), 'utf8'));
  for (const [side, [x, y]] of Object.entries(centres)) {
    const size = 172;
    const origin = value => Math.max(0, Math.min(1024-size, value-size/2));
    await sharp(real).extract({left: origin(x), top: origin(y), width: size, height: size})
      .resize(size*2, size*2, {kernel: 'lanczos3'}).flatten({background: panel}).png()
      .toFile(path.join(out, 'review', id(rig) + (side === 'R' ? '-grip' : '-support') + '-2x.png'));
  }
  await sheet([[ref, real, graded]], 640, path.join(out, 'review', id(rig) + '-pair.jpg'));
}

async function handBook() {
  const book = JSON.parse(await fs.readFile(path.join(out, 'book.json'), 'utf8'));
  const {world} = JSON.parse(await fs.readFile(path.join(out, 'work/pyro-hands.json'), 'utf8'));
  const hand = world.R;
  const from = hand.map((value, i) => value + [.40, -.53, -.045][i]);
  const spec = {...book['portrait-pyro'], size: [512, 512], ss: 1.2, samples: 24,
    camera: {from, at: hand, lens: 70}, incumbent: undefined};
  await fs.writeFile(path.join(out, 'work/pyro-contact.json'), JSON.stringify({'pyro-grip-reverse': spec}, null, 2));
}

async function main() {
  const args = process.argv.slice(2);
  if (args[0] === 'hand-book') return handBook();
  if (args[0] === 'lineup') {
    await sheet([0,1,2].map(n => rigs.map(rig => files(rig)[n])), 300, path.join(out, 'lineup.jpg'));
    return;
  }
  for (const rig of args.length ? args : rigs) await finish(rig);
}
main().catch(err => { console.error(err); process.exitCode = 1; });
