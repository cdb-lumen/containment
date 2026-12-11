// Review the K12 model comparison in the working art directory. Original MIT.
const path = require('node:path');
const sharp = require(path.resolve('node_modules/sharp'));
const dir = path.resolve(process.argv[2] || 'artifacts/nextgen/aaa-art/hands');
const rigs = ['breacher','cryo','pyro','arc'];
const w = 1560, margin = 30, gap = 10;
const overlays = [];
const dark = '#111a21';
const safe = t => t.replaceAll('&','&amp;').replaceAll('<','&lt;');
function label(t, x, y, width, size, colour, weight = 500) {
  const h = Math.ceil(size * 1.5);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${h}">
    <text x="0" y="${size}" font-family="Helvetica Neue,Helvetica,sans-serif" font-size="${size}" font-weight="${weight}" fill="${colour}">${safe(t)}</text></svg>`;
  overlays.push({input: Buffer.from(svg),left:x,top:y});
}
async function tile(file,x,y,width,height,bg=dark) {
  const input = await sharp(file).flatten({background:bg}).resize(width,height,
    {fit:'contain',background:bg}).png().toBuffer();
  overlays.push({input,left:x,top:y});
}
async function studySheet(output, files, columns, width, height) {
  overlays.length = 0;
  const rowHeight = height + 22;
  for (const [i,file] of files.entries()) {
    const x = (i % columns) * width, y = Math.floor(i / columns) * rowHeight;
    await tile(file, x, y, width, height);
    label(path.basename(file, '.png'), x+6, y+height, width-6, 13, '#b8c8d6');
  }
  await sharp({create:{width:columns*width,height:Math.ceil(files.length/columns)*rowHeight,
                       channels:3,background:dark}})
    .composite(overlays).jpeg({quality:90}).toFile(path.join(dir,output));
}
async function main() {
  const white='#edece4', muted='#acc1cf', amber='#e6b866';
  label('Marine selection v2',margin,23,1000,42,white,650);
  label('Articulated pressure gloves',margin,81,900,23,muted);
  const cols=['Dorsal shell','Palm & finger pads','Support hand','Trigger hand'];
  const names=['open-R-back','open-R-palm','grip-breacher-L-side','grip-breacher-R-back'];
  const tw=367,th=304;
  for(let i=0;i<4;i++) label(cols[i],margin+i*(tw+gap),133,tw,21,white);
  for(const [j,folder] of ['before','final'].entries()) {
    const y=177+j*357;
    label(j ? 'V2' : 'INCUMBENT',margin,y-7,400,15,amber,700);
    for(let i=0;i<4;i++) {
      await tile(path.join(dir,folder,names[i]+'.png'),margin+i*(tw+gap),y+23,tw,th,'#303030');
    }
  }
  label('Rig portraits',margin,908,1000,28,white,650);
  for(const [i,rig] of rigs.entries()) {
    const x=margin+i*(tw+gap);
    await tile(path.join(dir,'portraits-preview','portrait-'+rig+'.png'),x,960,tw,300);
    label(rig[0].toUpperCase()+rig.slice(1),x,1271,tw,19,muted);
  }
  await sharp({create:{width:w,height:1324,channels:3,background:dark}})
    .composite(overlays).jpeg({quality:93,mozjpeg:true}).toFile(path.join(dir,'sheet.jpg'));
  overlays.length = 0;
  label('Forearm and lower-body fit',margin,23,1450,38,white,650);
  const studyNames=['breacher-elbow','breacher-hips','breacher-back'];
  for(const [j,folder] of ['before','final'].entries()) {
    const y=98+j*394;
    label(j ? 'V2' : 'INCUMBENT',margin,y,400,16,amber,700);
    for(let i=0;i<3;i++) {
      const x=margin+i*504;
      await tile(path.join(dir,folder,studyNames[i]+'.png'),x,y+32,490,325,'#303030');
    }
  }
  await sharp({create:{width:w,height:887,channels:3,background:dark}})
    .composite(overlays).jpeg({quality:92,mozjpeg:true}).toFile(path.join(dir,'proportions.jpg'));
  overlays.length = 0;
  label('Posed glove contact',margin,23,1100,38,white,650);
  for(const [i,rig] of rigs.entries()) {
    const x=margin+i*(tw+gap);
    label(rig[0].toUpperCase()+rig.slice(1),x,95,tw,21,white);
    for(const [j,view] of ['portrait','three-quarter'].entries()) {
      await tile(path.join(dir,'final',rig+'-'+view+'.png'),x,148+j*332,tw,316,'#303030');
    }
  }
  label('Selector angle above, reverse three-quarter below',margin,834,1200,19,muted);
  await sharp({create:{width:w,height:890,channels:3,background:dark}})
    .composite(overlays).jpeg({quality:92,mozjpeg:true}).toFile(path.join(dir,'rig-holds.jpg'));

  const final = names => names.map(name => path.join(dir,'final',name+'.png'));
  const handViews = ['L','R'].flatMap(side => ['back','palm','side'].map(angle => side+'-'+angle));
  await studySheet('final/open.jpg',final(handViews.map(view => 'open-'+view)),3,420,340);
  await studySheet('final/grip-review.jpg',final(handViews.map(view => 'grip-breacher-'+view)),3,400,320);
  const bodyViews = ['elbow','waist','hips','back'];
  await studySheet('final/figure-review.jpg',final(bodyViews.map(view => 'breacher-'+view)),2,440,360);
  await studySheet('final/display-review.jpg',final(rigs.map(rig => rig+'-detail')),2,480,270);
  await studySheet('final/body-review.jpg',final(rigs.flatMap(rig => bodyViews.map(view => rig+'-'+view))),4,380,280);
  const selectors = [path.resolve('public/assets/ui/studio'),path.join(dir,'portraits-preview')];
  await studySheet('portraits-preview/selector-review.jpg',
    selectors.flatMap(folder => rigs.map(rig => path.join(folder,'portrait-'+rig+'.png'))),4,320,320);

  // The chosen frames scale with the source resolution, but the extracted
  // pixels are never resized. This also supports a lower-resolution review.
  for (const [name,suffix,reference,left,top,width,height] of [
    ['breacher-detail','native',1152,104,282,915,410], ['open-R-back','native',1152,290,230,620,660],
    ['cryo-portrait','crop',896,0,425,570,345],
  ]) {
    const img = sharp(path.join(dir,'final',name+'.png'));
    const size = await img.metadata();
    const pixels = value => Math.round(value * size.width / reference);
    const x = pixels(left), y = pixels(top);
    await img.extract({left:x,top:y,width:Math.min(pixels(width),size.width-x),
                       height:Math.min(pixels(height),size.height-y)})
      .jpeg({quality:93}).toFile(path.join(dir,'final',name+'-'+suffix+'.jpg'));
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
