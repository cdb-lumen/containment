#!/usr/bin/env node
/**
 * Combine an in-engine studio render with its painted pass.
 *
 *   node tools/assets/aaa-art/blend.cjs <engine.png> <paint.png> <out.png> [--grade=1] [--mix=0] [--sigma=0.03] [--clarity=0.35] [--gain=1]
 *
 * The engine render stays the picture: every edge and every piece of geometry comes from the game.
 * From the painted pass we take
 *   grade: its light and colour at low spatial frequency only (haze, key/rim balance, palette), scaled by --grade;
 *   mix:   optionally, a plain cross-fade of the painted pixels on top, scaled by --mix. The shipped set uses 0:
 *          the painted pass is redrawn, not registered, so any cross-fade doubles edges.
 * Then a print finish on the result itself: --clarity (large-radius local contrast) and --gain (exposure).
 * Output has the painted file's pixel size. Where the engine render has alpha, the output keeps the engine's alpha
 * and the low-frequency fields are alpha-weighted so the transparent surround does not darken the subject. The
 * engine's soft contact shadow (dark, partly transparent) passes through untouched: the painted overlays have none.
 */
const sharp=require('sharp');
const arg=(name,fallback)=>{const hit=process.argv.find(a=>a.startsWith(`--${name}=`));return hit?Number(hit.slice(name.length+3)):fallback;};

async function blend(enginePath,paintPath,{grade=1,mix=0,sigma=.03,clarity=.35,gain=1}={}){
  const pm=await sharp(paintPath).metadata();
  const W=pm.width,H=pm.height,N=W*H;
  const raw=input=>sharp(input).resize(W,H,{fit:'fill',kernel:'lanczos3'}).ensureAlpha().raw().toBuffer();
  const E=await raw(enginePath),P=await raw(paintPath);
  const s=Math.max(2,W*sigma);
  // Alpha-weighted low-pass: blur(rgb·a) / blur(a).
  const shadow=i=>E[i+3]<236&&Math.max(E[i],E[i+1],E[i+2])<40;
  const lowpass=async(src,skipShadow,s=Math.max(2,W*sigma))=>{
    const pre=Buffer.alloc(N*4);
    for(let i=0;i<N*4;i+=4){
      const a=skipShadow&&shadow(i)?0:src[i+3]/255;
      pre[i]=src[i]*a;pre[i+1]=src[i+1]*a;pre[i+2]=src[i+2]*a;pre[i+3]=Math.round(a*255);
    }
    const rgb=await sharp(pre,{raw:{width:W,height:H,channels:4}}).removeAlpha().blur(s).raw().toBuffer();
    const a=await sharp(pre,{raw:{width:W,height:H,channels:4}}).extractChannel(3).blur(s).raw().toBuffer();
    return {rgb,a};
  };
  const [Eb,Pb]=await Promise.all([lowpass(E,true),lowpass(P,false)]);
  const out=Buffer.alloc(N*4);
  for(let i=0,j=0,k=0;i<N*4;i+=4,j+=3,k++){
    const ea=Math.max(Eb.a[k],1)/255,pa=Pb.a[k]/255;
    // Trust the paint's field only where the paint actually has pixels nearby.
    const trust=shadow(i)?0:grade*Math.min(1,pa*4)*Math.min(1,Eb.a[k]/255*4);
    for(let c=0;c<3;c++){
      const graded=E[i+c]+trust*(Pb.rgb[j+c]/Math.max(pa,1/255)-Eb.rgb[j+c]/ea);
      out[i+c]=Math.max(0,Math.min(255,Math.round(graded+(P[i+c]-graded)*mix)));
    }
    out[i+3]=Math.round(E[i+3]+(P[i+3]-E[i+3])*mix);
  }
  if(clarity||gain!==1){
    const base=clarity?await lowpass(out,false,Math.max(2,W*.012)):null;
    for(let i=0,j=0,k=0;i<N*4;i+=4,j+=3,k++){
      if(shadow(i))continue;
      const a=base?Math.max(base.a[k],1)/255:1;
      for(let c=0;c<3;c++){
        const local=base?out[i+c]-base.rgb[j+c]/a:0;
        out[i+c]=Math.max(0,Math.min(255,Math.round((out[i+c]+clarity*local)*gain)));
      }
    }
  }
  return sharp(out,{raw:{width:W,height:H,channels:4}});
}
module.exports={blend};

if(require.main===module){
  const [enginePath,paintPath,outPath]=process.argv.slice(2).filter(a=>!a.startsWith('--'));
  if(!outPath){console.error('usage: blend.cjs <engine.png> <paint.png> <out.png> [--grade=1] [--mix=0] [--sigma=0.03] [--clarity=0.35] [--gain=1]');process.exit(2);}
  blend(enginePath,paintPath,{grade:arg('grade',1),mix:arg('mix',0),sigma:arg('sigma',.03),clarity:arg('clarity',.35),gain:arg('gain',1)})
    .then(img=>img.png().toFile(outPath)).then(()=>console.log(outPath));
}
