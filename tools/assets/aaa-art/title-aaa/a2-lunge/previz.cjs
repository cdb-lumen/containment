const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const root = path.resolve(__dirname, '../../../../..');
const dir = path.join(root, 'artifacts/nextgen/aaa-art/title-aaa/a2-lunge/previz');
const rect = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540"><rect x="28.8" y="135" width="326.4" height="253.8" fill="none" stroke="#dac296" stroke-dasharray="6 4" stroke-width="1.5"/></svg>');
(async () => {
    const tiles = [];
    for (const [i,name] of ['low','eye','high'].entries()) {
        const file = path.join(dir,name + '.png');
        if (!fs.existsSync(file)) continue;
        const review = path.join(dir,name + '-menu.png');
        await sharp(file).composite([{input:rect}]).png().toFile(review);
        tiles.push({input:await sharp(review).resize(320,180).png().toBuffer(),left:i*320,top:0});
    }
    await sharp({create:{width:960,height:180,channels:3,background:'#131719'}})
        .composite(tiles).png().toFile(path.join(dir,'thumbnail-strip.png'));
})().catch(err => {console.error(err); process.exitCode = 1;});
