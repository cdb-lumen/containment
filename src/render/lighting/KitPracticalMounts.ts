export type KitPlacement = Readonly<{
  asset: string;
  bounds: readonly [readonly number[], readonly number[]];
}>;

type KitPractical = Readonly<{
  asset: string;
  // Lens centre in the authored kit's ship coordinates.
  x: number;
  y: number;
  z: number;
  length: number;
  yaw?: number;
  color: number;
  reach: number;
  gain: number;
}>;

const cyan = 0x85afa7;
const amber = 0xb49c75;
const kitPracticals: Readonly<Partial<Record<string, readonly KitPractical[]>>> = {
  'awakening-bay': [
    {asset:'thaw-header',x:640,y:20,z:241.5,length:44,color:cyan,reach:3.9,gain:.28},
  ],
  'crew-checkpoint': [
    {asset:'watch-officer-desk',x:830,y:55,z:291,length:45,color:cyan,reach:3.8,gain:.28},
  ],
  'transmission-chamber': [
    {asset:'gimballed-waveguide',x:453,y:97,z:332,length:12,color:cyan,reach:3.8,gain:.30},
    {asset:'gimballed-waveguide',x:550,y:97,z:332,length:12,color:cyan,reach:3.8,gain:.30},
  ],
  'safety-interlock-station': [
    {asset:'decontamination-intake',x:31,y:76,z:480,length:35,yaw:Math.PI/2,color:amber,reach:3.6,gain:.33},
  ],
  'service-shaft-landing': [
    {asset:'hoist-drum',x:410,y:4,z:426,length:24,yaw:Math.PI/2,color:amber,reach:2.3,gain:.31},
    {asset:'hoist-drum',x:525,y:4,z:426,length:24,yaw:Math.PI/2,color:amber,reach:2.3,gain:.31},
  ],
  'containment-annulus': [
    {asset:'segmented-containment-collar',x:750,y:57,z:675,length:44,color:cyan,reach:3.4,gain:.28},
    {asset:'segmented-containment-collar',x:850,y:57,z:675,length:44,color:cyan,reach:3.4,gain:.28},
  ],
  'overload-floor': [
    {asset:'reaction-feed-crown',x:700,y:95,z:540,length:25,color:amber,reach:4.4,gain:.37},
  ],
};

export function installedKitPracticals(roomId:string, placements:readonly KitPlacement[]):readonly KitPractical[] {
  // The anchors complement the kit's palette markers. Admit them only
  // when the named support is present and still meets the lens mount.
  return (kitPracticals[roomId]??[]).filter(({asset,x,y,z})=>placements.some(placement=>{
    if(placement.asset!==asset)return false;
    const [min,max]=placement.bounds;
    return [x,y,z].every((value,axis)=>value>=min[axis]*32-2&&value<=max[axis]*32+2);
  }));
}
