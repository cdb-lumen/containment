const sharp = require('sharp');
const fs = require('node:fs/promises');
const root = 'artifacts/nextgen/aaa-art';
const out = root + '/final/paint/threats';
const names = 'crawler stalker spitter brute carrier warden matron'.split(' ');
const ref = id => `${root}/engine-all/routes/ref/${id}.png`;
const incumbent = id => `public/assets/ui/studio/${id}.webp`;
const master = id => `${out}/${id}.png`;
const rgba = async path => sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
function bounds({data,info:{width,height}}, cutoff) {
  let l = width, r = -1, t = height, b = -1;
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    if(data[(y*width+x)*4+3]<cutoff) continue;
    l=Math.min(l,x); r=Math.max(r,x); t=Math.min(t,y); b=Math.max(b,y);
  }
  if(r<l) throw Error('Empty subject');
  return {left:l,top:t,width:r-l+1,height:b-t+1};
}
async function finish(id, attempt) {
  const {width:w,height:h,hasAlpha} = await sharp(incumbent(id)).metadata();
  if (!hasAlpha) throw Error('Expected transparent incumbent');
  const W=Math.round(w*1.5), H=Math.round(h*1.5);
  const target=await rgba(ref(id)), b=bounds(target,200);
  const sx=W/target.info.width, sy=H/target.info.height;
  const source=`${out}/native/${id}-${attempt}.png`;
  if (!(await sharp(source).metadata()).hasAlpha) throw Error('Native image has no alpha');
  const native=await rgba(source);
  const a=bounds(native,24);
  // Remove near-invisible isolated channel noise without hardening antialiased edges.
  for(let i=3;i<native.data.length;i+=4) if(native.data[i]<12) native.data[i]=0;
  const pad=4;
  const left=Math.max(0,a.left-pad), top=Math.max(0,a.top-pad);
  const crop={left,top,width:Math.min(native.info.width,a.left+a.width+pad)-left,height:Math.min(native.info.height,a.top+a.height+pad)-top};
  const scale=Math.min(sx*b.width/a.width,sy*b.height/a.height);
  if(scale>1.25) throw Error(`Required scale ${scale.toFixed(3)} exceeds 1.25×`);
  if(a.left===0||a.top===0||a.left+a.width===native.info.width||a.top+a.height===native.info.height) throw Error('Native subject touches a canvas edge');
  const sw=Math.round(crop.width*scale), sh=Math.round(crop.height*scale);
  const x=Math.round((b.left+b.width/2)*sx-(a.left-left+a.width/2)*scale);
  const y=Math.round((b.top+b.height/2)*sy-(a.top-top+a.height/2)*scale);
  if(x<0||y<0||x+sw>W||y+sh>H) throw Error('Registration would clip padded subject');
  const stamp=await sharp(native.data,{raw:native.info}).extract(crop).resize(sw,sh,{fit:'fill',kernel:sharp.kernel.lanczos3}).png().toBuffer();
  await sharp({create:{width:W,height:H,channels:4,background:'#00000000'}}).composite([{input:stamp,left:x,top:y}]).png().toFile(master(id));
  await sharp(master(id)).resize(w,h,{kernel:sharp.kernel.lanczos3}).webp({quality:82,alphaQuality:100}).toFile(`${out}/${id}.webp`);
  console.log(id, `${native.info.width}x${native.info.height}`, a, b, scale.toFixed(3));
}
const tile=(path,w,h,bg) => sharp(path).resize(w,h,{fit:'contain',background:bg}).flatten({background:bg}).png().toBuffer();
const svg=(w,h,body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`);
async function grid(path, rows, {w=420,h=179,columns=3, headings=[]}={}) {
  const width=columns*w, rowH=h+24, top=headings.length?23:0, height=rows.length*rowH+top;
  const bg='#10292d', layers=[], labels=[];
  function label(x,y,t){labels.push(`<text x="${x}" y="${y}" fill="#f3f5f4" font-family="sans-serif" font-size="13">${t}</text>`);}
  headings.forEach((v,j)=>label(j*w+9,16,v));
  for (let i=0;i<rows.length;i++) {
    const row=rows[i];
    for(let j=0;j<row.length;j++){
      const {file,name}=row[j]; const x=j*w, y=i*rowH+top;
      layers.push({input:await tile(file,w,h,bg),left:x,top:y});
      label(x+9,y+h+16,name);
    }
  }
  layers.push({input:svg(width,height,labels.join('')),left:0,top:0});
  await sharp({create:{width,height,channels:3,background:bg}}).composite(layers).jpeg({quality:90}).toFile(path);
}
const item=(file,name)=>({file,name});
async function pilot() {
  const rows=['crawler','stalker'].map(n=>{const id='route-threat-'+n;return [
    item(ref(id),n+' | engine'),item(master(id),n+' | paint'),item(root+'/lookdev/paint2/threat-brute.png','approved threat anchor')
  ];});
  await grid(out+'/sheets/pilot.jpg',rows);
}
async function thumbs() {
  const painted=names.map(n=>item(master('route-threat-'+n),n));
  await grid(out+'/thumbs.jpg',[painted.slice(0,3),painted.slice(3,6),painted.slice(6)],{w:360,h:153});
}
async function sheets() {
  for (const [i,group] of [names.slice(0,6),names.slice(6)].entries()) {
    await grid(`${out}/sheets/0${i+1}.jpg`,group.map(n=>{
      const id='route-threat-'+n;
      return [item(incumbent(id),n),item(ref(id),n),item(master(id),n)];
    }),{headings:['INCUMBENT','ENGINE RENDER','PAINTED']});
  }
}
async function proof(id) {
  const source=`${out}/${id}.webp`, raw=await rgba(source);
  const b=bounds(raw,96), {width,height}=raw.info;
  const points=[];
  // Sample the real outer edge in five quadrants, not empty canvas or opaque interior.
  for (const [along,flip,f] of [['x',false,.48],['x',true,.55],['y',false,.42],['y',true,.49],['x',false,.72]]) {
    let edge;
    for(const delta of [0,-.04,.04,-.09,.09]) {
      const col=Math.round(b.left+b.width*(f+delta)), row=Math.round(b.top+b.height*(f+delta));
      const span=along==='x'?height:width;
      for(let k=0;k<span;k++){
        const d=flip?span-1-k:k, x=along==='x'?col:d, y=along==='x'?d:row;
        if(raw.data[(y*width+x)*4+3]>=96){edge=[x,y];break;}
      }
      if(edge) break;
    }
    if(edge) points.push(edge);
  }
  const w=148,h=106, layers=[];
  for(const [i,[cx,cy]] of points.entries()){
    const region={left:Math.min(width-w,Math.max(0,cx-Math.floor(w/2))),top:Math.min(height-h,Math.max(0,cy-Math.floor(h/2))),width:w,height:h};
    const crop=await sharp(source).extract(region).png().toBuffer();
    for(const [j,background] of ['#0b292d','#dddfe1'].entries()){
      layers.push({input:await sharp(crop).flatten({background}).resize(w*2,h*2,{kernel:'nearest'}).png().toBuffer(),left:i*w*2,top:j*h*2});
    }
  }
  await sharp({create:{width:points.length*w*2,height:h*4,channels:3,background:'#000'}}).composite(layers).png().toFile(`${out}/sheets/${id}-alpha-200.png`);
}
async function main([mode,name,attempt]) {
  await fs.mkdir(out+'/sheets',{recursive:true});
  if(mode==='finish') return finish('route-threat-'+name,attempt);
  if(mode==='pilot') return pilot();
  if(mode==='thumbs') return thumbs();
  if(mode==='sheets') return sheets();
  if(mode==='proof') return name ? proof('route-threat-'+name) : Promise.all(names.map(n=>proof('route-threat-'+n)));
  throw Error('Expected finish, pilot, thumbs, sheets or proof');
}
main(process.argv.slice(2)).catch(err=>{console.error(err.message);process.exitCode=1;});
