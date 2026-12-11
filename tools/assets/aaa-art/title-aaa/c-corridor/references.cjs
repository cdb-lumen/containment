/* Reference review resizes and 100% crops. Do not use any painted references. */
const sharp=require('sharp');
const d='artifacts/nextgen/aaa-art/title-aaa/c-corridor/work';
const images=[
  'public/assets/ui/u10/title-1920.webp',
  'artifacts/nextgen/aaa-art/final/real/title/title.png',
  'artifacts/nextgen/aaa-art/ingame/key/title.png',
];
Promise.all(images.map(async(p,i)=>{
  const a=sharp(p), {width:w,height:h}=await a.metadata();
  await a.clone().resize(1000).jpeg().toFile(d+'/source-'+i+'.jpg');
  await a.extract({left:Math.round(w*.43),top:Math.round(h*.20),
    width:Math.min(1050,Math.floor(w*.56)),height:Math.min(740,Math.floor(h*.72))}).jpeg().toFile(d+'/native-'+i+'.jpg');
})).catch(e=>{console.error(e);process.exitCode=1;});
