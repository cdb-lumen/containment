// The product book inherits the pilot lenses. Keep the original five shots independently rebuildable.
const path = require('node:path');
const fs = require('node:fs');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '../../../..');
const output = path.join(root, 'artifacts/nextgen/aaa-art/final/products');
const work = path.join(output, 'work');
const pilots = require('./shots.json');
const [quality,...args]=process.argv.slice(2);
if (!['rough','review','final','sheets','pilot-pairing'].includes(quality)) {
  console.error('Usage: catalogue.cjs <rough|review|final|sheets|pilot-pairing> [weapons|services|shot names]');
  process.exit(1);
}
const weapons = ['pistol','rifle','shotgun','plasma','rocket'];
const services = ['ammo','armor','grenade','heal','medkit','reroll','revive','upgrade'];
const weaponLights = [
  ['Hood | tungsten', [-.57,-.25,1.94], [0,0,.15], 109,1.13,'ffd3a0',.38],
  ['Strip | cyan rim', [.15,.98,.91], [0,0,.25], 77,1.38,'5ccecf',.16],
  ['Front | cool bounce', [-1.6,-.18,.83], [-.59,0,.23], 27,.74,'aaccd1',.33],
  ['Grip | reflection', [.62,-1.3,1.1], [.25,0,.25], 27,1.05,'b9c9d0',.45],
];
const serviceLights = [
  ['Inspection hood | key', [-.53,-1.05,1.55], [0,0,.16], 73,1.19,'ffe1bd',.38],
  ['Overhead | cool strip', [-1.28,.65,.79], [0,0,.29], 95,.97,'50d8e3',.17],
  ['Bench | near fill', [.32,-1.42,.71], [0,0,.19], 22,1.1,'9dbdcb',.47],
  ['Clamp | sodium rim', [1.13,.77,.94], [.28,0,.22], 109,.86,'ffb16b',.26],
];
const book = {};
for (const [family, subjects] of [['weapon',weapons],['service',services]]) {
  for (const product of subjects) {
    const name=family+'-'+product;
    const gun=family==='weapon';
    const pilot=pilots[gun?'weapon-shotgun':'service-medkit'];
    const camera=gun
      ? {...pilot.camera, from:[-1.10,-1.34,2.38], roll:15, fit:[.86,.75],center:[.50,.52], fstop:11}
      : {...pilot.camera, from:[.70,-2.36,1.62], fit:[.70,.81],center:[.50,.51], roll:1, fstop:10};
    if(product==='pistol') Object.assign(camera,{from:[-1.42,-1.24,2.13],fit:[.81,.69],roll:13});
    if(product==='rocket') Object.assign(camera,{from:[-1.57,-1.03,2.24],fit:[.84,.77],roll:23});
    if(product==='plasma') Object.assign(camera,{from:[-1.38,-1.38,2.24],roll:20});
    if(product==='armor') Object.assign(camera,{from:[1.12,-2.36,1.93],roll:-4});
    if(product==='grenade') Object.assign(camera,{from:[.86,-2.31,1.26],roll:3});
    if(product==='revive') Object.assign(camera,{from:[.71,-2.35,1.36],roll:-3,fit:[.61,.80]});
    if(product==='heal') Object.assign(camera,{from:[.53,-2.23,1.28],roll:-4});
    if(product==='upgrade') Object.assign(camera,{from:[1.16,-2.47,1.36],roll:-2,fit:[.66,.86]});
    const portSide=gun && ['pistol','rifle','rocket'].includes(product);
    if(portSide) {
      camera.from=[-camera.from[0],...camera.from.slice(1)];
      camera.focus=[-camera.focus[0],...camera.focus.slice(1)];
      camera.roll*=-1;
    }
    const lights=portSide?weaponLights.map(([label,from,at,...rest])=>
      [label,[-from[0],...from.slice(1)],[-at[0],...at.slice(1)],...rest]):gun?weaponLights:serviceLights;
    book[name]={...pilot, product, portSide, stage:gun?'armoury':product==='medkit'?'medical':'object',
      print:{ink:1.04, press:true}, exposure:gun?-.30:-.70, camera,
      lights, incumbent:'public/assets/ui/studio/'+name+'.webp'};
  }
}
fs.mkdirSync(work,{recursive:true});
const bookPath=path.join(work,'products.json');
fs.writeFileSync(bookPath,JSON.stringify(book,null,2)+'\n');
const names=args.flatMap(a=>a==='weapons'?weapons.map(w=>'weapon-'+w):a==='services'?services.map(s=>'service-'+s):[a]);
const env={...process.env, CONTAINMENT_ILLUSTRATION_OUTPUT:output, CONTAINMENT_ILLUSTRATION_BOOK:bookPath};
const entry=['sheets','pilot-pairing'].includes(quality)?'product-sheets.cjs':'illustrate.cjs';
const result=spawnSync(process.execPath,[path.join(__dirname,entry),quality,...names,'--book='+bookPath],{env,stdio:'inherit',cwd:root});
if(result.error)throw result.error;
process.exitCode=result.status??1;
