const sharp = require('sharp');
const path = require('node:path');
const sources = [
    'public/assets/ui/u10/title-1920.webp',
    'artifacts/nextgen/aaa-art/final/real/title/title.png',
    'artifacts/nextgen/aaa-art/ingame/key/title.png',
];
const target = 'artifacts/nextgen/aaa-art/title-aaa/a-lunge/work';
(async()=>{
    for(const [i,p] of sources.entries()){
        const {width:w,height:h}=await sharp(p).metadata();
        await sharp(p).resize(960).jpeg().toFile(path.join(target,'look'+i+'.jpg'));
        await sharp(p).extract({left:Math.floor(w*.44),top:Math.floor(h*.20),
            width:Math.floor(w*.53),height:Math.floor(h*.54)}).jpeg().toFile(path.join(target,'detail'+i+'.jpg'));
    }
})().catch(err=>{console.error(err);process.exitCode=1;});
