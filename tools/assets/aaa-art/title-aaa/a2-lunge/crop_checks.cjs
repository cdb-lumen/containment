// A stationary flat picture in the game's full-viewport title shell. Both requested
// aspect ratios use center, and both axes of the picture extend 1.5% past the shell.
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');

async function cropChecks(out) {
    const title = path.join(out, 'title.png');
    const {width: sw, height: sh} = await sharp(title).metadata();
    const cast = JSON.parse(await fs.readFile(path.join(out,'work/cast-bounds.json'),'utf8'));
    const checks = {};
    for (const [label, w, h] of [['16x9',1280,720],['16x10',1280,800]]) {
        const scale = Math.max(1.03*w/sw,1.03*h/sh);
        const width = w/scale, height = h/scale;
        const left = (sw-width)/2, top = (sh-height)/2;
        const crop = {left:Math.round(left),top:Math.round(top),
            width:Math.round(width),height:Math.round(height)};
        const pixels = await sharp(title).extract(crop).resize(w,h).removeAlpha().raw().toBuffer();
        await sharp(pixels,{raw:{width:w,height:h,channels:3}})
            .jpeg({quality:96}).toFile(path.join(out,'menu-crop-'+label+'.jpg'));
        const histogram = new Uint32Array(256);
        let count = 0;
        for (let y=Math.ceil(.25*h); y<.72*h; y++) {
            for (let x=Math.ceil(.03*w); x<.37*w; x++) {
                const i=3*(y*w+x);
                histogram[Math.round(.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2])]++;
                count++;
            }
        }
        let total=0;
        const p95=histogram.findIndex(n => (total+=n)>=count*.95);
        const bounds = Object.fromEntries(Object.entries(cast).map(([name,[x0,y0,x1,y1]]) =>
            [name,[(sw*x0-left)/width,(sh*y0-top)/height,(sw*x1-left)/width,(sh*y1-top)/height]]));
        checks[label] = {viewport:[w,h],sourceWindow:[left,top,width,height],menuP95:p95,bounds};
    }
    await fs.writeFile(path.join(out,'review/menu-crops.json'),JSON.stringify(checks,null,2)+'\n');
    const pair = await Promise.all([path.join(out,'../a-lunge/title.png'),title].map(async (file,i)=>({
        input:await sharp(file).resize(1280,720).png().toBuffer(),left:i*1280,top:0
    })));
    await sharp({create:{width:2560,height:720,channels:3,background:'#131719'}})
        .composite(pair).jpeg({quality:95}).toFile(path.join(out,'compare-a-vs-a2.jpg'));
    await sharp(path.join(out,'compare-a-vs-a2.jpg')).resize(1280)
        .jpeg({quality:95}).toFile(path.join(out,'work/compare-review.jpg'));
}
module.exports = cropChecks;
