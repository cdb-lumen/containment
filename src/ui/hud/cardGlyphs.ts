import '../styles/card-glyphs.css';
import type {MutationId} from '../../game/roguelike/types';

/** Each live ordinary card has a distinct silhouette within its Division. First payoffs and repeat
 * names share the same mark. Retired cards retain their presentation for existing saves. */
const FAMILIES = {
    swap: ['crossfire', 'magnetic-feed'],
    pull: ['gravity-anchor', 'implosion-grenade', 'spreading-nova', 'forked-overload'],
    bolt: ['arc-filament', 'conductive-shell', 'cryo-conductor'],
    burst: ['aftershock', 'reactor-cascade', 'reactive-barrier', 'shock-absorber', 'combustion'],
    crack: ['seismic-impact'],
    shards: ['fragmentation', 'shattershot'],
    flame: ['incendiary'],
    frost: ['cryogenic', 'cold-snap', 'permafrost', 'frostbite', 'absolute-zero'],
    shove: ['breacher', 'heavy-pellets', 'concussion-rounds'],
    reticle: ['pressure-point', 'executioner', 'first-impact', 'blood-price', 'last-shell', 'piercing-rounds', 'hot-reload', 'blood-capacitor'],
    restore: ['breach-harvest', 'field-medic', 'leech-rounds', 'combat-medic', 'siphon-shells', 'emergency-plating', 'frost-armor'],
    poison: ['caustic-rounds', 'toxic-bloom'],
    dash: ['reserve-thruster', 'slide-loader', 'tactical-salvage', 'rapid-cycle'],
    orb: ['ball-lightning'],
    pylon: ['pilgrim-pylon'],
    tether: ['live-wire'],
    towers: ['twin-pylon'],
    plow: ['siege-plow'],
    fissure: ['fault-line'],
    ripples: ['afterquake'],
    chain: ['chain-reaction'],
    slug: ['bull-rush'],
    ricochet: ['ricochet-rounds'],
    shield: ['reinforced-bulwark'],
    wake: ['glacial-wake'],
    road: ['ice-road'],
    wall: ['twin-glacier'],
    lance: ['ice-lance'],
    crystals: ['shard-harvest'],
    kindling: ['scavenger'],
    relay: ['ember-relay'],
    fan: ['scorched-fan'],
    drops: ['napalm-triplet'],
    skull: ['volatile-remains'],
    reactor: ['meltdown-core'],
    landing: ['impact-thruster'],
    refresh: ['blitz-reset'],
    siphon: ['phase-drain'],
    counter: ['adrenaline-surge'],
} as const satisfies Record<string, readonly MutationId[]>;
export type CardGlyph = keyof typeof FAMILIES | 'diamond';

/** Half width and half height in px, from the anchor point, of each silhouette's painted area over its whole motion (`--p` 0 to 1),
 *  measured in Chromium from card-glyphs.css. Layout keeps a repeat's shape this far out of other marks; re-measure when a family's
 *  drawing changes. */
export const GLYPH_EXTENT: Record<CardGlyph, readonly [number, number]> = {
    diamond: [16, 16], swap: [10, 12], pull: [24, 24], bolt: [8, 13], burst: [13, 14], crack: [18, 5], shards: [13, 13],
    flame: [7, 11], frost: [12, 13], shove: [18, 9], reticle: [17, 17], restore: [10, 12], poison: [12, 15], dash: [22, 9],
    orb: [12, 12], pylon: [11, 12], tether: [13, 11], towers: [12, 11], plow: [13, 12], fissure: [11, 14],
    ripples: [13, 11], chain: [14, 10], slug: [13, 7], ricochet: [13, 10], shield: [12, 13], wake: [13, 11],
    road: [13, 13], wall: [13, 10], lance: [13, 13], crystals: [13, 14], kindling: [12, 13], relay: [13, 12],
    fan: [14, 13], drops: [13, 14], skull: [13, 13], reactor: [14, 13], landing: [13, 13], refresh: [12, 13],
    siphon: [13, 11], counter: [12, 12],
};

const GLYPHS = new Map<string, CardGlyph>(
    (Object.entries(FAMILIES) as [CardGlyph, readonly MutationId[]][]).flatMap(([glyph, ids]) => ids.map(id => [id, glyph] as const)));

/** The silhouette for a card key (`boon:<id>`) or id; cards without a family keep the plain diamond. */
export function cardGlyph(key: string): CardGlyph {
    return GLYPHS.get(key.startsWith('boon:') ? key.slice(5) : key) ?? 'diamond';
}
