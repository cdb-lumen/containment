// Register independently rendered coverage against the in-room brood lighting,
// expose the pressure leaf for type, and inspect the actual menu compositing order.
const sharp = require('sharp');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../../../..');
const out = path.join(root, 'artifacts/nextgen/aaa-art/title-aaa/a2-lunge');
const work = path.join(out, 'work'), plates = path.join(out, 'plates'), review = path.join(out, 'review');
const plateNames = ['background','midground','hero','foreground','fog'];
const image = (dir,name) => path.join(dir,name+'.png');
const clamp = x => Math.max(0,Math.min(1,x));
const smooth = x => { x=clamp(x); return x*x*(3-2*x); };
const byte = x => Math.max(0,Math.min(255,Math.round(x)));
async function read(file) {
    return sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject:true});
}
async function finish(frame,file,opaque) {
    const {data,info} = frame;
    const {width:w,height:h} = info;
    // This feathered flag sits over the type area. Ease it away above and below the copy.
    for(let y=0;y<h;y++) {
        const v=(y+.5)/h;
        const band=smooth((v-.12)/.12)*smooth((.86-v)/.12);
        for(let x=0;x<w;x++) {
            const u=(x+.5)/w, i=(y*w+x)*4;
            const flag=(1-smooth((u-.34)/.085))*(.36+.24*band);
            const corner=.065*clamp((Math.hypot((u-.52)*1.5,v-.50)-.45)/.45);
            // Let the overhead grilles and the lamp roll into the upper frame edge.
            const topFlag=.23*(1-smooth(v/.23))*smooth((u-.35)/.09);
            const gain=(1-flag-corner)*(1-topFlag);
            for(let c=0;c<3;c++) data[i+c]=byte(data[i+c]*gain);
        }
    }
    // A restrained halation shoulder taken only from hot exposed sources.
    const bright=Buffer.alloc(w*h*3);
    for(let i=0,k=0;i<data.length;i+=4,k+=3) {
        const val=Math.max(data[i],data[i+1],data[i+2]);
        const hot=smooth((val-183)/62)*data[i+3]/255;
        for(let c=0;c<3;c++) bright[k+c]=byte(data[i+c]*hot);
    }
    const glow=await sharp(bright,{raw:{width:w,height:h,channels:3}})
        .blur(Math.max(.4,4.0*w/2560)).raw().toBuffer();
    for(let i=0,k=0;i<data.length;i+=4,k+=3) {
        if(!data[i+3])continue;
        for(let c=0;c<3;c++) data[i+c]=byte(data[i+c]+glow[k+c]*.095*(1-data[i+c]/255));
    }
    // Restore a small amount of native microcontrast after the optical bloom.
    // Work on luminance. Exclude alpha boundaries so an isolated layer has no fringe.
    if(w>=1920) {
        const low=await sharp(data,{raw:info}).blur(1.05).raw().toBuffer();
        for(let i=0;i<data.length;i+=4) {
            if(data[i+3]<252 || low[i+3]<252) continue;
            const detail=.2126*(data[i]-low[i])+.7152*(data[i+1]-low[i+1])+.0722*(data[i+2]-low[i+2]);
            const lift=Math.max(-4,Math.min(4,detail*.63));
            for(let c=0;c<3;c++) data[i+c]=byte(data[i+c]+lift);
        }
    }
    let output=sharp(data,{raw:info});
    if(opaque)output=output.removeAlpha();
    await output.png({compressionLevel:7}).toFile(file);
}
function percentile(counts, fraction) {
    const threshold=counts.reduce((sum,n)=>sum+n,0)*fraction;
    let n=0;
    for(let i=0;i<counts.length;i++){n+=counts[i];if(n>=threshold)return i;}
    return counts.length-1;
}
function menuStats(a,info) {
    const {width:w,height:h}=info, hist=new Uint32Array(256);
    for(let y=Math.ceil(.25*h);y<.72*h;y++)for(let x=Math.ceil(.03*w);x<.37*w;x++){
        const i=(y*w+x)*4;
        hist[byte(.2126*a[i]+.7152*a[i+1]+.0722*a[i+2])]++;
    }
    return {p50:percentile(hist,.5),p95:percentile(hist,.95),p99:percentile(hist,.99)};
}
async function mock(file,destination) {
    const svg=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720">
    <g fill="none" stroke="#bcc8c8" opacity=".66"><rect x="38.4" y="180" width="435.2" height="338.4"/></g>
    <g fill="#f3f5ef" font-family="Helvetica, sans-serif"><text x="60" y="270" font-size="47" font-weight="bold" letter-spacing="2">CONTAINMENT</text>
    <text x="63" y="347" font-size="24">Continue</text><text x="63" y="397" font-size="24">New run</text><text x="63" y="447" font-size="24">Settings</text></g></svg>`);
    await sharp(file).resize(1280,720).composite([{input:svg}]).jpeg({quality:95}).toFile(destination);
}
async function reviewFrame(title){
    const {width:w,height:h}=await sharp(title).metadata();
    await mock(title,path.join(out,'menu-mock.jpg'));
    await sharp(title).resize(1280).png().toFile(image(review,'frame-1280'));
    await sharp(title).resize(480).png().toFile(image(review,'frame-480'));
    await sharp(title).resize(320).png().toFile(image(review,'frame-320'));
    await sharp(path.join(out,'menu-mock.jpg')).resize(320).png().toFile(image(review,'menu-320'));
    const wrists=JSON.parse(fs.readFileSync(path.join(work,'wrists.json')));
    const crops={
        helmet:[.782,.272,465,355],
        'support-hand':[wrists.R[0]-.006,wrists.R[1]-.016,358,236],
        'firing-hand':[wrists.L[0]-.033,wrists.L[1]-.017,337,246],
        'brute-head':[.496,.503,502,510],
        'foreground-rail':[.937,.951,316,132],
    };
    for(const [name,[u,v,width,height]] of Object.entries(crops)){
        const left=Math.round(Math.max(0,Math.min(w-width,u*w-width/2)));
        const top=Math.round(Math.max(0,Math.min(h-height,v*h-height/2)));
        await sharp(title).extract({left,top,width,height}).png().toFile(image(review,name));
    }
}
async function main(){
    if(process.argv[2]==='study'){
        const f=await read(image(work,'finish'));
        await finish(f,image(work,'graded-study'),true);
        await sharp(image(work,'graded-study')).resize(480,270).png().toFile(image(work,'study-480'));
        console.log('Study menu',menuStats(f.data,f.info));
        return;
    }
    const title=image(out,'title'),recomposed=image(out,'title-recomposed');
    await finish(await read(image(work,'beauty')),title,true);
    await reviewFrame(title);
    if(process.argv[2]==='beauty')return;
    for(const n of plateNames){
        const f=await read(image(work,n));
        if(n==='midground'){
            const room=await read(image(work,'background')),combined=await read(image(work,'room-brood'));
            for(let i=0;i<f.data.length;i+=4){
                const alpha=f.data[i+3]/255;
                if(alpha<=.075) continue;
                for(let c=0;c<3;c++)
                    f.data[i+c]=byte((combined.data[i+c]-(1-alpha)*room.data[i+c])/alpha);
            }
        }
        await finish(f,image(plates,n),n==='background');
    }
    await sharp(image(work,'background')).resize(640).png().toFile(image(work,'room-study'));
    const fog=await read(image(plates,'fog'));
    for(let i=3;i<fog.data.length;i+=4)fog.data[i]=byte(fog.data[i]*.55);
    const layers=plateNames.slice(1,-1).map(n=>({input:image(plates,n)}));
    layers.push({input:await sharp(fog.data,{raw:fog.info}).png().toBuffer()});
    await sharp(image(plates,'background')).composite(layers).removeAlpha().png().toFile(recomposed);
    const frames=await Promise.all([title,recomposed].map(file=>sharp(file).resize(640,360).png().toBuffer()));
    await sharp({create:{width:1280,height:360,channels:3,background:'#182026'}})
        .composite(frames.map((input,i)=>({input,left:640*i,top:0}))).png()
        .toFile(image(review,'registration-pair'));
    const a=await read(title),b=await read(recomposed);
    const hist=new Uint32Array(256);
    let total=0;
    for(let i=0;i<a.data.length;i+=4)for(let c=0;c<3;c++){
        const e=Math.abs(a.data[i+c]-b.data[i+c]); total+=e;hist[e]++;
    }
    const report={size:[a.info.width,a.info.height],meanAbsoluteRGB:total/(a.info.width*a.info.height*3),
        p95AbsoluteRGB:percentile(hist,.95),p99AbsoluteRGB:percentile(hist,.99),
        menuLuma:{flat:menuStats(a.data,a.info),recomposed:menuStats(b.data,b.info)},
        menuOpacity:{fog:.55},layers:plateNames};
    report.menuCastCoverage={};
    for(const n of ['midground','hero']){
        const mask=await read(image(plates,n));
        let substantial=0,peak=0;
        for(let y=Math.ceil(.25*mask.info.height);y<.72*mask.info.height;y++){
            for(let x=Math.ceil(.03*mask.info.width);x<.37*mask.info.width;x++){
                const alpha=mask.data[(y*mask.info.width+x)*4+3];
                if(alpha>25)substantial++;
                peak=Math.max(peak,alpha);
            }
        }
        report.menuCastCoverage[n]={pixelsAboveTenPercent:substantial,maxAlphaByte:peak};
    }
    fs.writeFileSync(path.join(review,'registration.json'),JSON.stringify(report,null,2)+'\n');
    await require('./crop_checks.cjs')(out);
    console.log(report);

}
main().catch(e=>{console.error(e);process.exitCode=1;});
