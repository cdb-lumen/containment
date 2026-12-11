// Cinematic card presets. A shot opts in with `cine: cine(family, overrides)`.
// Coordinates are stage-local metres (x right, y up, z toward the default viewer),
// the same space the plan's subjects use. See artifacts/nextgen/aaa-art/lookdev/engine/NOTES.md.

/** Rig accent colours (direction: Breacher amber, Cryo ice, Pyro orange, Arc violet). */
export const RIG={breacher:0xf2b632,cryo:0x7fd8ff,pyro:0xff7424,arc:0xa97dff};
/** Brood family lights for creature-led cards. */
export const BROOD={crawler:0xd84a3a,stalker:0xc8452f,spitter:0x9fe23a,brute:0xff3b4e,carrier:0xc46cff,warden:0xff3b4e,matron:0xc46cff};

const isObject=value=>value&&typeof value==='object'&&!Array.isArray(value);
/** Deep merge: objects merge, arrays and scalars replace, `undefined` deletes. */
export function merge(base,...layers){
  const out={...base};
  for(const layer of layers)for(const [key,value] of Object.entries(layer??{})){
    if(value===undefined)delete out[key];
    else out[key]=isObject(value)&&isObject(out[key])?merge(out[key],value):value;
  }
  return out;
}

// ---- Cameras: perspective lenses (fov in degrees, eye/target in stage metres).
export const CAMERAS={
  /** Ability cards: marine large on the left third, effect and targets to the right. */
  'hero-low':{fov:32,eye:[-2.4,2.36,4.16],target:[.1,.7,0]},
  /** Wider three-quarter for area effects that need the ring to read. */
  'hero-area':{fov:34,eye:[-2.6,1.75,3.6],target:[.05,.45,-.2]},
  /** Route rooms: walk-in establishing shot at eye height. */
  'establish':{fov:42,eye:[0,1.7,5.5],target:[0,1.1,0]},
  /** Lessons: high three-quarter so the floor telegraph still reads as a diagram. */
  'lesson':{fov:30,eye:[1.2,3.9,5.6],target:[-.2,.35,.1]},
};

// ---- Light rigs. `{rig}` colours are substituted by `cine()`.
export const LIGHTS={
  /** Neutral cool key from front-left, cold steel rim behind-right, rig rim behind-left. */
  card:rig=>({
    key:{kind:'spot',color:0xdfe9f2,intensity:3.0,from:[-2.6,5.6,3.8],to:[.1,.2,-.2],angle:21,penumbra:.95,decay:0,shadow:true},
    rim:[
      {color:0x9fe6f4,intensity:5,from:[5.5,3.4,-6.5],to:[0,.6,0],angle:17},
      {color:rig,intensity:4,from:[-6,2.6,-5],to:[-.4,.6,0],angle:17},
    ],
    fill:{sky:0x3a5563,ground:0x0a1014,intensity:.55},
    accents:[],
    room:'hide',
  }),
  /** Room establishing shot: keep the authored practicals, add a modest key and rim. */
  room:rig=>({
    key:{kind:'spot',color:0xd8e6f0,intensity:2.2,from:[-2,5,4],to:[0,.3,-1],angle:42,penumbra:.9,decay:0,shadow:true},
    rim:[{color:0x9fe6f4,intensity:3,from:[4,4.5,-7],to:[0,1,0],angle:24},{color:rig,intensity:2.4,from:[-6,2.5,-5],to:[0,1,0],angle:22}],
    fill:{sky:0x3a5563,ground:0x0a1014,intensity:.35},
    room:'keep',
  }),
};

// ---- Sets: deck, architecture, haze.
export const SETS={
  /** Ship deck with a bulkhead wall and lit doorway; haze swallows the distance. */
  deck:rig=>({
    deck:{color:0x1b252c,tile:4,roughness:.55,metalness:.4,wear:.22},
    backdrop:{kind:'bulkhead',distance:4.6,width:22,height:5.2,color:0x2c3d47,glow:0x6fd3ec,glowIntensity:1.5,door:rig,doorIntensity:.75,doorWidth:1.7,ribs:8,side:false},
    background:0x122229,
    haze:{color:0x142731,near:6,far:19},
    shafts:[{at:[.6,5.2,-3.2],width:1.6,height:5.4,color:0x8fd6e8,opacity:.16,tilt:-12},{at:[-1.8,5.2,-3.6],width:1.1,height:5.4,color:0x8fd6e8,opacity:.10,tilt:-12}],
  }),
  /** Authored room: only haze; the room supplies deck and architecture. */
  room:()=>({haze:{color:0x0f1d24,near:5,far:22}}),
};

// ---- Grades (applied after the engine's own post).
export const GRADES={
  card:{bloom:{threshold:.6,strength:1.1,radius:9},contrast:1.14,saturation:1.12,vignette:.66},
  room:{bloom:{threshold:.66,strength:.8,radius:8},contrast:1.06,saturation:1.05,vignette:.55},
  lesson:{bloom:{threshold:.6,strength:.85,radius:8},contrast:1.06,saturation:1.08,vignette:.5},
};

/** Family templates combine the presets. */
export const FAMILIES={
  reward:rig=>({ss:2,postBloom:true,environment:.3,camera:CAMERAS['hero-low'],lights:LIGHTS.card(rig),set:SETS.deck(rig),grade:GRADES.card}),
  workshop:rig=>({ss:2,postBloom:true,environment:.3,camera:CAMERAS['hero-low'],lights:LIGHTS.card(rig),set:SETS.deck(rig),grade:GRADES.card}),
  room:rig=>({ss:2,postBloom:true,environment:.35,camera:CAMERAS.establish,lights:LIGHTS.room(rig),set:SETS.room(rig),grade:GRADES.room}),
  lesson:rig=>({ss:2,postBloom:true,environment:.3,camera:CAMERAS.lesson,lights:LIGHTS.card(rig),set:SETS.deck(rig),grade:GRADES.lesson}),
};

/** `cine('reward',{rig:'pyro',camera:{eye:[...]}})` → a complete `shot.cine` block. */
export function cine(family,{rig='breacher',accent,...overrides}={}){
  const color=accent??RIG[rig]??BROOD[rig]??0x9fe6f4;
  return merge(FAMILIES[family](color),overrides);
}
