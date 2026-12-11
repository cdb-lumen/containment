// Lay out original-size display frames and paired references without cropping them.
const path = require('node:path');
const fs = require('node:fs/promises');
const root = path.resolve(__dirname, '../../../..');
const sharp = require(path.join(root,'node_modules/sharp'));
const out = process.env.CONTAINMENT_ILLUSTRATION_OUTPUT;
const book = require(process.env.CONTAINMENT_ILLUSTRATION_BOOK);
const base='#0d1b26';
const labelColor='#b5c5ce';
async function canvas(file,width,height,tiles,labels) {
  const legends=labels.map(([x,y,content,size])=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'">'+content+'</text>').join('');
  const input=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'"><g font-family="Helvetica" fill="'+labelColor+'">'+legends+'</g></svg>');
  await sharp({create:{width,height,channels:3,background:base}}).composite([...tiles,{input,left:0,top:0}]).jpeg({quality:94,mozjpeg:true}).toFile(file);
}
async function tile(file,w,left,top) {
  return {input:await sharp(file).resize({width:w}).flatten({background:base}).png().toBuffer(),left,top};
}
async function pairing(folder=out,filename='finish-pairing.jpg') {
  const labels=[[18,28,'PAINTED CHARACTER',14],[432,28,'ARMOURY / KA12',14],[432,299,'REQUISITION / MEDICAL',14]];
  const shots=[await tile(path.join(root,'artifacts/nextgen/aaa-art/lookdev/paint/anchor.png'),396,18,40),
    await tile(path.join(folder,'weapon-shotgun.png'),426,432,40),await tile(path.join(folder,'service-medkit.png'),426,432,309)];
  await canvas(path.join(out,filename),876,496,shots,labels);
}
async function sheets() {
  await fs.mkdir(out,{recursive:true});
  const names=Object.keys(book);
  const pairs=[],pairLabels=[[16,29,'CURRENT GAME',17],[672,29,'PRODUCT ILLUSTRATIONS',17]];
  let y=44;
  for(const name of names) {
    const [w,h]=book[name].size.map(v=>v/2);
    pairs.push(await tile(path.join(root,book[name].incumbent),w,16,y),
      await tile(path.join(out,name+'.png'),w,672,y));
    pairLabels.push([16,y+h+21,name,14]);y+=h+44;
  }
  await canvas(path.join(out,'sheet.jpg'),1328,y,pairs,pairLabels);
  const images=[],labels=[]; y=16;
  for(const family of ['weapon','service']) {
    const subset=names.filter(name=>name.startsWith(family+'-'));
    for(let i=0;i<subset.length;i+=2) {
      const row=subset.slice(i,i+2);
      for(const [col,name] of row.entries()) {
        const [w,h]=book[name].size.map(v=>v/2);
        const x=16+656*col;
        images.push(await tile(path.join(out,name+'.png'),w,x,y));
        labels.push([x,y+h+22,name,14]);
      }
      y+=book[row[0]].size[1]/2+42;
    }
  }
  await canvas(path.join(out,'sheet-small.jpg'),1328,y,images,labels);
  await pairing();
}
const task=process.argv[2]==='pilot-pairing'
  ? pairing(path.join(out,'review/review'),'review/pilot-finish-pairing.jpg')
  : sheets();
task.catch(err=>{console.error(err);process.exitCode=1;});
