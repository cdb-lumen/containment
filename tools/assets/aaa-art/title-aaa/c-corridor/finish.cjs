/* Frame, plates and menu-stack review. Run from checkout root. */
const sharp = require('sharp');
const fs = require('node:fs/promises');
const d = 'artifacts/nextgen/aaa-art/title-aaa/c-corridor';
const src = p => d+'/'+p;
const W=2560,H=1440;
const layers=['background','midground','hero','foreground','fog'];
const byte = v => Math.max(0,Math.min(255,Math.round(v)));
const svg=(w,h)=>Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
<rect x="${w*.03}" y="${h*.25}" width="${w*.34}" height="${h*.47}" rx="3" fill="none" stroke="#88bbc9" stroke-opacity=".72"/>
<text x="${w*.048}" y="${h*.341}" font-family="sans-serif" font-weight="800" font-size="${w*.04}" fill="#f3f5f5" letter-spacing="${w*.001}">CONTAINMENT</text>
${['Start','Continue','Settings'].map((l,i)=>`<text x="${w*.05}" y="${h*(.428+i*.072)}" font-family="sans-serif" font-size="${w*.019}" fill="#e1e9ed">${l}</text>`).join('')}
</svg>`);
async function mock(input,out,w){
  const h=w*9/16;
  const img=await sharp(src(input)).resize(w,h).png().toBuffer();
  const rendered=sharp(img).composite([{input:svg(w,h)}]);
  return (out.endsWith('.jpg')?rendered.jpeg({quality:91}):rendered.png()).toFile(src(out));
}
const read=(p,alpha)=>sharp(src(p))[alpha?'ensureAlpha':'removeAlpha']().raw().toBuffer();
const smooth=(a,b,t)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u);};
async function graded(p,alpha,bloom=false){
  const {data,info:{width:w,height:h,channels:c}}=await sharp(src(p))[alpha?'ensureAlpha':'removeAlpha']().raw().toBuffer({resolveWithObject:true});
  const room=p==='work/midground.png'
    ? await sharp(src('work/background.png')).removeAlpha().blur(35).raw().toBuffer()
    : null;
  let glow;
  if (bloom){
    const high=Buffer.alloc(w*h*3);
    for(let i=0;i<high.length;i++) high[i]=Math.max(0,data[i]-168);
    glow=await sharp(high,{raw:{width:w,height:h,channels:3}}).blur(w*0.0039).raw().toBuffer();
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=x/w,v=y/h,i=c*(y*w+x);
    // Keep detail on the port wall, with a soft transition across its jamb.
    const shade=(.30+.70*smooth(.345,.437,u))*(1-.12*smooth(.61,1.10,
      Math.hypot((u-.59)*1.5,(v-.48)*.8)));
    // The matte pass omits the room volume. Integrate a low-frequency
    // estimate of its in-scattered light for the distant creatures without
    // surrendering their silhouette or copying pixels from the flat.
    const haze=room?Math.max(
      (1-smooth(.335,.50,v))*(.36+.19*smooth(.19,.27,v)),
      (1-smooth(.423,.456,u))*.25*(1-smooth(.64,.74,v))):0;
    for(let k=0;k<3;k++){
      const index=(y*w+x)*3+k;
      const color=room?data[i+k]*(1-haze)+room[index]*haze:data[i+k];
      data[i+k]=byte((color+(glow?.[index]??0)*.20)*shade);
    }
  }
  return {data,w,h,c};
}
function report(hist, q){
  const limit=hist.reduce((a,b)=>a+b,0)*q;
  let run=0;
  let i=0;
  while ((run+=hist[i])<limit) i++;
  return i;
}
async function finish(){
  let {data:flat}=await graded('work/flat.png',false,true);
  for(const name of layers){
    const alpha=name!=='background';
    const {data,w,h,c}=await graded('work/'+name+'.png',alpha);
    await sharp(data,{raw:{width:w,height:h,channels:c}}).png().toFile(src('plates/'+name+'.png'));
  }
  let under=await read('plates/background.png',false);
  const alphaBounds={}, menuSubjectPixels={};
  function inspectAlpha(plate,pixels){
    let x0=W,y0=H,x1=0,y1=0,inside=0;
    for(let y=0;y<H;y++) for(let x=0;x<W;x++){
      if(pixels[(y*W+x)*4+3]<(plate==='fog'?1:12)) continue;
      x0=Math.min(x,x0); x1=Math.max(x,x1);
      y0=Math.min(y,y0); y1=Math.max(y,y1);
      if(x>=Math.ceil(.03*W)&&x<.37*W&&y>=Math.ceil(.25*H)&&y<.72*H) inside++;
    }
    alphaBounds[plate]=[x0,y0,x1,y1];
    menuSubjectPixels[plate]=inside;
  }
  for(const name of layers.slice(1)){
    const o=name==='fog'
      ? await sharp(src('plates/fog.png')).ensureAlpha().blur(7.5*W/1920).raw().toBuffer()
      : await read('plates/'+name+'.png',true);
    inspectAlpha(name,o);
    for(let i=0,j=0;i<under.length;i+=3,j+=4){
      const a=o[j+3]/255*(name==='fog'?.55:1);
      for(let k=0;k<3;k++) under[i+k]=byte(under[i+k]*(1-a)+o[j+k]*a);
    }
  }
  await sharp(under,{raw:{width:W,height:H,channels:3}}).png().toFile(src('title-recomposed.png'));
  let per=Array(256).fill(0),diff=Array(256).fill(0),err=0;
  for(let i=0;i<flat.length;i++){
    const e=Math.abs(flat[i]-under[i]); diff[e]++; err+=e;
  }
  for(let y=Math.ceil(H*.25);y<H*.72;y++) for(let x=Math.ceil(W*.03);x<W*.37;x++){
    let i=(W*y+x)*3;
    per[byte(.2126*flat[i]+.7152*flat[i+1]+.0722*flat[i+2])]++;
  }
  await fs.writeFile(src('review/registration.json'),JSON.stringify({
    menuP95EncodedRec709:report(per,.95),meanAbsoluteRGB:err/flat.length,p95AbsoluteRGB:report(diff,.95),
    fogOpacity:.55,fogBlurPx:10,alphaBounds,menuSubjectPixels},null,2)+'\n');
  await reviewFlat(flat);
  await sharp(src('title-recomposed.png')).resize(640).png().toFile(src('review/recomposed-640.png'));
}
async function reviewFlat(flat){
  flat ??= (await graded('work/flat.png',false,true)).data;
  await sharp(flat,{raw:{width:W,height:H,channels:3}}).png().toFile(src('title.png'));
  await mock('title.png','menu-mock.jpg',1280);
  await mock('title.png','review/menu-320.png',320);
  await sharp(src('title.png')).resize(1280).jpeg({quality:95}).toFile(src('review/full-1280.jpg'));
  await sharp(src('title.png')).resize(320).png().toFile(src('review/flat-320.png'));
  const pts=JSON.parse(await fs.readFile(src('review/points.json'),'utf8'));
  const crops=[['head','helmet',515,460],['hand.R','support-hand',350,320],['hand.L','firing-hand',340,300],
    ['brute','brute-head',440,390],['foreground','foreground',410,290]];
  for(const [key,name,width,height] of crops){
    let [x,y]=pts[key];
    if(key==='head'){x-=.008;y-=.06;}
    const left=Math.max(0,Math.min(W-width,Math.round(x*W-width/2)));
    const top=Math.max(0,Math.min(H-height,Math.round(y*H-height/2)));
    await sharp(src('title.png')).extract({left,top,width,height}).png().toFile(src(`review/${name}.png`));
  }
}
async function thumbs(){
  for(let i=1;i<=3;i++){
    await mock(`previz/thumb-${i}.png`,`previz/thumb-${i}-menu.png`,960);
    await mock(`previz/thumb-${i}.png`,`previz/thumb-${i}-320.png`,320);
  }
}
async function look(n){
  const {data,w,h,c}=await graded('previz/'+n+'.png',false,true);
  await sharp(data,{raw:{width:w,height:h,channels:c}}).png().toFile(src('previz/'+n+'-graded.png'));
}
(process.argv[2]==='thumbs'?thumbs():process.argv[2]==='look'?look(process.argv[3]):process.argv[2]==='flat'?reviewFlat():finish()).catch(e=>{console.error(e);process.exitCode=1;});
