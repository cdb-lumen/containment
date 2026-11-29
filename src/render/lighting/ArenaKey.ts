import {Color,Vector4} from 'three';
import {SHIP_ARCHITECTURE_PLANS} from '../../game/roguelike/shipArchitectureLayouts';
import {arenaAperture} from './ArenaAperture';
import {roomValueProfile} from './RoomValueStandard';

// Lens offsets from the ROOM37b mount, in ship-plan units. Clustered heads
// share the optical centre of their lenses.
const lenses:Record<string,readonly [number,number,number]>={
  'awakening-bay':[0,58,9], 'passenger-vault':[0,42,15],
  'residential-gallery':[0,45,3], 'communal-atrium':[0,69,-4],
  'crew-checkpoint':[0,69,-4], armory:[0,59,9],
  'freight-hold':[0,48,-2], 'breached-loading-bay':[23,45,2],
  'relay-racks':[0,69,-4], 'transmission-chamber':[0,58,3],
  'diagnostic-gallery':[0,60,8], 'safety-interlock-station':[-16,59,6],
  'coolant-plant':[0,50,13], 'service-shaft-landing':[0,31,3],
  'infested-workshop':[-4,45,5], 'swarm-junction':[0,69,-4],
  'shielding-gate':[0,63,6], 'containment-annulus':[0,59,9],
  'manual-control-chamber':[1,57,5], 'overload-floor':[0,59,9],
};

export function fixtureMount(id:string,arena:{x:number;y:number},radius:number){
  return {x:arena.x-(id==='crew-checkpoint'?radius*.82:0),z:arena.y-radius*arenaAperture(id)[1]};
}

export function arenaKeySource(id:string){
  const lens=lenses[id],profile=roomValueProfile(id);
  const plan=SHIP_ARCHITECTURE_PLANS[id as keyof typeof SHIP_ARCHITECTURE_PLANS];
  if(!lens||!profile?.landmark||!plan)return;
  const mount=fixtureMount(id,plan.arena,profile.perimeter.inner*32);
  return {x:(mount.x+lens[0])/32,y:lens[1]/32,z:(mount.z+lens[2])/32,color:profile.landmark.color};
}

// The live scene publishes its source for the actors' authored cel finishes.
// Ahead-room shader preparation has a separate SceneLighting instance.
export const actorArenaKey={value:new Vector4(0,0,0,0)};

// Shared fixture origin. W is 0 when off, 1 for the Low receiver and
// negative source power for the High receiver.
export const arenaReceiver={value:new Vector4()};
export const arenaReceiverColor={value:new Color()};

export const arenaDeckResponse={value:new Vector4(1,1,0,0)};
