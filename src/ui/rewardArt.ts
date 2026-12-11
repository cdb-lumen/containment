import {icon} from './icons';

import {studioImage} from './studioArt';
import {AUGMENT_IDS} from '../game/abilities/augmentCatalog';
import {MUTATION_CATALOG, type MutationDefinition} from '../game/roguelike/mutationCatalog';
import {pathFor} from '../game/roguelike/boonPaths';
import {boonElement} from './boonPresentation';

export type RewardArtFamily = ReturnType<typeof boonElement> | 'universal';
export const REWARD_ART_MANIFEST = Object.fromEntries(Object.values(MUTATION_CATALOG).map(boon => {
  const family: RewardArtFamily = boon.abilityOnly && !boon.rig ? 'universal' : boonElement(boon);
  const path = pathFor(boon.id);
  const pathArt = {breacher:'demolition', cryo:'executioner', pyro:'wildfire', arc:'cycling'};
  const studies = [boon.id, ...(!boon.abilityOnly && path ? [pathArt[path.rig]] : []), family];
  return [boon.id, {family, studies}];
}));

const AUGMENT_ART_ALIAS: Readonly<Record<string, string>> = {
  'impact-thruster': 'reserve-thruster',
  'blitz-reset': 'tactical-salvage',
  'gravity-anchor': 'universal',
};

const rewardStudy = (boon: MutationDefinition) => AUGMENT_IDS.some(id => id===boon.id) ? (AUGMENT_ART_ALIAS[boon.id] ?? boon.id) : REWARD_ART_MANIFEST[boon.id].studies[1];

export function rewardArt(boon: MutationDefinition, compact = false): string {
  const entry = REWARD_ART_MANIFEST[boon.id];
  const id = rewardStudy(boon) ?? entry.family;
  const image = studioImage(`reward-${id}`);
  return `<span class="reward-art${compact?' reward-art-compact':''}" data-art-family="${entry.family}" aria-hidden="true">${image}<span class="reward-art-grain"></span></span>`;
}

const installedStudies = new Set('acid afterquake arc cryo cycling demolition drive-dynamo ember-relay executioner fault-line forked-overload ice-road kinetic live-wire meltdown-core napalm-triplet pilgrim-pylon pyro recovery reinforced-bulwark reserve-thruster scorched-fan shard-harvest siege-plow slide-loader spreading-nova tactical-salvage twin-glacier twin-pylon universal wildfire'.split(' '));
const generatedBoons = new Set(['icebreaker','backdraft','jumper-cable','body-check','flashover','cold-circuit','avalanche','live-fuse','comet-trail','short-circuit','thermal-shock','superconductor','brittle-impact','plasma-arc','meteor-slam','ground-fault','demolition-protocol','zero-kelvin','firestorm','storm-network','arc-filament']);

export function divisionRewardArt(boon: MutationDefinition | undefined, glyph: string, preview = ''): string {
  if(!preview&&boon&&!generatedBoons.has(boon.id)&&installedStudies.has(rewardStudy(boon))) return rewardArt(boon);
  return `<span class="reward-art division-art" aria-hidden="true">${preview||icon(glyph)}<span class="reward-art-grain"></span></span>`;
}
