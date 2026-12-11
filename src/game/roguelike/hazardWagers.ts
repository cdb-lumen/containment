import {CORE_DIVISION_IDS,type CoreDivisionId} from './divisions';
import {HAZARD_KINDS,type HazardKind} from './types';

export type HazardWager = Readonly<{cost:HazardKind;reward:HazardKind}>;
type Eligibility = Readonly<{lock:boolean;brood:boolean;module:boolean}>;
const flags = [false,true] as const;

function permutation(seed:number,depth:number,salt:number){
  let state=(seed^Math.imul(depth,0x9e3779b9)^salt)>>>0;
  const kinds=[...HAZARD_KINDS];
  for(let i=kinds.length-1;i>0;i--){
    state=(state+0x9e3779b9)>>>0;
    let hash=Math.imul(state^(state>>>16),0x85ebca6b);
    hash=Math.imul(hash^(hash>>>13),0xc2b2ae35);
    const j=((hash^(hash>>>16))>>>0)%(i+1);
    [kinds[i],kinds[j]]=[kinds[j]!,kinds[i]!];
  }
  return kinds;
}

function resolveSlot(kinds:HazardKind[],slot:number,restricted:readonly HazardKind[],eligible:(kind:HazardKind)=>boolean){
  const kind=kinds[slot]!;
  if(eligible(kind))return kind;
  // Reserve a distinct spare for each restricted primary slot, even when its owner can use it.
  // This keeps the result independent of every other Division's eligibility and presence.
  const primary=kinds.slice(0,CORE_DIVISION_IDS.length);
  const rank=primary.slice(0,slot).filter(k=>restricted.includes(k)).length;
  return kinds.slice(primary.length).filter(k=>!restricted.includes(k))[rank]!;
}

export function hazardWager(seed:number,depth:number,source:CoreDivisionId,{lock,brood,module}:Eligibility):HazardWager {
  const slot=CORE_DIVISION_IDS.indexOf(source);
  return {
    cost:resolveSlot(permutation(seed,depth,0x243f6a88),slot,['lockout'],k=>k!=='lockout'||lock),
    reward:resolveSlot(permutation(seed,depth,0xb7e15162),slot,['brood','lockout'],k=>(k!=='brood'||brood)&&(k!=='lockout'||module)),
  };
}

function legacyPick(kinds:HazardKind[],excluded:HazardKind|undefined,hash:number){
  const choices=kinds.filter(kind=>kind!==excluded);
  return choices[((hash^(hash>>>16))>>>0)%choices.length]!;
}

// Unmarked split wagers were dealt with the old first/second rule. The offer and
// eligibility are no longer in the save, so consider either position and either
// possible brood eligibility for the preceding Division.
function legacyWager(seed:number,depth:number,source:CoreDivisionId,{lock,brood,module}:Eligibility,previous?:HazardWager):HazardWager {
  let hash=seed^Math.imul(depth,0x9e3779b9);
  for(const char of source)hash=Math.imul(hash^char.charCodeAt(0),0x85ebca6b);
  const costs:HazardKind[]=['hits','jam','swift','misfire','brood'];
  const rewards:HazardKind[]=['hits','jam','swift','misfire'];
  if(lock)costs.push('lockout');
  if(module)rewards.push('lockout');
  if(brood)rewards.push('brood');
  return {
    cost:legacyPick(costs,previous?.cost,hash),
    reward:legacyPick(rewards,previous?.reward,Math.imul(hash^0xc2b2ae35,0x27d4eb2d)),
  };
}

export function possibleHazardWager(seed:number,depth:number,source:CoreDivisionId,cost:HazardKind,reward:HazardKind,stable:boolean):boolean {
  const matches=(w:HazardWager)=>w.cost===cost&&w.reward===reward;
  for(const lock of flags)for(const brood of flags)for(const module of flags){
    const eligibility={lock,brood,module};
    if(stable){
      if(matches(hazardWager(seed,depth,source,eligibility)))return true;
    }else{
      if(matches(legacyWager(seed,depth,source,eligibility)))return true;
      for(const prior of CORE_DIVISION_IDS)if(prior!==source)for(const priorBrood of flags){
        const previous=legacyWager(seed,depth,prior,{lock,brood:priorBrood,module});
        if(matches(legacyWager(seed,depth,source,eligibility,previous)))return true;
      }
    }
  }
  return false;
}
