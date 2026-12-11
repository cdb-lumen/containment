import {fittedCardName} from './gameAdapter';
import {ABILITY_CATALOG} from '../game/abilities/catalog';
import {abilityDivision, abilityOfKey, boonMeta, DIVISIONS, DIVISION_IDS, divisionCount, RARITIES, rankOf, resonant} from '../game/roguelike/divisions';
import {MUTATION_CATALOG} from '../game/roguelike/mutationCatalog';
import type {BuildState, MutationId} from '../game/roguelike/types';
import {boonIcon} from './boonPresentation';

import type {MutationDefinition} from '../game/roguelike/mutationCatalog';
import {boonConcepts} from './boonPresentation';
import {icon} from './icons';

const effectIcons = {pyro:'pyro', cryo:'cryo', arc:'arc', kinetic:'kinetic', recovery:'health', acid:'acid'};

/** All set badges use the same neutral identity, even on an elemental card. */
export function setChip(family: string, installed: number): string {
  const progress = Math.min(3, Math.max(0, installed));
  return `<span class="set-chip" data-set="${family}" aria-label="Set · ${family} ${progress}/3${installed >= 3 ? ' · bonus active' : ''}">${icon('loadout')}<span>Set · ${family} <b>${progress}/3</b>${installed >= 3 ? ' ◆' : ''}</span></span>`;
}

/** Explicit text, glyph and color describe effects; membership never supplies hue. */
export function effectChip(boon: MutationDefinition): string {
  const {element, effect} = boonConcepts(boon, 0);
  return `<span class="effect-chip" data-effect="${element}">${icon(effectIcons[element])}<span>Effect · ${effect}</span></span>`;
}

export function boonChips(boon: MutationDefinition, installed: number): string {
  return `<span class="boon-chips">${effectChip(boon)}${setChip(boon.family, installed)}</span>`;
}

export function ownedBoonChip(build: BuildState, key: string): string {
  const ability = abilityOfKey(key), boon = ability ? undefined : MUTATION_CATALOG[key as MutationId];
  const division = ability ? abilityDivision(ability) : boon && boonMeta(boon.id).division;
  const name = ability ? ABILITY_CATALOG[ability].name : boon && fittedCardName(build,boon.id);
  if (!division || !name) return '';
  const {tier,level} = rankOf(build,key), rarity = RARITIES[tier];
  const label = `${name} · ${DIVISIONS[division].short} · ${rarity.name} · Level ${level}`;
  return `<span class="division-boon-chip" style="--division:${DIVISIONS[division].color};--rarity:${rarity.color}" title="${label}" aria-label="${label}">${icon(ability ?? boonIcon(boon!))}<i aria-hidden="true">${'•'.repeat(level)}</i></span>`;
}

export function resonanceReadout(build: BuildState): string {
  const owned = DIVISION_IDS.filter(id => divisionCount(build,id) > 0);
  if (!owned.length) return '';
  return `<span class="division-resonance">Resonance ${owned.map(id => {
    const active = resonant(build,id), label = `${DIVISIONS[id].short}: ${active ? 'active' : 'inactive'}`;
    return `<span data-resonant="${active}" style="--division:${DIVISIONS[id].color}" title="${label}" aria-label="${label}"></span>`;
  }).join('')}</span>`;
}
