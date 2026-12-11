const sharp = require('sharp');

async function main([mode, source, output, w, h, fit = 'cover']) {
  if (mode === 'composite') {
    const layers = [w, h, fit].map(input => ({ input }));
    await sharp(source).composite(layers).removeAlpha().png().toFile(output);
    return;
  }
  if (mode === 'proof') {
    const metadata = await sharp(source).metadata();
    const [left, top, width, height] = fit.split(',').map(Number);
    const crop = await sharp(source).extract({left, top, width, height}).png().toBuffer();
    const panels = await Promise.all(['#0b292d', '#dddfe1'].map(background => sharp(crop)
      .flatten({ background }).resize(width * 2, height * 2, { kernel: 'nearest' }).png().toBuffer()));
    if (!metadata.hasAlpha) throw Error('No alpha channel to inspect');
    await sharp({create:{width:width*4,height:height*2,channels:3,background:'#000'}})
      .composite(panels.map((input,i) => ({input,left:i*width*2,top:0}))).png().toFile(output);
    return;
  }
  if (mode === 'place') {
    const [left, top, maxWidth, maxHeight] = fit.split(',').map(Number);
    const trimmed = await sharp(source).trim({ background: '#00000000', threshold: 8 }).png().toBuffer();
    const { width, height } = await sharp(trimmed).metadata();
    const scale = Math.min(maxWidth / width, maxHeight / height, 1.25);
    const stamp = await sharp(trimmed).resize(Math.round(width * scale), Math.round(height * scale), {
      kernel: sharp.kernel.lanczos3
    }).png().toBuffer();
    const layers = [{ input: stamp, left, top }];
    if (fit.endsWith(',brute-shadow')) {
      // Traveling contact shadow for the 1920x1080 midground registration.
      const soft = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
        <defs><radialGradient id="shadow"><stop stop-color="#01080b" stop-opacity=".85"/>
        <stop offset=".55" stop-color="#01080b" stop-opacity=".51"/>
        <stop offset="1" stop-color="#01080b" stop-opacity="0"/></radialGradient></defs>
        <ellipse cx="1095" cy="861" rx="283" ry="68" transform="rotate(7 1095 861)" fill="url(#shadow)"/>
        <ellipse cx="868" cy="846" rx="67" ry="18" fill="url(#shadow)"/>
        <ellipse cx="1123" cy="912" rx="79" ry="19" fill="url(#shadow)"/>
      </svg>`);
      layers.unshift({ input: soft, left: 0, top: 0 });
    }
    await sharp({ create: { width: +w, height: +h, channels: 4, background: '#00000000' } })
      .composite(layers).png().toFile(output);
    return;
  }
  if (mode !== 'resize') throw Error('Expected resize, composite or proof');
  const width = Number(w), height = Number(h);
  const metadata = await sharp(source).metadata();
  const scale = (fit === 'cover' ? Math.max : Math.min)(width / metadata.width, height / metadata.height);
  if (scale > 1.25) throw Error(`Required scale ${scale.toFixed(3)} exceeds 1.25×`);
  await sharp(source).resize(width, height, {
    fit, kernel: sharp.kernel.lanczos3, background: '#00000000'
  }).png().toFile(output);
}

main(process.argv.slice(2)).catch(err => { console.error(err.message); process.exitCode = 1; });
