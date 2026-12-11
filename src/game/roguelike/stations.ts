import type { CoreDivisionId, DivisionId } from './divisions';

export const STATION_IDS = ['gunnery', 'flight-deck', 'fieldworks'] as const;
export type StationId = typeof STATION_IDS[number];
export const isStationId = (id: unknown): id is StationId => STATION_IDS.some(station => station === id);
export type LinkSourceId = DivisionId | StationId;
export type StationToolId = 'spotter-sight' | 'return-pad' | 'survey-post';
export type GunneryLinkId = 'ice-stitch' | 'bank-warrant' | 'pilot-light' | 'switchyard' | 'return-round';

export type StationLinkId = GunneryLinkId | 'rebound' | 'cold-crossing' | 'firebreak' | 'loop-current' | 'rescue-line' |
  'backsight' | 'pile-driver' | 'cold-storage' | 'kiln-door' | 'ground-wire' | 'lockjaw' | 'crossbeam' | 'towline';

export type LinkRequirement =
  | { kind: 'tool'; id: StationToolId }
  | { kind: 'producer'; division: CoreDivisionId; status: 'chill' | 'freeze' | 'burn' | 'shock' | 'launch' }
  | { kind: 'form'; id: 'ricochet-rounds' | 'ball-lightning'; form: 'a' | 'b' }
  | { kind: 'card'; id: 'piercing-rounds' | 'phase-drain' | 'gravity-anchor' }
  | { kind: 'slot'; slot: 'power' };

type FixedBoonStat = Readonly<{
  key: string;
  label: string;
  value: number;
  unit: 'ms' | 'units' | 'dmg' | 'count' | 'units/s' | 'deg';
}>;

type StationToolDefinition = Readonly<{
  id: StationToolId;
  source: StationId;
  name: string;
  action: string;
  stats: readonly FixedBoonStat[];
}>;

type StationLinkDefinition = Readonly<{
  id: StationLinkId;
  name: string;
  sources: readonly [LinkSourceId, LinkSourceId];
  minDepth: number;
  requiresAll: readonly LinkRequirement[];
  action: string;
  stats: readonly FixedBoonStat[];
  outcome: 'iced-behind-shot' | 'banked-target' | 'lit-next-target' | 'branched' | 'returned' | 'rebounded' | 'froze-lane' | 'caught-crosswise' | 'replayed-bolt' | 'reeled-in' |
    'pushed-to-landing' | 'stopped-launch' | 'froze-arrival' | 'vented-through' | 'closed-wire' | 'caught-at-post' | 'struck-flanker' | 'pulled-to-post';
}>;

export const GUNNERY = { id: 'gunnery', name: 'Gunnery', color: '#b8c5cc', minimumDepth: 2 } as const;

export const SPOTTER_SIGHT = {
  id: 'spotter-sight',
  source: GUNNERY.id,
  name: 'Spotter Sight',
  action: 'Switch guns, then land a direct hit to mark one surviving enemy. A second direct hit staggers a susceptible mark once.',
  stats: [
    { key: 'mark', label: 'mark lifetime', value: 3000, unit: 'ms' },
    { key: 'stagger', label: 'stagger', value: 400, unit: 'ms' },
  ],
} as const satisfies StationToolDefinition;

export const ICE_STITCH = {
  id: 'ice-stitch',
  name: 'Ice Stitch',
  sources: [GUNNERY.id, 'cryo'],
  minDepth: 4,
  requiresAll: [
    { kind: 'tool', id: SPOTTER_SIGHT.id },
    { kind: 'producer', division: 'cryo', status: 'chill' },
  ],
  action: 'Shoot a chilled sight mark to send ice back toward your gun through other enemies in the lane.',
  stats: [
    { key: 'length', label: 'lane length', value: 230, unit: 'units' },
    { key: 'width', label: 'lane width', value: 56, unit: 'units' },
    { key: 'damage', label: 'damage per target', value: 30, unit: 'dmg' },
    { key: 'chill', label: 'chill stacks per target', value: 1, unit: 'count' },
    { key: 'targets', label: 'target cap', value: 3, unit: 'count' },
    { key: 'cooldown', label: 'cooldown', value: 1500, unit: 'ms' },
  ],
  outcome: 'iced-behind-shot',
} as const satisfies StationLinkDefinition;

const stat = (key: string, label: string, value: number, unit: FixedBoonStat['unit']): FixedBoonStat =>
  ({ key, label, value, unit });
const cooldown = stat('cooldown', 'cooldown', 1500, 'ms');
const sight = { kind: 'tool', id: SPOTTER_SIGHT.id } as const;

export const BANK_WARRANT = {
  id: 'bank-warrant', name: 'Bank Warrant', sources: [GUNNERY.id, 'breacher'], minDepth: 6,
  requiresAll: [sight, { kind: 'form', id: 'ricochet-rounds', form: 'a' }],
  action: 'Ricochet Wall Bank into the sight mark to throw it sideways along the wall or stagger it.',
  stats: [stat('range', 'neighbor search range', 180, 'units'), stat('speed', 'throw speed', 360, 'units/s'),
    stat('stagger', 'stagger if too heavy', 650, 'ms'), stat('damage', 'damage', 24, 'dmg'), cooldown],
  outcome: 'banked-target',
} as const satisfies StationLinkDefinition;

export const PILOT_LIGHT = {
  id: 'pilot-light', name: 'Pilot Light', sources: [GUNNERY.id, 'pyro'], minDepth: 4,
  requiresAll: [sight, { kind: 'producer', division: 'pyro', status: 'burn' }],
  action: 'Shoot an unlit enemy near a burning sight mark to ignite it and scorch enemies between them.',
  stats: [stat('range', 'reach', 170, 'units'), stat('width', 'lane width', 52, 'units'),
    stat('damage', 'damage per lane target', 24, 'dmg'), stat('targets', 'lane target cap', 2, 'count'),
    stat('burn', 'burn duration', 1500, 'ms'), stat('tick', 'burn interval', 250, 'ms'),
    stat('tickDamage', 'damage per burn tick', 4, 'dmg'), cooldown],
  outcome: 'lit-next-target',
} as const satisfies StationLinkDefinition;

export const SWITCHYARD = {
  id: 'switchyard', name: 'Switchyard', sources: [GUNNERY.id, 'arc'], minDepth: 5,
  requiresAll: [sight, { kind: 'producer', division: 'arc', status: 'shock' }],
  action: 'Shoot a shocked sight mark from a distance to arc into one enemy on each side of the shot.',
  stats: [stat('distance', 'minimum firing distance', 110, 'units'), stat('range', 'branch reach', 145, 'units'),
    stat('damage', 'damage per target', 28, 'dmg'), stat('shock', 'shock duration', 450, 'ms'),
    stat('targets', 'target cap', 2, 'count'), cooldown],
  outcome: 'branched',
} as const satisfies StationLinkDefinition;

export const RETURN_ROUND_GUNS = 'Pistol, rifle or plasma';
export const RETURN_ROUND_MOVES = {
  original: 'Pierce the mark into a rear target',
  a: 'Kill the mark and pierce into a rear target',
  b: 'Hit the mark, sidestep, hit it again',
} as const;
export const RETURN_ROUND_PATH = 'Returns up to 6.25 m through other enemies, else rebounds into the last live contact, else leaves a trace.';
export const RETURN_ROUND_DETAILS = 'It hits other enemies in the return lane first, even if both outbound contacts died. If the lane is empty, it rebounds into the last surviving contact (mark or rear target). With neither, it leaves a brief trace with no payment.';

export const RETURN_ROUND = {
  id: 'return-round', name: 'Return Round', sources: [GUNNERY.id, 'logistics'], minDepth: 5,
  requiresAll: [sight, { kind: 'card', id: 'piercing-rounds' }],
  action: `${RETURN_ROUND_GUNS}: ${RETURN_ROUND_MOVES.original}. ${RETURN_ROUND_PATH}`,
  stats: [stat('length', 'lane length', 200, 'units'), stat('width', 'lane width', 42, 'units'),
    stat('damage', 'damage per target', 26, 'dmg'), stat('stagger', 'stagger duration', 450, 'ms'),
    cooldown],
  outcome: 'returned',
} as const satisfies StationLinkDefinition;

const GUNNERY_LINKS = [ICE_STITCH, BANK_WARRANT, PILOT_LIGHT, SWITCHYARD, RETURN_ROUND] as const;
const tool = (id: StationToolId): LinkRequirement => ({kind: 'tool', id});
const producer = (division: CoreDivisionId, status: Extract<LinkRequirement,{kind:'producer'}>['status']): LinkRequirement =>
  ({kind: 'producer', division, status});
const power = {kind: 'slot', slot: 'power'} as const;
const pad = tool('return-pad'), post = tool('survey-post');
const u = (key: string, value: number) => stat(key, key, value, 'units');
const ms = (key: string, value: number) => stat(key, key, value, 'ms');
const n = (key: string, value: number) => stat(key, key, value, 'count');
const dmg = (key: string, value: number) => stat(key, key, value, 'dmg');
const speed = (value: number) => stat('speed', 'speed', value, 'units/s');
const angle = (key: string, value: number) => stat(key, key, value, 'deg');

export const RETURN_PAD: StationToolDefinition = {
  id: 'return-pad', source: 'flight-deck', name: 'Return Pad',
  action: 'Finish a dash to leave a pad at departure. Step back onto it to stagger nearby visible pursuers.',
  stats: [u('dash distance',60),u('pad radius',32),ms('lifetime',3000),u('reach',80),n('targets',2),ms('stagger',450)],
};
export const SURVEY_POST: StationToolDefinition = {
  id: 'survey-post', source: 'fieldworks', name: 'Survey Post',
  action: 'Place a Power to set a post at the first placement point. It staggers the first foe that approaches.',
  stats: [ms('lifetime',4000),u('reach',55),ms('stagger',450)],
};
const link = (
  id: StationLinkId, name: string, sources: StationLinkDefinition['sources'], minDepth: number,
  requiresAll: StationLinkDefinition['requiresAll'], action: string,
  stats: StationLinkDefinition['stats'], outcome: StationLinkDefinition['outcome'],
): StationLinkDefinition => ({id, name, sources, minDepth, requiresAll, action, stats:id==='cold-crossing'?stats:[...stats,cooldown], outcome});
export const FLIGHT_DECK_LINKS = [
  link('rebound','Rebound',['flight-deck','breacher'],4,[pad,producer('breacher','launch')],
    'Launch a foe across the pad to redirect it toward your landing and hit other foes in its path.',
    [speed(380),dmg('damage',30),n('other targets',2),u('length',150),u('width',60),angle('minimum turn',30)],'rebounded'),
  link('cold-crossing','Cold Crossing',['flight-deck','cryo'],4,[pad,producer('cryo','chill')],
    'Step back onto the pad to freeze pursuers chilled by Cryogenics along your dash. Resistant foes stagger.',
    [n('targets',2),u('width',80),u('length',260),ms('freeze',1100),ms('stagger',450)],'froze-lane'),
  link('firebreak','Firebreak',['flight-deck','pyro'],5,[pad,producer('pyro','burn')],
    'Lure a burning foe onto the pad to send flame across both sides of your dash.',
    [u('length',120),u('width',60),n('targets per side',2),dmg('damage',22),ms('burn',1000),dmg('tick damage',4),ms('tick interval',250)],'caught-crosswise'),
  link('loop-current','Loop Current',['flight-deck','arc'],7,[pad,{kind:'form',id:'ball-lightning',form:'b'}],
    'Burst an orb with Dash Relay on the pad-making dash, then step onto the pad to replay the bolt.',
    [u('length',300),u('width',70),dmg('damage',34),ms('shock',550),n('targets',3)],'replayed-bolt'),
  link('rescue-line','Rescue Line',['flight-deck','logistics'],5,[pad,{kind:'card',id:'phase-drain'}],
    'Step back onto the pad to pull in foes slowed by Phase Drain during or after the dash.',
    [n('targets',3),u('reach',180),speed(250),ms('pull',250),u('arrival radius',40),ms('arrival stagger',500),ms('resistant stagger',350)],'reeled-in'),
  link('backsight','Backsight',['gunnery','flight-deck'],5,[sight,pad],
    'Step onto the pad, then shoot a sight mark from nearby to push it toward your dash landing.',
    [ms('shot window',1000),u('reach',48),speed(340),dmg('damage',32),ms('stagger',550)],'pushed-to-landing'),
] as const;
export const FIELDWORKS_LINKS = [
  link('pile-driver','Pile Driver',['fieldworks','breacher'],4,[post,power,producer('breacher','launch')],
    'Launch a foe into the post to stop it and scatter nearby foes away from the core.',
    [u('core radius',40),dmg('damage',36),u('blast radius',100),n('other targets',3),speed(240)],'stopped-launch'),
  link('cold-storage','Cold Storage',['fieldworks','cryo'],5,[post,power,producer('cryo','freeze')],
    'Freeze a foe near the post to charge it. The next different unfrozen arrival takes the stored freeze.',
    [u('charge radius',100),u('trigger radius',85),dmg('damage',26),ms('freeze',1000),ms('stagger',450)],'froze-arrival'),
  link('kiln-door','Kiln Door',['fieldworks','pyro'],4,[post,power,producer('pyro','burn')],
    'Finish a burning foe near the post to vent flame through it and into foes beyond.',
    [u('trigger radius',120),u('length',240),u('width',68),n('other targets',3),dmg('damage',28),ms('burn',1000),dmg('tick damage',4),ms('tick interval',250)],'vented-through'),
  link('ground-wire','Ground Wire',['fieldworks','arc'],5,[post,power,producer('arc','shock')],
    'Shock two different foes near the same post to close a damaging wire between them.',
    [u('trigger radius',135),u('length',270),u('width',60),dmg('endpoint damage',18),dmg('lane damage',24),n('other targets',2),ms('shock',550)],'closed-wire'),
  link('lockjaw','Lockjaw',['fieldworks','logistics'],6,[post,power,{kind:'card',id:'gravity-anchor'}],
    'Pull foes into the core with the same placement’s Gravity Anchor to arrest and stagger them.',
    [u('core radius',50),n('targets',2),dmg('damage',30),ms('stagger',800)],'caught-at-post'),
  link('crossbeam','Crossbeam',['gunnery','fieldworks'],5,[sight,post,power],
    'Shoot past the post into a sight mark. The post strikes the nearest flanking foe.',
    [u('shot clearance',32),u('reach',150),angle('minimum angle',45),dmg('damage',38),ms('stagger',550)],'struck-flanker'),
  link('towline','Towline',['flight-deck','fieldworks'],5,[pad,post,power],
    'Dash toward the post, then step back onto the same pad to pull foes in the strip toward the post.',
    [u('landing radius',65),u('minimum pad distance',80),u('length',260),u('width',80),n('targets',3),speed(300),ms('pull',250),ms('stagger',400)],'pulled-to-post'),
] as const;
export const STATION_LINKS = [...GUNNERY_LINKS, ...FLIGHT_DECK_LINKS, ...FIELDWORKS_LINKS] as const;
const STATION_TOOLS = [SPOTTER_SIGHT, RETURN_PAD, SURVEY_POST] as const;
export const STATIONS = {
  gunnery: { ...GUNNERY, tool: SPOTTER_SIGHT.id, live: true },
  'flight-deck': { id: 'flight-deck', name: 'Flight Deck', color: '#b5ada4', minimumDepth: 2, tool: 'return-pad', live: true },
  fieldworks: { id: 'fieldworks', name: 'Fieldworks', color: '#9eafa5', minimumDepth: 2, tool: 'survey-post', live: false },
} as const satisfies Record<StationId, {
  id: StationId; name: string; color: string; minimumDepth: number; tool: StationToolId; live: boolean;
}>;

// Editions 1 and 2 have identical station membership, but different Gunnery link pools.
// Editions 3 and 4 reserve either independent launch order; 5 has both stations.
// Edition 8 deals edition 7's cards and adds one named follow-up for a recipe the player has started.
// Edition 9 deals the same cards and offers a station tool however late it is, because both tools work on their own;
// only the recipe promise stops when too few Caches are left.
export type StationEdition = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export const isStationEdition = (value: unknown): value is StationEdition =>
  value === 1 || value === 2 || value === 3 || value === 4 || value === 5 || value === 6 || value === 7 || value === 8 || value === 9;
const EDITION_STATIONS = {
  1: ['gunnery'], 2: ['gunnery'], 3: ['gunnery', 'flight-deck'],
  4: ['gunnery', 'fieldworks'], 5: STATION_IDS, 6: ['gunnery'], 7: ['gunnery','flight-deck'], 8: ['gunnery','flight-deck'],
  9: ['gunnery','flight-deck'],
} as const satisfies Record<StationEdition, readonly StationId[]>;
export const stationsInEdition = (edition: StationEdition): readonly StationId[] => EDITION_STATIONS[edition];
export const stationSource = (id: StationId) => ({ short: STATIONS[id].name, color: STATIONS[id].color });
export const stationForLink = (link: StationLinkDefinition): StationId => {
  // For a station pair, the newer station owns the card.
  const source = isStationId(link.sources[1]) ? link.sources[1] : link.sources[0];
  if (!isStationId(source)) throw new Error('Station link has no issuing station');
  return source;
};
export function stationLinks(edition: StationEdition): readonly StationLinkDefinition[] {
  if (edition === 1) return [ICE_STITCH];
  const stations = stationsInEdition(edition);
  return STATION_LINKS.filter(link => {
    if (edition >= 7 && stationForLink(link) === 'flight-deck' && link.id !== 'cold-crossing') return false;
    return link.sources.every(source => !isStationId(source) || stations.includes(source));
  });
}

export function stationCard(id: string):
  | { kind: 'station-tool'; definition: StationToolDefinition }
  | { kind: 'station-link'; definition: StationLinkDefinition }
  | undefined {
  const stationTool = STATION_TOOLS.find(tool => tool.id === id);
  if (stationTool) return { kind: 'station-tool', definition: stationTool };
  const definition = STATION_LINKS.find(link => link.id === id);
  return definition && { kind: 'station-link', definition };
}

/**
 * Whether a card has a native settlement in the current catalog. Editions 3 to 5 could reserve or award cards that never
 * fire. Those stay readable in old saves as earned history, but no Cache issues them again.
 */
export function isPayableStationCard(id: string): boolean {
  const card = stationCard(id);
  if (card?.kind === 'station-tool') return STATIONS[card.definition.source].live;
  return stationLinks(STATION_CATALOG_EDITION).some(link => link.id === id);
}

/**
 * A follow-up is the one named chance a signal gives toward a recipe the player has started: its `tool` (pinned
 * recipes only), the Cache that supplies its missing `part`, or the `link` itself. A run records each as it is
 * shown, taken or not, under `<link>:<stage>` with the sector it was offered for.
 */
export const FOLLOW_UP_STAGES = ['tool', 'part', 'link'] as const;
export type FollowUpStage = typeof FOLLOW_UP_STAGES[number];
export type FollowUpLedger = Readonly<Record<string, number>>;
export const followUpKey = (link: StationLinkId, stage: FollowUpStage): string => `${link}:${stage}`;
export function parseFollowUpKey(key: string, edition: StationEdition = STATION_CATALOG_EDITION) {
  const [id, stage, extra] = key.split(':');
  const link = stationLinks(edition).find(link => link.id === id);
  const known = FOLLOW_UP_STAGES.find(known => known === stage);
  return link && known && extra === undefined ? { link, stage: known } : undefined;
}
/** The side of a link that is not a station: the Cache that supplies its other half. */
export const linkPartner = (link: StationLinkDefinition): DivisionId | undefined =>
  link.sources.find((source): source is DivisionId => !isStationId(source));

export function iceStitchOutcome(chilled: number, recipients = chilled): string {
  return chilled ? `Iced ${chilled} behind shot` : `Hit ${recipients} behind shot`;
}

export type StationCardId = StationToolId | StationLinkId;
export const STATION_CATALOG_EDITION: StationEdition = STATIONS['flight-deck'].live
  ? STATIONS.fieldworks.live ? 5 : 9
  : STATIONS.fieldworks.live ? 4 : 6;
export const STATION_CARD_IDS = Object.freeze([...STATION_TOOLS.map(tool => tool.id), ...STATION_LINKS.map(link => link.id)]);
export const STATION_EDITION_1_IDS = Object.freeze([SPOTTER_SIGHT.id, ICE_STITCH.id] as const);

export function isStationCardId(id: unknown): id is StationCardId {
  return typeof id === 'string' && stationCard(id) !== undefined;
}

export const CRYOGENICS_CHILL_PRODUCERS = [
  'cryogenic', 'cryo-nova', 'glacier', 'whiteout', 'frost-trail', 'ice-road', 'ice-lance', 'shard-harvest',
] as const;
export type CryoChillProducer = typeof CRYOGENICS_CHILL_PRODUCERS[number];
export function isCryoChillProducer(id: unknown): id is CryoChillProducer {
  return CRYOGENICS_CHILL_PRODUCERS.some(producer => id === producer);
}

export function isStationLinkId(id: string): id is StationLinkId {
  return STATION_LINKS.some(link => link.id === id);
}

export const STATION_LINK_TUNING = Object.fromEntries(STATION_LINKS.map(link =>
  [link.id, Object.fromEntries(link.stats.map(stat => [stat.key, stat.value]))]));
