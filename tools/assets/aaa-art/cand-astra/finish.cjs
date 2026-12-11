// Resize in associated alpha, print the contact edges, apply a restrained halation,
// and put the illustration next to the shipping asset at its actual aspect.
const fs = require('node:fs/promises');
const path = require('node:path');
const root = path.resolve(__dirname, '../../../..');
const sharp = require(path.join(root, 'node_modules/sharp'));
const book = require(process.env.CONTAINMENT_ILLUSTRATION_BOOK || './shots.json');
const out = path.resolve(root, process.env.CONTAINMENT_ILLUSTRATION_OUTPUT || 'artifacts/nextgen/aaa-art/lookdev/astra');
const [quality, ...args] = process.argv.slice(2);
const incumbent = Object.fromEntries(Object.entries(book).filter(([,s]) => s.incumbent)
  .map(([n,s]) => [n,path.resolve(root,s.incumbent)]));
const zones=[0,24,53,88,123,160,197,231,255];
const values=[3,18,42,76,120,166,206,237,251];
const base = '#142028';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a,b,x) => {const t=clamp((x-a)/(b-a)); return t*t*(3-2*t);};
const mix = (a,b,t) => a+(b-a)*t;
const luma = (r,g,b) => .235*r + .66*g + .105*b;
function random(x,y) {
  let h = Math.imul(x+17,0x1b873593) ^ Math.imul(y+71,0x5bd1e995);
  h=Math.imul(h^(h>>>13),0x85ebca6b);
  return ((h^(h>>>16))>>>0)/4294967296;
}

async function finish(n, quality) {
  const shot=book[n], dir=path.join(out,'work',quality);
  const target=quality==='final'?out:path.join(out,'review',quality);
  await fs.mkdir(target,{recursive:true});
  const input=sharp(path.join(dir,n+'.png')).ensureAlpha();
  if (quality==='final') input.resize(...shot.size,{kernel:sharp.kernel.lanczos3});
  const {data,info:{width:w,height:h}}=await input.raw().toBuffer({resolveWithObject:true});
  const exposed = Buffer.alloc(w*h*3), Y=new Float32Array(w*h);
  const size=w/shot.size[0];
  for(let i=0;i<Y.length;i++){
    const j=i*4, l=Y[i]=luma(data[j],data[j+1],data[j+2]);
    const a=data[j+3]/255;
    const k=a*smooth(145,239,l)*.48;
    for(let c=0;c<3;c++)exposed[3*i+c]=Math.round(data[j+c]*k);
  }
  const bloom=await sharp(exposed,{raw:{width:w,height:h,channels:3}})
    .blur(Math.max(.8,8*size)).raw().toBuffer();
  const result=Buffer.from(data);
  const strength=shot.print?.ink??1;
  const press=shot.print?.press;
  const step=Math.max(1,Math.round((press?2.45:1.6)*size));
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x,j=i*4,a=data[j+3]/255;
    if(!a)continue;
    const L=Y[i],v=L/255;
    let mx=L, silhouette=0;
    for(const [dx,dy] of [[step,0],[-step,0],[0,step],[0,-step]]){
      const ni=clamp(y+dy,0,h-1)*w+clamp(x+dx,0,w-1);
      mx=Math.max(mx,Y[ni]);
      silhouette=Math.max(silhouette,a-data[ni*4+3]/255);
    }
    const contour=Math.min(36,Math.max(0,mx-L-6)*.43)+silhouette*22;
    const v2=smooth(.04,.31,v)*(1-smooth(.34,.62,v));
    const ax=x/Math.max(.65,size),ay=y/Math.max(.65,size);
    const pressure=Math.sin(ax*.037+ay*.028)*.60+Math.sin(ay*.075-ax*.022)*.34;
    const hatch=Math.pow(Math.max(0,Math.cos((ax*.49+ay*.85+pressure)*1.02)),7);
    const scratch=Math.pow(Math.max(0,Math.cos((ay*.91-ax*.31)*.84)),9);
    const grain=(random(x,y)-.5)*(2+3.1*Math.sin(Math.PI*v));
    const dark=smooth(0,.15,v)*(1-smooth(.27,.53,v));
    // Let high shutter-edge reflections recede behind the menu; retain printed shadow detail.
    const menu=shot.print?.menuShade;
    const edgeDimming=menu?.length===2
      ? .48*(1-smooth(menu[0],menu[1],x/w))*smooth(.16,.56,v)
      : 0;
    const inkField=press?smooth(-.7,.6,pressure)*v2:0;
    // Broaden the dark side of a hard edge. Broad faces keep their lit colour.
    const edgeInk=press ? 14*smooth(12,65,mx-L)*(1-smooth(.34,.72,v)):0;
    const stipple=press ? (random(Math.floor(ax*.72),Math.floor(ay*1.14))-.5)*v2*3.3:0;
    let local=grain-strength*(contour+v2*(hatch*5.7+scratch*1.6))
      -inkField*(hatch*10+scratch*4)-edgeInk+stipple;
    // Keep fine etched edges while grouping adjacent midtones into printed values.
    const relief=.9*Math.sin(v*Math.PI*17)*smooth(.05,.27,v)*(1-smooth(.60,.84,v));
    for(let c=0;c<3;c++){
      const shader=data[j+c];
      const cold=[-3.1,1.05,3.8][c]*dark;
      const halation=bloom[i*3+c]*(shot.alpha?.115:.20);
      let z=0;
      while(z<zones.length-2 && L>zones[z+1]) z++;
      const t=clamp((L-zones[z])/(zones[z+1]-zones[z]));
      const plate=press?smooth(.28,.72,t):t*t*(3-2*t);
      const mapped=mix(values[z],values[z+1],mix(t,plate,press?.76:.30));
      const castShadows=(1-smooth(.22,.62,v))*smooth(0,.15,v);
      const split=[-2.0,1.05,3.8][c]*castShadows;
      const chroma=(shader-L)*(1+.075*Math.sin(Math.PI*v));
      const paper=press?[3.6,.7,-2.8][c]*smooth(.44,.84,v):0;
      let value=mapped+chroma+local+relief+cold*.55+split+halation+paper;
      if(!shot.alpha) {
        const r2=Math.pow((x/w-(shot.stage==='breach'?.60:.52))*1.56,2)+Math.pow((y/h-.47)*1.20,2);
        value*=1-.14*clamp(r2);
      }
      value*=1-edgeDimming;
      result[j+c]=clamp(Math.round(value),0,255);
    }
  }
  const raw={width:w,height:h,channels:4};
  let png=sharp(result,{raw});
  if(!shot.alpha)png=png.removeAlpha();
  await png.png({compressionLevel:9}).toFile(path.join(target,n+'.png'));
}

async function compare(n, quality) {
  const target=quality==='final'?out:path.join(out,'review',quality);
  const H=Math.round(480*book[n].size[1]/book[n].size[0]);
  const tiles=await Promise.all([incumbent[n],path.join(target,n+'.png')].map(async (f,i)=>({
    input:await sharp(f).resize(480,H,{fit:'contain',background:base}).flatten({background:base}).png().toBuffer(),left:i*480,top:0
  })));
  await sharp({create:{width:960,height:H,channels:3,background:base}}).composite(tiles)
    .jpeg({quality:92}).toFile(path.join(out,'review',quality+'-'+n+'.jpg'));
}

async function sheet(){
  const w=540,margin=18,gap=10, header=44;
  const tiles=[],rows=[];
  let y=header+gap;
  for(const [n,spec] of Object.entries(book)){
    if(!incumbent[n])continue;
    const rowHeight=spec.stage==='portrait'?320:Math.round(w*spec.size[1]/spec.size[0]);
    for(const [i,p] of [incumbent[n],path.join(out,n+'.png')].entries()){
      tiles.push({input:await sharp(p).resize(w,rowHeight,{fit:'contain',background:base}).flatten({background:base}).png().toBuffer(),
        left:margin+i*(w+gap),top:y});
    }
    rows.push({title:n,y:y+rowHeight+18});
    y+=rowHeight+32;
  }
  const W=2*w+2*margin+gap;
  const svg=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+y+'"><g font-family="Helvetica" fill="#c6d1d1">'+
   [margin,margin+w+gap].map((x,i)=>'<text x="'+x+'" y="32" font-size="17">'+['CURRENT GAME','LOOK DEVELOPMENT'][i]+'</text>').join('')+
   rows.map(r=>'<text x="'+margin+'" y="'+r.y+'" font-size="13">'+r.title+'</text>').join('')+'</g></svg>');
  await sharp({create:{width:W,height:y,channels:3,background:'#0c151c'}}).composite([...tiles,{input:svg,left:0,top:0}])
    .jpeg({quality:93}).toFile(path.join(out,'sheet.jpg'));
}
(async()=>{
  if(quality==='sheet')return sheet();
  for(const n of args.length && args[0]!=='all'?args:Object.keys(book)){
    await finish(n,quality);
    if(incumbent[n])await compare(n,quality);
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
