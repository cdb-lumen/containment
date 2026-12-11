// Review copy with the menu rectangle drawn on it, plus menu-rectangle luma statistics.
// node review.cjs <in.png> <out.jpg> [width] [--mock]
const sharp = require('sharp');
const MENU = {x0: .03, x1: .37, y0: .25, y1: .72};

async function menuLuma(file) {
  const {data, info} = await sharp(file).removeAlpha().raw().toBuffer({resolveWithObject: true});
  const lum = [];
  const x0 = Math.round(MENU.x0 * info.width), x1 = Math.round(MENU.x1 * info.width);
  const y0 = Math.round(MENU.y0 * info.height), y1 = Math.round(MENU.y1 * info.height);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * info.width + x) * 3;
    lum.push(.2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2]);
  }
  lum.sort((a, b) => a - b);
  return {p50: lum[Math.floor(lum.length * .5)], p95: lum[Math.floor(lum.length * .95)], max: lum[lum.length - 1]};
}

async function review(input, output, width = 960, mock = false) {
  const meta = await sharp(input).metadata();
  const w = width, h = Math.round(width * meta.height / meta.width);
  const r = MENU;
  const rect = `<rect x="${r.x0 * w}" y="${r.y0 * h}" width="${(r.x1 - r.x0) * w}" height="${(r.y1 - r.y0) * h}" fill="none" stroke="#ff3cbe" stroke-width="${Math.max(1, w / 640)}" stroke-dasharray="6 4"/>`;
  // Stand-in for the logo and menu: a white title block and four menu lines.
  const block = mock ? `<rect x="${.06 * w}" y="${.30 * h}" width="${.25 * w}" height="${.085 * h}" fill="#f2f2f2"/>` +
    [0, 1, 2, 3].map(k => `<rect x="${.06 * w}" y="${(.46 + k * .055) * h}" width="${.12 * w}" height="${.022 * h}" fill="#e6e6e6" opacity=".9"/>`).join('') : '';
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${mock ? block + rect : rect}</svg>`);
  await sharp(input).removeAlpha().resize(w, h).composite([{input: svg}]).jpeg({quality: 90}).toFile(output);
  return menuLuma(input);
}

module.exports = {review, menuLuma, MENU};
if (require.main === module) {
  const [input, output, width] = process.argv.slice(2);
  review(input, output, Number(width || 960), process.argv.includes('--mock'))
    .then(s => console.log(JSON.stringify({file: input, menuLuma: s})));
}
