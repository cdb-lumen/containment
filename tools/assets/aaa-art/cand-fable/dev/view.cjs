// Dev viewer: node view.cjs <out.jpg> <cols> <cellW> <cellH> <files...>  (flattens on the UI dark, labels each cell)
const path=require('path');const sharp=require(path.resolve('node_modules/sharp'));
const [out,cols,cw,ch,...files]=process.argv.slice(2);const C=+cols,W=+cw,H=+ch,L=20;
(async()=>{
 const rows=Math.ceil(files.length/C),tiles=[];
 for(const [i,f] of files.entries()){
  const x=(i%C)*W,y=Math.floor(i/C)*(H+L);
  tiles.push({input:await sharp(f).resize(W,H,{fit:'contain',background:{r:14,g:22,b:30,alpha:1}}).flatten({background:{r:14,g:22,b:30}}).png().toBuffer(),left:x,top:y});
  const name=path.basename(path.dirname(f))+'/'+path.basename(f).replace(/\.(webp|png|jpg)$/,'');
  tiles.push({input:Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${L}"><rect width="100%" height="100%" fill="#0b1118"/><text x="6" y="14" font-family="Helvetica" font-size="12" fill="#b8c8d6">${name}</text></svg>`),left:x,top:y+H});
 }
 await sharp({create:{width:C*W,height:rows*(H+L),channels:3,background:{r:14,g:22,b:30}}}).composite(tiles).jpeg({quality:90}).toFile(out);
 console.log(out);
})();
