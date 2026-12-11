const fs = require('node:fs/promises');
const sharp = require('sharp');

const base = 'artifacts/nextgen/aaa-art';
const out = base + '/final/paint/rooms-b';
const ids = 'shielding-gate containment-annulus manual-control-chamber overload-floor legacy-queen plate-breaker brood cache locker armor medicine warden-cache protected-passage capacitor meltdown-capacitor upgrade'.split(' ').map(s => 'route-' + s);
const engine = id => base + '/engine-all/routes/ref/' + id + '.png';
const incumbent = id => 'public/assets/ui/studio/' + id + '.webp';
const native = (id, n) => out + '/native/' + id + '-' + n;
const lanczos = sharp.kernel.lanczos3;
const manifestPath = out + '/manifest.json';

async function readManifest() {
  try { return JSON.parse(await fs.readFile(manifestPath)); }
  catch(e) { if(e.code !== 'ENOENT') throw e; return { batch: 'rooms-b', book: 'routes', cards: {} }; }
}

async function attempts(id) {
  const re = new RegExp('^' + id + '-[0-9]+\\.json$');
  let items = await Promise.all((await fs.readdir(out + '/native')).filter(f => re.test(f))
    .sort().map(async f => JSON.parse(await fs.readFile(out + '/native/' + f))));
  return items.map(({id: _, hint: _hint, copy, ...entry}) => ({...entry,
    ...(copy?.exit_code ? {error: copy.output} : {})}));
}

async function finish(id, n, reason, ...rejections) {
  if (!ids.includes(id)) throw Error('Unknown card ' + id);
  const input = native(id, n) + '.png';
  const src = await sharp(input).metadata();
  const inc = await sharp(incumbent(id)).metadata();
  const sw = inc.width, sh = inc.height;
  const w = Math.round(sw * 1.5), h = Math.round(sh * 1.5);
  const scale = Math.max(w / src.width, h / src.height);
  if (scale > 1.25) throw Error('Required crop scale ' + scale.toFixed(3) + ' exceeds 1.25×');
  const master = out + '/' + id + '.png', ship = out + '/' + id + '.webp';
  const resized = sharp(input).resize(w,h,{fit:'cover',kernel:lanczos});
  // The cutout cards' old mattes describe other cameras and poses, not these references.
  if (inc.hasAlpha && !src.hasAlpha) throw Error('Expected native transparency for ' + id);
  if (!inc.hasAlpha) resized.removeAlpha();
  await resized.png().toFile(master);
  await sharp(master).resize(sw,sh,{kernel:lanczos}).webp({quality:82,alphaQuality:100}).toFile(ship);
  const m = await readManifest();
  const log = await attempts(id);
  const accepted = log.find(a => String(a.attempt) === n);
  m.cards[id] = {references: accepted.refs, prompt: log[0].prompt,
    editPrompts: log.slice(1).map(a => a.prompt),
    attempts: log.map(a => ({...a,...(String(a.attempt) === n ?
      {status:'selected', reason} : {status:'rejected', reason:rejections.find(x=>x.startsWith(a.attempt+':'))?.split(/:(.*)/s)[1]?.trim() ?? a.error})})),
    selectedAttempt:+n, reason, nativeSize:[src.width,src.height], cropScale: scale,
    postProcess: ['node','tools/assets/aaa-art/paint/rooms-b.cjs','finish',id,n,reason,...rejections].map(s=>"'"+s.replaceAll("'","'\\''")+"'").join(' ')};
  await fs.writeFile(manifestPath, JSON.stringify(m,null,2)+'\n');
}

const plate = (input,w,h) => sharp(input).resize(w,h,{fit:'contain',kernel:lanczos,background:'#131e27'})
  .flatten({background:'#131e27'}).jpeg().toBuffer();

async function sheet(rows, file, w=360) {
  const h = Math.round(w * 476 / 1120), gap = 7, label = 23;
  const columns = Math.max(...rows.map(r=>r[1].length));
  const width = columns * (w + gap) + gap;
  const height = rows.length * (h + gap + label) + gap;
  const pieces = [];
  for (const [i,[name,files]] of rows.entries()) {
    const top = gap + i * (h + gap + label);
    const heading = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+label+'"><text x="7" y="16" fill="#e1e9ed" font-family="sans-serif" font-size="13">'+name+'</text></svg>');
    pieces.push({input:heading,left:0,top});
    for (const [j,p] of files.entries()) {
      if (p) pieces.push({input:await plate(p,w,h),left:gap+(w+gap)*j,top:top+label});
    }
  }
  await sharp({create:{width,height,channels:3,background:'#131e27'}}).composite(pieces).jpeg({quality:91}).toFile(file);
}

async function sheets() {
  const {cards} = await readManifest();
  const p = id => cards[id] ? out + '/' + id + '.webp' : null;
  const display = ids.filter(p);
  for (let i=0;i<ids.length;i+=6) {
    const rows = ids.slice(i,i+6).map(id=>[id+'  |  incumbent · engine · painted', [incumbent(id),engine(id),p(id)]]);
    await sheet(rows,out+'/sheets/'+String(i/6+1).padStart(2,'0')+'.jpg');
  }
  if(display.length) {
    const rows=[];
    for(let i=0;i<display.length;i+=3) {
      const row=display.slice(i,i+3);
      rows.push([row.join('    /    '), row.map(p)]);
    }
    await sheet(rows,out+'/thumbs.jpg');
  }
  const m = await readManifest();
  m.undelivered = {};
  for(const id of ids) if(!cards[id]) m.undelivered[id] = await attempts(id);
  await fs.writeFile(manifestPath,JSON.stringify(m,null,2)+'\n');
}
async function main([mode,...args]) {
  if(mode==='finish') return finish(...args);
  if(mode==='sheets') return sheets();
  if(mode==='anchors') return sheet([
    [ids[0],[engine(ids[0]),out+'/'+ids[0]+'.webp',base+'/lookdev/paint2/route-armory.png']],
    [ids[1],[engine(ids[1]),out+'/'+ids[1]+'.webp',base+'/lookdev/paint/anchor.png']]
  ],out+'/sheets/anchors.jpg');
  if(mode==='review') return sheet(args.map(arg=>{
    const [id,n]=arg.split(':');
    return [id,[incumbent(id),engine(id),native(id,n||1)+'.png']];
  }),out+'/sheets/review.jpg');
  throw Error('Expected finish, sheets, anchors, or review');
}
main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1;});
