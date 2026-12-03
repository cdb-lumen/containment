import * as T from 'three';

/**
 * LIGHT13 value hierarchy: "the ship is dark; actors carry the light".
 * A room adopts the standard by adding one profile below. Every value is a
 * uniform on materials that already exist, so a profile adds no draw, pass,
 * light or shader variant; unprofiled rooms keep the neutral defaults.
 * See docs/nextgen/LIGHT13-HANDOFF.md for target luminance bands.
 */
export type RoomValueProfile = Readonly<{
  /** Deck albedo multiplier inside baked fixture pools, outside them, and at hull/void edges. */
  /** Three fixture centres in native room units; the fight circle remains pool zero. */
  /** Landmark source in native units; bounded self-light and deck spill, below actor plates. */
  landmark?: Readonly<{at:readonly [number,number];color:number;radius:number;body:number;spill:number;height?:number;keyColor?:number;keyGain?:number}>;
  fixturesAt?: readonly (readonly [number, number])[];
  floor: Readonly<{lit:number; unlit:number; edge:number}>;
  /** Fight-circle falloff from the authored arena centre (metres) toward the perimeter multiplier. */
  perimeter: Readonly<{inner:number; outer:number; value:number; lane?:number}>;
  /* lane: radius scale of the secondary named-space pools relative to the fight circle (default .55). */
  /** Final multiplier and saturation of lit architecture/props (floors take saturation only). */
  wall: Readonly<{value:number; saturation:number}>;
  floorSaturation: number;
  /** Colour identity, multiplied into lit environment surfaces after desaturation. */
  tint: number;
  /** Scale of neutral (white/pale) emissive fixtures; coloured warning/route emitters are kept. */
  fixtures: number;
  /** Scale of the four pooled practical point lights and the directional fill/ambient. */
  practicals: number;
  ambient: number;
  /** Marine rig-lamp floor glow gain on this room's surfaces (0 disables). */
  marineGlow: number;
  /** Extra baked exit light (0..1) so the exit is signalled by a pool. */
  exit: number;
}>;

const profile = (p: RoomValueProfile) => Object.freeze(p);

export const ROOM_VALUE_PROFILES: Readonly<Record<string, RoomValueProfile>> = Object.freeze({
  // Occupied pod windows, medical observation face and south life-support chain.
  'passenger-vault': profile({
    landmark:{at:[380,551],color:0xb3c5e4,radius:10,body:.48,spill:.035,height:3.1},
    fixturesAt:[[600,320],[1000,440],[600,700]],
    floor:{lit:.52,unlit:.27,edge:.14},perimeter:{inner:3.8,outer:9.5,value:.40,lane:.75},
    wall:{value:.64,saturation:.70},floorSaturation:.62,tint:0xd2ddf2,
    fixtures:.22,practicals:.52,ambient:.50,marineGlow:1,exit:.9,
  }),
  // Warm cabin lamps at interrupted packing, opposite cabin and common nook.
  'residential-gallery': profile({
    landmark:{at:[396,303],color:0xffce94,radius:7,body:.42,spill:.025,keyGain:.68,height:2.1},
    fixturesAt:[[300, 280], [900, 720], [160, 480]],
    floor:{lit:.52,unlit:.27,edge:.14},perimeter:{inner:3.8,outer:9.5,value:.42,lane:.8},
    wall:{value:.66,saturation:.72},floorSaturation:.64,tint:0xedd7b2,
    fixtures:.22,practicals:.54,ambient:.52,marineGlow:1,exit:.9,
  }),
  // Skylight on the garden, water bed and dining court.
  'communal-atrium': profile({
    landmark:{at:[561,406],color:0xe9be84,radius:4.6,body:.45,spill:.040,height:5,keyColor:0xc6e8ff},
    fixturesAt:[[589, 355], [728, 150], [1090, 480]],
    floor:{lit:.52,unlit:.28,edge:.15},perimeter:{inner:3.8,outer:9.5,value:.42,lane:.8},
    wall:{value:.68,saturation:.78},floorSaturation:.66,tint:0xdbe8ce,
    fixtures:.22,practicals:.56,ambient:.54,marineGlow:1,exit:.9,
  }),
  // Carousel spindle, port magazine and starboard fitting lamps.
  'armory': profile({
    landmark:{at:[485,540],color:0xe6efff,radius:5.5,body:.46,spill:.038,keyGain:.82,height:1.35},
    fixturesAt:[[600, 450], [180, 380], [1020, 380]],
    floor:{lit:.46,unlit:.24,edge:.13},perimeter:{inner:3.8,outer:9.5,value:.42,lane:.8},
    wall:{value:.66,saturation:.72},floorSaturation:.64,tint:0xd4ddf0,
    fixtures:.22,practicals:.54,ambient:.52,marineGlow:1,exit:.9,
  }),
  // Suspension gantry, loading booth and dispatch lamps.
  'freight-hold': profile({
    landmark:{at:[432,469],color:0xd2dfdc,radius:6.5,body:.46,spill:.035,keyColor:0xc2d3d8,keyGain:.60,height:1.05},
    fixturesAt:[[790, 486], [318, 584], [1000, 600]],
    floor:{lit:.56,unlit:.29,edge:.15},perimeter:{inner:3.8,outer:9.5,value:.42,lane:.8},
    wall:{value:.66,saturation:.72},floorSaturation:.64,tint:0xf2d1a4,
    fixtures:.22,practicals:.54,ambient:.52,marineGlow:1,exit:.9,
  }),
  // Boarding scar, wedged pod and pressure lock.
  'breached-loading-bay': profile({
    landmark:{at:[563,501],color:0x90cfff,radius:7,body:.46,spill:.035,height:1.7,keyGain:.85},
    fixturesAt:[[215, 265], [690, 390], [1080, 520]],
    floor:{lit:.56,unlit:.29,edge:.15},perimeter:{inner:3.8,outer:9.5,value:.42,lane:.8},
    wall:{value:.66,saturation:.72},floorSaturation:.64,tint:0xc8def2,
    fixtures:.22,practicals:.54,ambient:.52,marineGlow:1,exit:.9,
  }),
  // Tracking dish, uplink chancel and service rack.
  'transmission-chamber': profile({
    landmark:{at:[852,472],color:0xa2ceff,radius:5.5,body:.50,spill:.035,height:1.22,keyGain:.88},
    fixturesAt:[[816, 380], [600, 160], [300, 600]],
    floor:{lit:.68,unlit:.34,edge:.16},perimeter:{inner:3.8,outer:9.5,value:.42,lane:.8},
    wall:{value:.66,saturation:.72},floorSaturation:.64,tint:0xc5d8f2,
    fixtures:.22,practicals:.54,ambient:.52,marineGlow:1,exit:.9,
  }),
  'diagnostic-gallery': profile({
    landmark:{at:[382,423],color:0x68dfec,radius:6,body:.50,spill:.03,keyGain:.86,height:3.5},
    // Recorder diffuser, southern service recorder, starboard instrument lamp.
    fixturesAt:[[390,126],[710,826],[1084,180]],
    floor:{lit:.50,unlit:.26,edge:.13},perimeter:{inner:3.8,outer:9.5,value:.38,lane:.75},
    wall:{value:.62,saturation:.70},floorSaturation:.62,tint:0xd0e2ea,
    fixtures:.22,practicals:.50,ambient:.50,marineGlow:1,exit:.9,
  }),
  'safety-interlock-station': profile({
    landmark:{at:[507,351],color:0xffc575,radius:6,body:.46,spill:.025,keyGain:.55},
    // Locked recorder, cage inspection diffuser, battery return task light.
    fixturesAt:[[370,176],[528,370],[640,824]],
    floor:{lit:.48,unlit:.25,edge:.13},perimeter:{inner:3.8,outer:9.5,value:.38,lane:.75},
    wall:{value:.62,saturation:.70},floorSaturation:.64,tint:0xeee0c0,
    fixtures:.22,practicals:.48,ambient:.50,marineGlow:1,exit:.9,
  }),
  'service-shaft-landing': profile({
    landmark:{at:[346,425],color:0x53e0bc,radius:8,body:.48,spill:.02,keyGain:1,height:4.1},
    // Surviving junction above the shaft, upper and lower docking diffusers.
    fixturesAt:[[359,405],[1060,6],[1060,874]],
    floor:{lit:.58,unlit:.30,edge:.15},perimeter:{inner:3.8,outer:10,value:.44,lane:.85},
    wall:{value:.68,saturation:.72},floorSaturation:.64,tint:0xcce6dc,
    fixtures:.24,practicals:.60,ambient:.54,marineGlow:1,exit:.95,
  }),
  'infested-workshop': profile({
    landmark:{at:[581,302],color:0xba86d5,radius:7,body:.44,spill:.025,height:1.2,keyGain:.7},
    // Consumed milling machine, rear brood nest, engulfed repair bench.
    fixturesAt:[[507,328],[861,100],[250,900]],
    floor:{lit:.92,unlit:.38,edge:.18},perimeter:{inner:3.8,outer:10,value:.52,lane:.8},
    wall:{value:.74,saturation:.78},floorSaturation:.66,tint:0xdfd0ef,
    fixtures:.24,practicals:.62,ambient:.56,marineGlow:1,exit:.9,
  }),
  'swarm-junction': profile({
    landmark:{at:[343,538],color:0xe977d4,radius:4.8,body:.20,spill:.012,keyGain:.88,height:2.7},
    // Hive heart and the occupied northern/southern ventilation mouths.
    fixturesAt:[[470,620],[600,250],[600,790]],
    floor:{lit:.95,unlit:.36,edge:.16},perimeter:{inner:3.8,outer:10,value:.46,lane:.8},
    wall:{value:.70,saturation:.76},floorSaturation:.66,tint:0xf0c9e3,
    fixtures:.24,practicals:.64,ambient:.56,marineGlow:1,exit:.9,
  }),
  'shielding-gate': profile({
    landmark:{at:[396,426],color:0x9a9cff,radius:7,body:.45,spill:.025,height:1.9,keyGain:.86},
    // West emitter, northern power cabinet and east emitter service face.
    fixturesAt:[[460,300],[704,160],[978,620]],
    floor:{lit:.52,unlit:.27,edge:.14},perimeter:{inner:3.8,outer:10,value:.40,lane:.8},
    wall:{value:.64,saturation:.70},floorSaturation:.64,tint:0xd3d2f2,
    fixtures:.22,practicals:.52,ambient:.50,marineGlow:1,exit:.9,
  }),
  'containment-annulus': profile({
    landmark:{at:[551,508],color:0x83d9d5,radius:7,body:.48,spill:.025,keyGain:.55},
    // North and south shielding-housing diffusers; east core status face.
    fixturesAt:[[720,140],[720,900],[1040,520]],
    floor:{lit:.54,unlit:.28,edge:.14},perimeter:{inner:3.8,outer:10,value:.42,lane:.85},
    wall:{value:.66,saturation:.72},floorSaturation:.64,tint:0xcfe4e2,
    fixtures:.22,practicals:.54,ambient:.52,marineGlow:1,exit:.95,
  }),
  'manual-control-chamber': profile({
    landmark:{at:[475,585],color:0xffebd3,radius:3.1,body:.24,spill:.008,height:2.24,keyGain:1.12},
    // Authorization desk, southern cost/status desk and hardwired cabinet.
    fixturesAt:[[640,380],[640,920],[860,280]],
    floor:{lit:.54,unlit:.28,edge:.15},perimeter:{inner:3.8,outer:9.5,value:.42,lane:.8},
    wall:{value:.66,saturation:.72},floorSaturation:.64,tint:0xecdac6,
    fixtures:.22,practicals:.52,ambient:.50,marineGlow:1,exit:.9,
  }),
  'overload-floor': profile({
    landmark:{at:[464,386],color:0xf1cb8c,radius:6,body:.52,spill:.09},
    // Reaction-feed diffuser, core's east rim, exhaust-housing diffuser.
    fixturesAt:[[640,200],[890,480],[640,900]],
    floor:{lit:.56,unlit:.29,edge:.15},perimeter:{inner:3.8,outer:10,value:.44,lane:.85},
    wall:{value:.66,saturation:.74},floorSaturation:.66,tint:0xf3ccaa,
    fixtures:.22,practicals:.54,ambient:.50,marineGlow:1,exit:.95,
  }),
  'awakening-bay': profile({
    landmark:{at:[497,353],color:0x99ddf2,radius:10,body:.48,spill:.040,height:1.9},
    fixturesAt:[[440,240],[640,440],[640,800]],
    floor:{lit:.50,unlit:.26,edge:.14}, perimeter:{inner:3.8,outer:9,value:.40,lane:.7},
    wall:{value:.64,saturation:.72}, floorSaturation:.64,tint:0xcceaf2,
    fixtures:.22,practicals:.50,ambient:.50,marineGlow:1,exit:.9,
  }),
  // Palest room: cold inspection pools on the portal; cage recesses remain moody yet legible.
  'crew-checkpoint': profile({
    landmark:{at:[681,356],color:0xbddfff,radius:6,body:.40,spill:.025,keyGain:.88,height:2.9},
    // Scanner arch inspection lamps and guard-gallery ceiling fixture.
    fixturesAt:[[364,200],[364,680],[1000,440]],
    floor:{lit:.36,unlit:.18,edge:.10}, perimeter:{inner:1.6,outer:4.8,value:.34,lane:.85},
    wall:{value:.58,saturation:.68}, floorSaturation:.60, tint:0xdde6f2,
    fixtures:.22, practicals:.46, ambient:.50, marineGlow:1, exit:.9,
  }),
  // Wet teal plant: warm copper loops stay as tint, the floor stops being a green wash.
  'coolant-plant': profile({
    landmark:{at:[329,305],color:0xb7eafa,radius:7,body:.52,spill:.016,keyColor:0xefffff,keyGain:.5,height:2.5},
    floor:{lit:.48,unlit:.25,edge:.13}, perimeter:{inner:4.5,outer:10,value:.36},
    wall:{value:.62,saturation:.72}, floorSaturation:.60, tint:0xcce3dc,
    fixtures:.22, practicals:.64, ambient:.50, marineGlow:1, exit:.9,
  }),
  // Already dark: cooling-aisle pools on the lanes, rack backs moody, panels crisp.
  'relay-racks': profile({
    landmark:{at:[634,420],color:0x43dbdf,radius:9,body:.42,spill:.035,height:1.2,keyGain:.88},
    floor:{lit:.72,unlit:.34,edge:.16}, perimeter:{inner:4.5,outer:10,value:.46,lane:.7},
    wall:{value:.72,saturation:.74}, floorSaturation:.66, tint:0xc8e3df,
    fixtures:.26, practicals:.78, ambient:.62, marineGlow:1, exit:.9,
  }),
});

export function roomValueProfile(templateId?: string): RoomValueProfile | undefined {
  return templateId ? ROOM_VALUE_PROFILES[templateId] : undefined;
}

/** Shared per-room analytic value field: up to four light pools (XZ, inner, outer radius;
 * pool 0 is the fight circle, the rest the room's named-space fixtures) plus exit XZ/radius/gain. */
// Scalar uniforms use Three's vec4 value cache. Uniform arrays upload again
// whenever a draw changes material, even when their shared values are identical.
export const ARENA_APERTURE = {value:new T.Vector4(1,1,0,1)};
export const ROOM_VALUE_FIELD = Array.from({length:4},()=>({value:new T.Vector4(0,0,1e4,2e4)}));
export const ROOM_LANDMARK = {value:new T.Vector4()};
export const ROOM_LANDMARK_COLOR = {value:new T.Color(0)};
export const ROOM_LANDMARK_GAINS = {value:new T.Vector2()};
/** SURFACE22: world height (m) of the landmark's lit accent trim. */
export const ROOM_LANDMARK_TRIM = {value:.32};
export const ROOM_VALUE_EXIT = {value: new T.Vector4(0, 0, 1, 0)};
export function setRoomValueField(pools: readonly {x:number; z:number}[], exitX: number, exitZ: number, profile?: RoomValueProfile): void {
  const landmark=profile?.landmark;
  ROOM_LANDMARK.value.set((landmark?.at[0]??0)/32,(landmark?.at[1]??0)/32,landmark?.radius??1,landmark?1:0);
  ROOM_LANDMARK_COLOR.value.setHex(landmark?.color??0);
  ROOM_LANDMARK_GAINS.value.set(landmark?.body??0,landmark?.spill??0);
  ROOM_LANDMARK_TRIM.value=Math.max(.24,Math.min(1.1,(landmark?.height??.9)*.42));
  ROOM_VALUE_FIELD.forEach(({value:pool}, i) => {
    const source = pools[i], lane = i > 0 ? profile?.perimeter.lane ?? .55 : 1;
    if (!profile) pool.set(0, 0, 1e4, 2e4);
    else if (!source) pool.set(0, 0, 0, 0);
    else pool.set(source.x, source.z, profile.perimeter.inner * lane, profile.perimeter.outer * lane);
  });
  ROOM_VALUE_EXIT.value.set(exitX, exitZ, 3.2, profile?.exit ?? 0);
}

/** World XZ, radius (m) and intensity of the marine rig lamp; one shared uniform for every surface. */
export const MARINE_FLOOR_GLOW = {value: new T.Vector4(0, 0, 3.0, 0)};
export const MARINE_FLOOR_GLOW_COLOR = {value: new T.Color(0xbfe6ff)};
const white = new T.Color(0xffffff);
let glowColor:number|undefined;
export function setMarineFloorGlow(x: number, z: number, color?: number): void {
  MARINE_FLOOR_GLOW.value.x = x; MARINE_FLOOR_GLOW.value.y = z; MARINE_FLOOR_GLOW.value.w = 1.3;
  if (color !== undefined && color!==glowColor) {
    MARINE_FLOOR_GLOW_COLOR.value.setHex(color).lerp(white,.55);
    glowColor=color;
  }
}
