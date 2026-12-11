#!/usr/bin/env node
/**
 * Exposure ruler for interface renders. Prints one row per image and flags rows outside the set's limits.
 *
 *   node tools/assets/aaa-art/check.cjs <file-or-dir>... [--json]
 *
 * Opaque images:   clip  share of pixels with every channel >= 250          flag above 1.5 %
 *                  black share of pixels with luma <= 6                      flag above 10 %
 *                  mean  mean luma (0-255)                                   flag outside 38-95
 * Cutouts (alpha): measured over pixels with alpha >= 128
 *                  mean  mean luma                                           flag below 80
 *                  p10   10th-percentile luma (are the limbs readable?)      flag below 22
 *                  cover share of the frame the subject occupies
 * These are diagnostics for the person looking at the image, not a gate.
 */
const fs=require('fs'),path=require('path'),sharp=require('sharp');
const inputs=process.argv.slice(2).filter(a=>!a.startsWith('--')),json=process.argv.includes('--json');
const files=inputs.flatMap(p=>fs.statSync(p).isDirectory()?fs.readdirSync(p).filter(n=>/\.(png|webp)$/.test(n)).sort().map(n=>path.join(p,n)):[p]);
(async()=>{
  const rows=[];
  for(const file of files){
    const {data,info}=await sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const n=info.width*info.height,hist=new Uint32Array(256);
    let clip=0,black=0,sum=0,solid=0,transparent=0;
    for(let i=0;i<data.length;i+=4){
      const a=data[i+3];if(a<128){transparent++;continue;}
      const l=Math.round(.2126*data[i]+.7152*data[i+1]+.0722*data[i+2]);
      solid++;sum+=l;hist[l]++;if(l<=6)black++;if(data[i]>=250&&data[i+1]>=250&&data[i+2]>=250)clip++;
    }
    const cutout=transparent/n>.02;let acc=0,p10=0;
    for(let l=0;l<256;l++){acc+=hist[l];if(acc>=solid*.1){p10=l;break;}}
    const row={file:path.basename(file),size:`${info.width}x${info.height}`,kind:cutout?'cutout':'opaque',mean:+(sum/Math.max(solid,1)).toFixed(1),p10,
      clip:+(100*clip/Math.max(solid,1)).toFixed(2),black:+(100*black/Math.max(solid,1)).toFixed(1),cover:+(100*solid/n).toFixed(0)};
    row.flags=(cutout?[row.mean<80&&'dark',row.p10<22&&'limbs-black']:[row.clip>1.5&&'clipped',row.black>10&&'void',(row.mean<38||row.mean>95)&&'exposure']).filter(Boolean).join(',');
    rows.push(row);
  }
  if(json){console.log(JSON.stringify(rows,null,2));return;}
  for(const r of rows)console.log(`${r.file.padEnd(40)} ${r.size.padEnd(10)} ${r.kind.padEnd(7)} mean ${String(r.mean).padStart(5)}  p10 ${String(r.p10).padStart(3)}  clip ${String(r.clip).padStart(5)}%  black ${String(r.black).padStart(5)}%  cover ${String(r.cover).padStart(3)}%  ${r.flags}`);
  console.log(`${rows.filter(r=>r.flags).length} of ${rows.length} flagged`);
})();
