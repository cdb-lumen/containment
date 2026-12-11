const fs = require('node:fs/promises');
const sharp = require('sharp');
const a = 'artifacts/nextgen/aaa-art/';
const dir = a + 'final/paint/workshop-lessons/';
const inc = 'public/assets/ui/studio/';
const ref = a + 'engine-all/abilities/ref/';
const ids = [
  ...'siege-plow fault-line shard-harvest ice-road ember-relay meltdown-core pilgrim-pylon live-wire'.split(' ').map(s => 'route-workshop-' + s),
  ...'crawler stalker spitter brute carrier warden matron'.split(' ').map(s => 'lesson-' + s)
];
const sharpResize = (p,w,h,fit='cover') => sharp(p).resize(w,h,{fit,kernel:'lanczos3',background:'#14202a'});
const manifestPath = dir + 'manifest.json';
async function manifest(){
  const old = await fs.readFile(manifestPath,'utf8').then(JSON.parse,()=>({tool:'image_gen.imagegen', entries:{}}));
  for (const id of ids) {
    const attempts = [];
    for(let i=1;i<=4;i++) {
      const row = await fs.readFile(dir+'native/'+id+'-'+i+'.json','utf8').then(JSON.parse,()=>null);
      if (row) {
        const {hint,...data} = row;
        const raw = dir+'native/'+id+'-'+i+'.png';
        if(await fs.access(raw).then(()=>true,()=>false)) data.raw=raw;
        attempts.push(data);
      }
    }
    const e=old.entries[id]??={};
    e.attempts=attempts.map(row=>({...row,review:(e.reviews??[])[row.attempt-1]??(row.error?'Tool error':'Pending review')}));
  }
  return old;
}
async function finish(id,attempt,...reviews){
  const m=await manifest();
  const e=m.entries[id];
  const native=dir+'native/'+id+'-'+attempt+'.png';
  const [{width,height,hasAlpha},src]=await Promise.all([sharp(inc+id+'.webp').metadata(),sharp(native).metadata()]);
  if(Math.max(1.5*width/src.width,1.5*height/src.height)>1.25) throw Error('Upscale exceeds 1.25×');
  const opaque=id.startsWith('route-')||!hasAlpha;
  if(!opaque&&!src.hasAlpha) throw Error('Missing native alpha for '+id);
  const image=sharpResize(native,width*1.5,height*1.5);
  if(opaque) image.flatten({background:'#14202a'});
  await image.png().toFile(dir+id+'.png');
  await sharpResize(dir+id+'.png',width,height).webp({quality:82}).toFile(dir+id+'.webp');
  e.accepted=+attempt;
  e.reviews=reviews;
  e.attempts.forEach(row=>row.review=reviews[row.attempt-1]??row.review);
  e.postProcess=['node','tools/assets/aaa-art/paint/workshop-lessons.cjs','finish',id,attempt,...reviews.map(s=>"'"+s.replaceAll("'","'\"'\"'")+"'")].join(' ');
  await fs.writeFile(manifestPath,JSON.stringify(m,null,2)+'\n');
}
function label(t,w){
 return Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="24"><rect width="100%" height="100%" fill="#09121b"/><text x="10" y="16" font-family="Helvetica" font-size="12" fill="#dbe9f4">'+t+'</text></svg>');
}
async function sheet(file,w,h,cols,cards,paths,heads=[]){
  const layers=[];
  let y=0;
  if(heads.length){
    heads.forEach((head,i)=>layers.push({input:label(head,w),left:i*w,top:0}));
    y=24;
  }
  let x=0;
  for(const id of cards){
    layers.push({input:label(id,paths.length*w),left:x,top:y});
    for(let j=0;j<paths.length;j++){
      const path=paths[j](id);
      try{
        const input=await sharpResize(path,w,h,'contain').flatten({background:'#14202a'}).png().toBuffer();
        layers.push({input,left:x+j*w,top:y+24});
      }catch(e){if(!String(e).includes('missing'))throw e;}
    }
    x+=paths.length*w;
    if(x>=cols*w){x=0;y+=h+24;}
  }
  await sharp({create:{width:w*cols,height:y+(x?h+24:0),channels:3,background:'#14202a'}}).composite(layers).jpeg({quality:91}).toFile(dir+file);
}
const paths=[id=>inc+id+'.webp',id=>ref+id+'.png',id=>dir+id+'.webp'];
async function main(mode,...args){
  if(mode==='finish') return finish(...args);
  if(mode==='manifest') return fs.writeFile(manifestPath,JSON.stringify(await manifest(),null,2)+'\n');
  if(mode==='pilot') return sheet('sheets/pilot-comparison.jpg',360,160,3,ids.slice(0,2),[paths[1],paths[2],()=>a+'lookdev/paint2/reward-pyro.png'],['Engine','Painted','Style anchor']);
  if(mode!=='sheets') throw Error('Expected finish, manifest, pilot or sheets');
  await fs.mkdir(dir+'sheets',{recursive:true});
  for(let i=0;i<ids.length;i+=5) await sheet('sheets/'+String(i/5+1).padStart(2,'0')+'.jpg',400,225,3,ids.slice(i,i+5),paths,['Incumbent','Engine','Painted']);
  await sheet('thumbs.jpg',360,203,3,ids,[paths[2]]);
}
main(...process.argv.slice(2)).catch(e=>{console.error(e);process.exitCode=1;});
