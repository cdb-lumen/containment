const fs = require('node:fs/promises');
const sharp = require('sharp');
const dir = 'artifacts/nextgen/aaa-art/final/paint/rewards-b';
const ids = 'pilgrim-pylon pyro recovery reinforced-bulwark reserve-thruster scorched-fan shard-harvest siege-plow slide-loader spreading-nova tactical-salvage twin-glacier twin-pylon universal wildfire'.split(' ').map(s=>'reward-'+s);
const incumbent = id => 'public/assets/ui/studio/'+id+'.webp';
const ref = id => 'artifacts/nextgen/aaa-art/engine-all/abilities/ref/'+id+'.png';
async function finish(id, attempt) {
  const {width:w, height:h, hasAlpha} = await sharp(incumbent(id)).metadata();
  const src = dir+'/native/'+id+'-'+attempt+'.png';
  const {width, height} = await sharp(src).metadata();
  const mw=w*1.5, mh=h*1.5;
  if(Math.max(mw/width, mh/height)>1.25) throw new Error('Output too small');
  const img = sharp(src).resize(mw,mh,{fit:'cover',kernel:'lanczos3'});
  if(!hasAlpha) img.removeAlpha();
  const master=dir+'/'+id+'.png';
  await img.png().toFile(master);
  await sharp(master).resize(w,h,{kernel:'lanczos3'}).webp({quality:82}).toFile(dir+'/'+id+'.webp');
}
async function sheet(rows, path, cols) {
  const w=360,h=203,rh=228,layers=[];
  for(const [i,row] of rows.entries()) {
    for(const [j,file] of row.files.entries()) {
      const left=j*w,top=i*rh;
      layers.push({input:await sharp(file).resize(w,h,{fit:'contain',background:'#0f1822'}).jpeg().toBuffer(),left,top});
      const label=row.labels[j];
      layers.push({input:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="360" height="25"><text x="8" y="16" fill="#e1e9ee" font-family="sans-serif" font-size="12">'+label+'</text></svg>'),left,top:top+h});
    }
  }
  await sharp({create:{width:w*cols,height:rh*rows.length,channels:3,background:'#0f1822'}}).composite(layers).jpeg({quality:90}).toFile(path);
}
const paint=id=>dir+'/'+id+'.png';
async function main(mode, id, attempt) {
  if(mode==='finish') return finish(id,attempt);
  if(mode==='pilot') {
    const look='artifacts/nextgen/aaa-art/lookdev/paint2/';
    return sheet(ids.slice(0,2).map(i=>({files:[ref(i),paint(i),look+'reward-pyro.png'],labels:['Engine',i,'Approved paint anchor']})),dir+'/sheets/pilots.jpg',3);
  }
  if(mode!=='sheets') throw new Error('Use finish, pilot or sheets');
  await fs.mkdir(dir+'/sheets',{recursive:true});
  for(let i=0;i<ids.length;i+=5) await sheet(ids.slice(i,i+5).map(id=>({files:[incumbent(id),ref(id),paint(id)], labels:[id+' / incumbent','Engine','Painted']})),dir+'/sheets/0'+(i/5+1)+'.jpg',3);
  const rows=[];
  for(let i=0;i<ids.length;i+=3) rows.push({files:ids.slice(i,i+3).map(paint),labels:ids.slice(i,i+3)});
  await sheet(rows, dir+'/thumbs.jpg',3);
}
main(...process.argv.slice(2)).catch(err=>{console.error(err.message);process.exitCode=1;});
