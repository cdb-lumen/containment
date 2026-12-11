/**
 * The Repeat an ending asks for and the next expedition carries: a tactical Core, or a station recipe with the fit that paid.
 * Presentation only. Nothing here changes what a Cache deals.
 */
import type {AbilityId} from '../game/abilities/contract';
import {isNewHandling, suppliesPart, type DraftOffer} from '../game/roguelike/cacheDraft';
import {abilityKey} from '../game/roguelike/divisions';
import {HANDLING, type HandlingId} from '../game/roguelike/handlingVariants';
import {isStationLinkId, stationForLink, stationLinks, STATION_CATALOG_EDITION, STATIONS, type StationLinkId} from '../game/roguelike/stations';
import type {DepthGame} from '../DepthGame';

/** The one question a Repeat of each tactical Core asks: its own conditional payoff, in the player's words. */
export const CORE_QUESTIONS: Partial<Record<AbilityId, string>> = {
  'seismic-slam': 'Can you slam a pack into a wall?',
  'cryo-nova': 'Can you chill a pack first, then freeze it?',
  flashfire: 'Can you set a pack burning, then detonate it?',
  overload: 'Can you chain it through six enemies?',
};

/** The next-expedition preference for a Core rather than a recipe is stored as `core:<ability>`. */
export function repeatCoreOf(value: string): AbilityId | undefined {
  const id = value.startsWith('core:') ? value.slice(5) : '';
  return Object.hasOwn(CORE_QUESTIONS, id) ? id as AbilityId : undefined;
}

/** The two forms a newly issued Piercing Rounds comes in. Original is only ever held, never dealt again. */
export type RepeatFit = 'a' | 'b';
const isRepeatFit = (value: unknown): value is RepeatFit => value === 'a' || value === 'b';

/** What an ending leaves for the next expedition: a Core to repeat, or a recipe that is repeated (maybe with a fit) or only pinned. */
export type NextGoal = Readonly<{core?: AbilityId; recipe?: StationLinkId; repeat?: boolean; fit?: RepeatFit}>;

/** `<recipe>` is a plain pin; `repeat:<recipe>[:<fit>]` is a Repeat. */
export function recipeGoalValue(recipe: string, repeat: boolean, fit?: string): string {
  if (!repeat) return recipe;
  return `repeat:${recipe}${recipe === 'return-round' && isRepeatFit(fit) ? `:${fit}` : ''}`;
}

export function parseNextGoal(value: string | null | undefined): NextGoal | undefined {
  if (!value) return undefined;
  const core = repeatCoreOf(value);
  if (core) return {core};
  const parts = value.split(':'), marked = parts[0] === 'repeat';
  const [recipe, fit, extra] = marked ? parts.slice(1) : parts;
  if (!recipe || !isStationLinkId(recipe) || !stationLinks(STATION_CATALOG_EDITION).some(link => link.id === recipe)) return undefined;
  // Before Repeat had its own prefix, only a Repeat ever stored a fit.
  const carried = recipe === 'return-round' && extra === undefined && isRepeatFit(fit) ? fit : undefined;
  return {recipe, repeat: marked || !!carried, ...(carried ? {fit: carried} : {})};
}

const RECIPE_QUESTIONS: Partial<Record<StationLinkId, string>> = {
  'ice-stitch': 'Can you shoot a mark chilled by Cryogenics through a line of enemies?',
  'bank-warrant': 'Can you bank a Wall Bank shot off the wall into the mark?',
  'pilot-light': 'Can you shoot an unlit foe beside a mark burned by Thermal?',
  switchyard: 'Can you back up and shoot a mark shocked by Power Grid?',
  'return-round': 'Can you send a round back with Piercing Rounds?',
  'cold-crossing': 'Can you chill two pursuers, dash past them and walk back onto the pad?',
};
const FIT_MOVES: Record<RepeatFit, string> = {
  a: 'kill the mark and hit the foe behind it',
  b: 'hit the mark, step sideways and hit it again',
};

/** A recipe's question, naming the actual input of the Return Round fit when there is one. */
export function recipeQuestion(id: StationLinkId, fit?: string, again = false): string {
  if (id === 'return-round' && isRepeatFit(fit))
    return `Can you do it${again ? ' again' : ''} with ${HANDLING['piercing-rounds'][fit].name}: ${FIT_MOVES[fit]}?`;
  const question = RECIPE_QUESTIONS[id] ?? 'Can you make it fire?';
  return again ? question.replace(/\?$/, ' again?') : question;
}

/** The handling form the carried Repeat suggests when a card asks for one of this boon's forms. */
export function repeatFit(game: DepthGame, subject: HandlingId | undefined): RepeatFit | undefined {
  if (subject === 'piercing-rounds') return game.repeatReturnFit;
  if (subject === 'ricochet-rounds' && game.repeatRecipe === 'bank-warrant') return 'a';
  return undefined;
}

export type RepeatMark = Readonly<{kind: 'goal' | 'step'; label: string}>;

/**
 * How a card on offer relates to the carried Repeat. `goal` is the card that settles it (or carries its paid fit);
 * `step` is a card the recipe still needs on the way.
 */
export function repeatMark(game: DepthGame, offer: DraftOffer): RepeatMark | undefined {
  const {build} = game.expedition, {repeatCore, repeatRecipe: recipe} = game;
  if (repeatCore) return offer.key === abilityKey(repeatCore) ? {kind: 'goal', label: 'Your Repeat'} : undefined;
  if (!recipe) return undefined;
  if (offer.station === recipe) return {kind: 'goal', label: 'Your Repeat'};
  const subject = isNewHandling(offer, build) ?? game.moduleHandling(offer.key)?.amplifier;
  const fit = repeatFit(game, subject);
  if (subject && fit && build.handlingVariants?.[subject] !== fit)
    return {kind: 'goal', label: `Your Repeat · fit ${HANDLING[subject][fit].name}`};
  const link = stationLinks(STATION_CATALOG_EDITION).find(item => item.id === recipe);
  if (link && offer.station === STATIONS[stationForLink(link)].tool) return {kind: 'step', label: 'For your Repeat'};
  return suppliesPart(build, offer, recipe, game.node.depth) ? {kind: 'step', label: 'For your Repeat'} : undefined;
}
