const { spawnSync } = require('node:child_process');
const path = require('node:path');

const base = 'artifacts/nextgen/aaa-art';
const paint = base + '/lookdev/paint';
const studio = 'public/assets/ui/studio';
const u10 = 'public/assets/ui/u10';
const pairs = [
  ['title.png', u10+'/title-1280.jpg'],
  ...['breacher','cryo','pyro','arc'].map(x=>[`portrait-${x}.png`, `${studio}/portrait-${x}.png`]),
  ['threat-brute.png', studio+'/route-threat-brute.webp'],
  ...['service-medkit','weapon-shotgun','reward-pyro','route-armory','lesson-brute'].map(x=>[`${x}.png`, `${studio}/${x}.webp`]),
  ...['background','midground','hero','foreground'].map(x=>[`title-plates/${x}.png`, `${u10}/${x}-1280.png`]),
  ['title-recomposed.png', u10+'/title-1280.jpg']
];
function sheet(name,c,w,h,files) {
  const result = spawnSync(process.execPath,[path.join(base,'sheet.cjs'),`${paint}/${name}.jpg`,c,w,h,...files],{stdio:'inherit'});
  if(result.status !== 0) process.exit(1);
}
const available = pairs.filter(([p]) => require('node:fs').existsSync(`${paint}/${p}`));
sheet('sheet',4,340,235,available.flatMap(([p,i])=>[`${paint}/${p}`,i]));
sheet('rig-lineup',4,330,300,['breacher','cryo','pyro','arc'].map(x=>`${paint}/portrait-${x}.png`));
