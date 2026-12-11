const sharp = require('sharp');
const path = require('node:path');
const sources = [
    'public/assets/ui/u10/title-1920.webp',
    'artifacts/nextgen/aaa-art/final/real/title/title.png',
    'artifacts/nextgen/aaa-art/ingame/key/title.png',
];
const target = 'artifacts/nextgen/aaa-art/title-aaa/a2-lunge/work';
(async()=>{
    for(const [i,p] of sources.entries()){
        const {width:w,height:h}=await sharp(p).metadata();
        await sharp(p).resize(960).jpeg().toFile(path.join(target,'look'+i+'.jpg'));
        await sharp(p).extract({left:Math.floor(w*.44),top:Math.floor(h*.20),
            width:Math.floor(w*.53),height:Math.floor(h*.54)}).jpeg().toFile(path.join(target,'detail'+i+'.jpg'));
    }
})().catch(err=>{console.error(err);process.exitCode=1;});
(async () => {
    const source = 'artifacts/nextgen/aaa-art/';
    for (const [file, label] of [['title-aaa/a-lunge/title.png','a'],
        ['title-aaa/b-first-shell/title.png','b'],['after/title-aaa-menus.jpg','menus']]) {
        await sharp(source+file).resize(960).jpeg().toFile(path.join(target,label+'.jpg'));
        if (label === 'a') for (let j=0;j<2;j++) for(let i=0;i<2;i++) {
            await sharp(source+file).extract({left:i*1280,top:j*720,width:1280,height:720})
                .jpeg({quality:98}).toFile(path.join(target,'a'+i+j+'.jpg'));
        }
    }
})().catch(err=>{console.error(err); process.exitCode=1;});
