// Print the Cycles passes, transfer low-frequency colour, and inspect menu registration.
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const sharp = require('sharp');
const {blend} = require('../blend.cjs');
const root = path.resolve(__dirname, '../../../..');
const base = path.join(root, 'artifacts/nextgen/aaa-art/final');
const out = path.join(base, 'real/title');
const work = path.join(out, 'work');
const review = path.join(out, 'review');
for(const dir of [review,path.join(out,'plates'),path.join(out,'plates-graded')]) fs.mkdirSync(dir,{recursive:true});
const book = require(path.join(out, 'book.json'));
const layers = ['background','midground','hero','foreground','fog'];
const task = process.argv[2];
const grade = Number(process.argv[3] ?? (task==='ending' ? .35 : .40));
const file = (name, dir=out) => path.join(dir,name+'.png');
function painted(name) {
  const fix = ['title','hero'].includes(name);
  return file(name,path.join(base,'paint',fix?'key-fix':'key',layers.includes(name)?'plates':''));
}
async function print(names) {
  const printBook = {...book, 'brood-atmosphere':book.title};
  for (const n of layers) printBook[n]={...book.title,alpha:n!=='background'};
  const filename=path.join(work,'print-book.json');
  fs.writeFileSync(filename,JSON.stringify(printBook));
  execFileSync(process.execPath,[path.join(__dirname,'../cand-astra/finish.cjs'),'final',...names],{
    env:{...process.env,CONTAINMENT_ILLUSTRATION_BOOK:filename,CONTAINMENT_ILLUSTRATION_OUTPUT:out},stdio:'inherit'
  });
  for (const n of names.filter(n=>layers.includes(n))) fs.renameSync(file(n),file(n,path.join(out,'plates')));
}
async function pair(name) {
  const refs = [painted(name),file(name),file(name+'-graded')];
  const tiles = await Promise.all(refs.map(async (src,i)=>({
    input:await sharp(src).resize(640,360).png().toBuffer(),left:i*640,top:0
  })));
  await sharp({create:{width:1920,height:360,channels:3,background:'#131d20'}})
    .composite(tiles).jpeg({quality:93}).toFile(path.join(review,name+'-pair.jpg'));
}
async function hands(name) {
  const anchors = JSON.parse(fs.readFileSync(path.join(work,'final',name==='title'?'wrists.json':'ending-hands.json')));
  for (const [side,[x,y]] of Object.entries(anchors)) {
    const title = name==='title';
    const w=title?245:185,h=title?165:135;
    const left=Math.round(Math.max(0,Math.min(1920-w,x-w*.5-(title?43:0))));
    const top=Math.round(Math.max(0,Math.min(1080-h,y-h*.5)));
    await sharp(file(name)).extract({left,top,width:w,height:h}).resize(w*2,h*2)
      .png().toFile(file(name+'-'+(title?(side==='R'?'support':'grip'):side)+'-2x',review));
  }
}
async function recompose(dir,suffix) {
  const fog=await sharp(file('fog',dir)).blur(7.5).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  for(let i=3;i<fog.data.length;i+=4)fog.data[i]=Math.round(fog.data[i]*.55);
  const haze=await sharp(fog.data,{raw:fog.info}).png().toBuffer();
  const overlays=layers.slice(1,-1).map(n=>({input:file(n,dir)}));
  await sharp(file('background',dir)).composite([...overlays,{input:haze}])
    .removeAlpha().png().toFile(file('title'+suffix+'-recomposed'));
}
async function registration(suffix) {
  const inputs=['','-recomposed'].map(s=>file('title'+suffix+s));
  const [a,b]=await Promise.all(inputs.map(n=>sharp(n).removeAlpha().raw().toBuffer()));
  let total=0; const buckets=new Uint32Array(256);
  for(let i=0;i<a.length;i++){const e=Math.abs(a[i]-b[i]);total+=e;buckets[e]++;}
  let count=0,p95=0;
  for(let i=0;i<256;i++){count+=buckets[i];if(count>=.95*a.length){p95=i;break;}}
  return {meanAbsoluteChannelError:total/a.length,p95};
}
(async()=>{
  if (task==='title' || task==='ending'){
    await print([task]);
    const img=await blend(file(task),painted(task),{grade,mix:0});
    await img.removeAlpha().png().toFile(file(task+'-graded'));
    await pair(task);await hands(task);
  } else if(task==='plates'){
    await print([...layers,'brood-atmosphere']);
    // Recover the scattered colour on each creature from its own in-room beauty pass.
    // The isolated creature render owns every alpha value, including soft silhouette coverage.
    const mg=file('midground',path.join(out,'plates'));
    const [mask,room,beauty]=await Promise.all([
      sharp(mg).ensureAlpha().raw().toBuffer(),sharp(file('background',path.join(out,'plates'))).removeAlpha().raw().toBuffer(),
      sharp(file('brood-atmosphere')).removeAlpha().raw().toBuffer()
    ]);
    for(let i=0,k=0;i<mask.length;i+=4,k+=3){
      const a=mask[i+3]/255;
      if(a<.10)continue;
      for(let c=0;c<3;c++)mask[i+c]=Math.max(0,Math.min(255,Math.round((beauty[k+c]-(1-a)*room[k+c])/a)));
    }
    await sharp(mask,{raw:{width:1920,height:1080,channels:4}}).png().toFile(mg);
    fs.renameSync(file('brood-atmosphere'),file('brood-printed-atmosphere',work));
    for(const n of layers){
      const img=await blend(file(n,path.join(out,'plates')),painted(n),{grade,mix:0});
      if(n==='background')img.removeAlpha();
      await img.png().toFile(file(n,path.join(out,'plates-graded')));
    }
    await recompose(path.join(out,'plates'),'');await recompose(path.join(out,'plates-graded'),'-graded');
    const summary={render:await registration(''),graded:await registration('-graded')};
    fs.writeFileSync(path.join(review,'registration.json'),JSON.stringify(summary,null,2)+'\n');
    const names=['title','title-recomposed','title-graded','title-graded-recomposed'];
    const tiles=await Promise.all(names.map(async(n,i)=>({
      input:await sharp(file(n)).resize(480,270).png().toBuffer(),left:i%2*480,top:Math.floor(i/2)*270
    })));
    await sharp({create:{width:960,height:540,channels:3,background:'#131d20'}})
      .composite(tiles).jpeg({quality:95}).toFile(path.join(review,'title-registration.jpg'));
    console.log(summary);
  } else throw Error('Expected title, plates or ending');
})().catch(err=>{console.error(err);process.exitCode=1;});
