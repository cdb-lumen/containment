const fs = require('node:fs/promises');
const sharp = require('sharp');

const root = 'artifacts/nextgen/aaa-art';
const out = root + '/final/paint/rooms-a';
const source = id => root + '/engine-all/routes/ref/' + id + '.png';
const incumbent = id => 'public/assets/ui/studio/' + id + '.webp';
const anchor = root + '/lookdev/paint2/route-armory.png';
const master = id => out + '/' + id + '.png';
const ship = id => out + '/' + id + '.webp';
const native = (id, attempt) => out + '/native/' + id + '-' + attempt + '.png';

async function card(id, selected) {
  const {width: w, height: h, hasAlpha} = await sharp(incumbent(id)).metadata();
  const raw = sharp(native(id, selected));
  const {width, height} = await raw.metadata();
  if (Math.max(1.5*w/width, 1.5*h/height) > 1.25) throw Error(id + ' exceeds 1.25× limit');
  await (hasAlpha ? raw : raw.removeAlpha()).resize(w*1.5, h*1.5, {
    fit: 'cover', position: 'centre', kernel: sharp.kernel.lanczos3
  }).png().toFile(master(id));
  await sharp(master(id)).resize(w,h,{kernel:sharp.kernel.lanczos3}).webp({quality:82}).toFile(ship(id));
}

async function grid(rows, path, headers) {
  const w = 360, h = 153, gap = 8, label = 23;
  const cols = rows[0].length;
  const width = cols * (w + gap) + gap;
  const height = rows.length * (h + label + gap) + label + gap;
  const layers = [];
  for (const [y,row] of rows.entries()) {
    for (const [x,{input,name}] of row.entries()) {
      const left = gap + x*(w+gap), top = label + y*(h+label+gap);
      const thumb = await sharp(input).resize(w,h,{fit:'cover',kernel:sharp.kernel.lanczos3}).jpeg({quality:95}).toBuffer();
      layers.push({input:thumb,left,top:top+label});
      layers.push({input:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="360" height="23"><text x="0" y="16" fill="#d2dee6" font-family="sans-serif" font-size="13">'+name+'</text></svg>'),left,top});
      if (y===0 && headers) layers.push({input:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="360" height="23"><text x="0" y="17" fill="#73c9d4" font-family="sans-serif" font-size="14">'+headers[x]+'</text></svg>'),left,top:0});
    }
  }
  await sharp({create:{width,height,channels:3,background:'#0a1720'}}).composite(layers).jpeg({quality:92}).toFile(path);
}
const item = (input,name) => ({input,name});
async function main(mode, ...args) {
  if (mode === 'finish') return card(args[0],args[1]);
  if (mode === 'pilots') return grid([
    [item(source('route-awakening-bay'),'Engine'),item(ship('route-awakening-bay'),'Awakening Bay'),item(anchor,'Armory anchor')],
    [item(source('route-passenger-vault'),'Engine'),item(ship('route-passenger-vault'),'Passenger Vault')]
  ], out+'/sheets/pilots.jpg');
  if (mode !== 'sheets') throw Error('Expected finish, pilots or sheets');
  const ids = Object.keys(JSON.parse(await fs.readFile(out + '/manifest.json','utf8')).cards);
  for (let i=0;i<ids.length;i+=6) {
    await grid(ids.slice(i,i+6).map(id => [item(incumbent(id),id),item(source(id),id),item(ship(id),id)]),
      out+'/sheets/'+String(i/6+1).padStart(2,'0')+'.jpg',['Incumbent','Engine reference','Painted']);
  }
  const thumbs = [];
  for (let i=0;i<ids.length;i+=3) thumbs.push(ids.slice(i,i+3).map(id=>item(ship(id),id)));
  await grid(thumbs,out+'/thumbs.jpg');
}
main(...process.argv.slice(2)).catch(err=>{console.error(err.message);process.exitCode=1;});
