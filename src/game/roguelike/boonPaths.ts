import type {BuildState,MutationId} from './types';
import {MUTATION_CATALOG,type MutationDefinition} from './mutationCatalog';
import { RIG_CATALOG } from '../abilities/catalog';
import { ownsCore, requirementsMet } from './divisions';

/** Gameplay paths are separate from legacy family set bonuses. */
export const BOON_PATHS = [
 {name:'Cryo executioner',rig:'cryo',starter:'cryogenic',continuations:['shattershot', 'ice-lance', 'glacial-wake', 'spreading-nova', 'twin-glacier'],sources:['cryogenic'],boons:['cryogenic','shattershot','ice-lance','glacial-wake','spreading-nova','twin-glacier']},
 {name:'Wildfire',rig:'pyro',starter:'incendiary',continuations:['combustion', 'scavenger', 'thermal-shock', 'scorched-fan', 'napalm-triplet'],sources:['incendiary'],boons:['incendiary','combustion','scavenger','thermal-shock','scorched-fan','napalm-triplet']},
 {name:'Kinetic demolition',rig:'breacher',starter:'breacher',continuations:['chain-reaction', 'seismic-impact', 'bull-rush', 'ricochet-rounds', 'implosion-grenade', 'afterquake', 'reinforced-bulwark'],sources:['breacher'],boons:['breacher','chain-reaction','seismic-impact','bull-rush','ricochet-rounds','implosion-grenade','afterquake','reinforced-bulwark']},
 {name:'Voltaic relays',rig:'arc',starter:'arc-filament',continuations:['ball-lightning', 'aftershock', 'crossfire', 'forked-overload', 'twin-pylon'],sources:['arc-filament'],boons:['arc-filament','ball-lightning','aftershock','crossfire','forked-overload','twin-pylon']},
] as const;
export const pathFor=(id:MutationId)=>BOON_PATHS.find(p=>(p.boons as readonly string[]).includes(id));
export const activePaths=(build:BuildState)=>BOON_PATHS.filter(p=>ownsCore(build,p.rig)||p.sources.some(id=>build.mutations.includes(id)));
/** Division Protocol rules (Cores, ability augments, Cross-links, Singulars) live in divisions.ts. */
export function prerequisitesMet(m:MutationDefinition,build:BuildState){
 return requirementsMet(m.id,build);
}
export function boonHint(m:MutationDefinition,build:BuildState):string{
 const path=pathFor(m.id),sources=[...(m.requires??[]),...(m.requiresAny??[])].filter(id=>build.mutations.includes(id));
 if(m.abilityOnly)return m.rig?`${RIG_CATALOG[m.rig].name} rig augment. ${path?.name??'Ability support'}.`:'Universal rig augment.';
 if(sources.length)return `Works with ${sources.map(id=>MUTATION_CATALOG[id].name).join(' + ')}.`;
 if(path){const owned=path.sources.find(id=>build.mutations.includes(id));if(owned)return `Builds on ${MUTATION_CATALOG[owned].name}.`;
 const next=path.boons.find(id=>id!==m.id&&!build.mutations.includes(id)&&!prerequisitesMet(MUTATION_CATALOG[id],build)&&prerequisitesMet(MUTATION_CATALOG[id],{...build,mutations:[...build.mutations,m.id]}));
 return next?`Opens ${MUTATION_CATALOG[next].name}.`:`${path.name}.`;}
 return 'Independent support.';
}
