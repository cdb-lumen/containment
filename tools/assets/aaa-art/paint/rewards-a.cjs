const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');

const out = 'artifacts/nextgen/aaa-art/final/paint/rewards-a';
const engine = 'artifacts/nextgen/aaa-art/engine-all/abilities/ref';
const studio = 'public/assets/ui/studio';
const manifestPath = path.join(out, 'manifest.json');
const png = (id, attempt) => path.join(out, 'native', id + '-' + attempt + '.png');
const manifest = async () => {
  try { return JSON.parse(await fs.readFile(manifestPath, 'utf8')); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return { batch: 'rewards-a', book: 'abilities', tool: 'image_gen.imagegen', cards: {} };
  }
};
const save = data => fs.writeFile(manifestPath, JSON.stringify(data, null, 2) + '\n');

async function record(id, n, input, detail) {
  const relative = p => path.isAbsolute(p) ? path.relative(process.cwd(), p) : p;
  const data = await manifest();
  const card = data.cards[id] ??= { attempts: {}, editPrompts: [] };
  const entry = JSON.parse(detail);
  entry.references = entry.refs.map(relative);
  delete entry.refs;
  if (input !== '-') {
    await fs.copyFile(input, png(id, n));
    entry.native = png(id, n);
    const { width, height } = await sharp(entry.native).metadata();
    entry.nativeDimensions = [width, height];
  }
  card.attempts[n] = entry;
  if (n !== '1') card.editPrompts.push(entry.prompt);
  await save(data);
}

async function finish(id, n, reason, weakness = '') {
  const data = await manifest();
  const card = data.cards[id];
  const source = png(id, n);
  const original = await sharp(path.join(studio, id + '.webp')).metadata();
  const { width, height } = await sharp(source).metadata();
  const w = original.width * 1.5, h = original.height * 1.5;
  if (Math.max(w / width, h / height) > 1.25) throw new Error(id + ' exceeds native upscale limit');
  let pipeline = sharp(source).resize(w, h, { fit: 'cover', position: 'centre', kernel: 'lanczos3' });
  if (!original.hasAlpha) pipeline = pipeline.removeAlpha();
  const master = path.join(out, id + '.png');
  await pipeline.png().toFile(master);
  await sharp(master).resize(original.width, original.height, { kernel: 'lanczos3' })
    .webp({ quality: 82, alphaQuality: 100 }).toFile(path.join(out, id + '.webp'));
  card.acceptedAttempt = Number(n);
  card.acceptance = reason;
  if (weakness) card.weakness = weakness;
  else delete card.weakness;
  card.postProcess = 'node tools/assets/aaa-art/paint/rewards-a.cjs finish ' + id + ' ' + n + ' ' +
    [reason, weakness].map(x => "'" + x.replaceAll("'", "'\\''") + "'").join(' ');
  await save(data);
}

async function sheet(rows, name, columns, width) {
  const height = Math.round(width * 9 / 16);
  const images = await Promise.all(rows.flat().map(input => sharp(input)
    .resize(width, height, {fit: 'cover', kernel: 'lanczos3'}).flatten({ background: '#0e1720' })
    .toBuffer()));
  await sharp({create:{width:width*columns,height:height*Math.ceil(images.length/columns),
    channels:3,background:'#0e1720'}})
    .composite(images.map((input,i) => ({input,left:i%columns*width,top:Math.floor(i/columns)*height})))
    .jpeg({quality:90}).toFile(path.join(out, name));
}
async function sheets() {
  const data = await manifest();
  const ids = Object.keys(data.cards).filter(id => data.cards[id].acceptedAttempt).sort();
  const paint = id => path.join(out,id+'.png');
  for (let i=0;i<ids.length;i+=6) {
    const rows = ids.slice(i,i+6).map(id => [path.join(studio,id+'.webp'),path.join(engine,id+'.png'),paint(id)]);
    await sheet(rows,'sheets/'+String(i/6+1).padStart(2,'0')+'.jpg',3,360);
  }
  if (ids.length) await sheet(ids.map(id => [paint(id)]),'thumbs.jpg',3,360);
}
async function pilots() {
  const anchor = 'artifacts/nextgen/aaa-art/lookdev/paint2';
  await sheet([
    [path.join(out,'reward-acid.png'),path.join(anchor,'reward-pyro.png')],
    [path.join(out,'reward-afterquake.png'),path.join(anchor,'lesson-brute.png')]
  ], 'pilots.jpg',2,540);
}

const [mode, ...args] = process.argv.slice(2);
const fn = { record, finish, sheets, pilots }[mode];
Promise.resolve().then(() => fn(...args)).catch(e => { console.error(e); process.exitCode = 1; });
