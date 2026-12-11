// First shell finish: grade, floor falloff, vignette, bloom and grain on the flat frame and
// on each plate (the same per-pixel operations, so the plates register), then the menu
// recomposite, registration numbers, menu mock and review crops.
//   node finish.cjs [rawDir] [name]
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../../../..');
const sharp = require(path.join(root, 'node_modules/sharp'));
const {review, menuLuma, MENU} = require('./review.cjs');
const out = path.join(root, 'artifacts/nextgen/aaa-art/title-aaa/b-first-shell');
const raw = path.resolve(process.argv[2] || path.join(out, 'work/final'));
const name = process.argv[3] || 'B';
const W = 2560, H = 1440;
const LAYERS = ['background', 'midground', 'hero', 'foreground', 'fog'];
const FOG_OPACITY = .55; // .key-art-layered .ka-fog in src/ui/styles/title-key-art.css
for (const d of ['plates', 'review', 'previz']) fs.mkdirSync(path.join(out, d), {recursive: true});

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
function hash(x, y) {
  let h = Math.imul(x + 31, 0x1b873593) ^ Math.imul(y + 977, 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 13), 0x85ebca6b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Spatial factor: a quiet floor (the marine's shins and the deck fall off), a vignette
// centred on the shot, and a touch more darkness in the menu third.
function field(x, y) {
  const u = x / W, v = y / H;
  const floor = 1 - .30 * smooth(.66, 1.0, v);
  const dx = (u - .6) * 1.25, dy = (v - .40);
  const r = Math.sqrt(dx * dx + dy * dy);
  const vig = 1 - .38 * smooth(.38, .95, r);
  return floor * vig;
}

// Pointwise colour: gentle S-curve and a split tone (cool shadows, warm highlights).
function tone(r, g, b) {
  const l = .2126 * r + .7152 * g + .0722 * b;
  const s = smooth(-.05, 1.05, l) * .22 + l * .78;
  const k = l > 1e-4 ? s / l : 1;
  r *= k; g *= k; b *= k;
  const hi = smooth(.35, .9, s), lo = 1 - smooth(.02, .3, s);
  r += .018 * hi - .006 * lo; g += .004 * hi + .002 * lo; b += -.016 * hi + .010 * lo;
  return [r, g, b];
}

async function load(file) {
  const {data, info} = await sharp(file).ensureAlpha().resize(W, H, {kernel: 'lanczos3'}).raw().toBuffer({resolveWithObject: true});
  return {data, w: info.width, h: info.height};
}

// Bloom from the brightest sources of this layer only (premultiplied), two radii.
async function bloom(img) {
  const {data, w, h} = img;
  const bright = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const j = i * 4, a = data[j + 3] / 255;
    const l = (.2126 * data[j] + .7152 * data[j + 1] + .0722 * data[j + 2]) / 255;
    const k = smooth(.72, .98, l) * a;
    for (let c = 0; c < 3; c++) bright[i * 3 + c] = Math.round(data[j + c] * k);
  }
  const opts = {raw: {width: w, height: h, channels: 3}};
  const near = await sharp(bright, opts).blur(9).raw().toBuffer();
  const far = await sharp(bright, opts).blur(42).raw().toBuffer();
  return {near, far};
}

async function finish(src, opaque, scale = 1) {
  const img = await load(src);
  const {data, w, h} = img;
  const glow = await bloom(img);
  const res = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, j = i * 4;
    let a = data[j + 3] / 255;
    const f = field(x, y);
    // Grade the straight colour; re-premultiply for the bloom and grain additions.
    let [r, g, b] = a > 0 ? tone(data[j] / 255, data[j + 1] / 255, data[j + 2] / 255) : [0, 0, 0];
    r *= f * a; g *= f * a; b *= f * a;
    const br = (glow.near[i * 3] * .22 + glow.far[i * 3] * .12) / 255;
    const bg = (glow.near[i * 3 + 1] * .22 + glow.far[i * 3 + 1] * .12) / 255;
    const bb = (glow.near[i * 3 + 2] * .22 + glow.far[i * 3 + 2] * .12) / 255;
    r += br * f; g += bg * f; b += bb * f;
    a = Math.max(a, clamp(Math.max(br, bg, bb) * f));
    const grain = (hash(x, y) - .5) * (2.4 / 255) * a;
    r += grain; g += grain; b += grain;
    if (scale !== 1) { r *= scale; g *= scale; b *= scale; a = Math.min(1, a * scale); }
    if (opaque) a = 1;
    // Store straight alpha PNG.
    const ia = a > 1e-5 ? 1 / a : 0;
    res[j] = Math.round(clamp(r * ia) * 255);
    res[j + 1] = Math.round(clamp(g * ia) * 255);
    res[j + 2] = Math.round(clamp(b * ia) * 255);
    res[j + 3] = Math.round(a * 255);
  }
  const s = sharp(res, {raw: {width: w, height: h, channels: 4}});
  return opaque ? s.removeAlpha() : s;
}

// The rendered fog plate (work/<name>-fog.png) clips: thin haze and the flash glow carry
// more light than alpha, which a straight-alpha PNG cannot store. The shipped fog plate is
// therefore the atmosphere solved per pixel as the remainder between the graded flat frame
// and the four graded solid plates, authored for the menu's 55 % fog opacity.
async function solveFog(flat) {
  const plates = LAYERS.slice(0, 4).map(l => path.join(out, 'plates', l + '.png'));
  const comp = await sharp(plates[0]).composite(plates.slice(1).map(input => ({input}))).removeAlpha().raw().toBuffer();
  const target = await sharp(flat).removeAlpha().raw().toBuffer();
  const fog = Buffer.alloc(W * H * 4);
  let clipped = 0;
  for (let i = 0; i < W * H; i++) {
    let need = 0;
    for (let c = 0; c < 3; c++) {
      const b = comp[i * 3 + c] / 255, f = target[i * 3 + c] / 255;
      if (f > b) need = Math.max(need, (f - b) / Math.max(1e-4, 1 - b));
    }
    let a = need / FOG_OPACITY;
    if (a > 1) { a = 1; clipped++; }
    const eff = a * FOG_OPACITY;
    for (let c = 0; c < 3; c++) {
      const b = comp[i * 3 + c] / 255, f = target[i * 3 + c] / 255;
      fog[i * 4 + c] = eff > 1e-4 ? Math.round(clamp(b + Math.max(0, f - b) / eff) * 255) : 0;
    }
    fog[i * 4 + 3] = Math.round(a * 255);
  }
  await sharp(fog, {raw: {width: W, height: H, channels: 4}}).png().toFile(path.join(out, 'plates', 'fog.png'));
  return clipped;
}

async function recompose(target) {
  const plates = LAYERS.map(l => path.join(out, 'plates', l + '.png'));
  const fog = await sharp(plates[4]).ensureAlpha().raw().toBuffer({resolveWithObject: true});
  for (let i = 3; i < fog.data.length; i += 4) fog.data[i] = Math.round(fog.data[i] * FOG_OPACITY);
  const haze = await sharp(fog.data, {raw: fog.info}).png().toBuffer();
  await sharp(plates[0]).composite([...plates.slice(1, 4).map(input => ({input})), {input: haze}])
    .removeAlpha().png().toFile(target);
}

async function registration(a, b) {
  const [x, y] = await Promise.all([a, b].map(f => sharp(f).removeAlpha().raw().toBuffer()));
  const d = new Float64Array(x.length);
  let sum = 0;
  for (let i = 0; i < x.length; i++) { d[i] = Math.abs(x[i] - y[i]); sum += d[i]; }
  const sorted = Array.from(d).sort((p, q) => p - q);
  return {meanAbs: +(sum / x.length).toFixed(3), p95: sorted[Math.floor(sorted.length * .95)], p99: sorted[Math.floor(sorted.length * .99)], max: sorted[sorted.length - 1]};
}

async function crops(flat) {
  const anchors = JSON.parse(fs.readFileSync(path.join(raw, name + '-anchors.json')));
  const sx = W / anchors.width, sy = H / anchors.height;
  const box = (k, w, h, dx = 0, dy = 0) => {
    const [x, y] = anchors[k];
    return {left: Math.round(clamp(x * sx - w / 2 + dx, 0, W - w)), top: Math.round(clamp(y * sy - h / 2 + dy, 0, H - h)), width: w, height: h};
  };
  const list = {
    'crop-helmet': box('head', 420, 380, -20, 10),
    'crop-hand-support': box('hand.R', 360, 300),
    'crop-hand-grip': box('hand.L', 360, 300),
    'crop-brute-head': box('brute', 640, 560),
    'crop-muzzle': box('muzzle', 520, 360, -60, 0),
    'crop-foreground': {left: 0, top: 1040, width: 900, height: 400},
  };
  for (const [n, r] of Object.entries(list)) await sharp(flat).extract(r).png().toFile(path.join(out, 'review', n + '.png'));
  return list;
}

(async () => {
  const flat = path.join(out, 'title.png');
  await (await finish(path.join(raw, name + '.png'), true)).png().toFile(flat);
  const report = {menuLuma: await menuLuma(flat)};
  const have = LAYERS.slice(0, 4).every(l => fs.existsSync(path.join(raw, `${name}-${l}.png`)));
  if (have) {
    for (const l of LAYERS.slice(0, 4)) {
      const s = await finish(path.join(raw, `${name}-${l}.png`), l === 'background');
      await s.png().toFile(path.join(out, 'plates', l + '.png'));
    }
    await solveFog(flat);
    const rec = path.join(out, 'title-recomposed.png');
    await recompose(rec);
    report.registration = await registration(flat, rec);
    const pair = await Promise.all([flat, rec].map(f => sharp(f).resize(960).png().toBuffer()));
    const full = await sharp(flat).composite([{input: rec, blend: 'difference'}]).png().toBuffer();
    const diff = await sharp(full).resize(960).linear(6, 0).png().toBuffer();
    await sharp({create: {width: 2880, height: 540, channels: 3, background: '#000'}})
      .composite(pair.map((input, i) => ({input, left: i * 960, top: 0})).concat([{input: diff, left: 1920, top: 0}]))
      .jpeg({quality: 90}).toFile(path.join(out, 'review', 'registration.jpg'));
  }
  // Menu mock: frame at 1280 with the menu rectangle and a white block for the logo.
  await review(flat, path.join(out, 'menu-mock.jpg'), 1280, true);
  await review(flat, path.join(out, 'review', 'frame-1280.jpg'), 1280, false);
  await sharp(flat).resize(320).png().toFile(path.join(out, 'review', 'frame-320.png'));
  await sharp(path.join(out, 'menu-mock.jpg')).resize(320).png().toFile(path.join(out, 'review', 'frame-320-menu.png'));
  report.crops = await crops(flat);
  fs.writeFileSync(path.join(out, 'review', 'finish-report.json'), JSON.stringify(report, null, 1));
  console.log(JSON.stringify(report));
})();
