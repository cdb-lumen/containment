import {stationFace,stationMove} from './stations/gunnery';
import { gunneryToolHint, gunneryToolGlyph } from './stations/gunnery';
import { flightDeckToolHint, flightDeckToolGlyph } from './stations/flight-deck';
import { fieldworksToolHint, fieldworksToolGlyph } from './stations/fieldworks';
import { type StationEdition, type StationId, isStationId, stationSource, stationForLink, stationLinks, STATION_CATALOG_EDITION, stationCard, RETURN_ROUND_DETAILS } from '../game/roguelike/stations';
import { stationLinkChecklist } from '../game/roguelike/divisions';
import {fittedCardName, getCardHandling} from './gameAdapter';
import {HANDLING, isHandlingId, projectHandlingStats, type HandlingId, type HandlingForm} from '../game/roguelike/handlingVariants';
import {ABILITY_CATALOG} from '../game/abilities/catalog';
import type {AbilityId} from '../game/abilities/contract';
import {ABILITY_STATS} from '../game/abilities/abilityStats';
import {AUGMENT_UPGRADE_EFFECTS, type AugmentId} from '../game/abilities/augmentCatalog';
import {BOON_STATS, statLines, statValue, TWIN_RUNWAY_OFFSET, type StatUnit} from '../game/roguelike/boonStats';
import {applyOffer, isNewHandling, recipeInTime, DRAFT_TUNING, offerHints, scalable, type DraftOffer} from '../game/roguelike/cacheDraft';
import {abilityKey, CORE_DIVISION_IDS, kitOf, isNeutralAbility, LIVE_BOON_IDS, ownedWeaponCore, unmetRequirement, WEAPON_CORES, boonMeta, canApply, coreCount, CROSSLINK_IDS, CROSSLINK_THRESHOLD, crosslinkMinDepth, holdsKey, withArticle, RESONANCE_THRESHOLD, logisticsCardCount, LOGISTICS_LINK_THRESHOLD, divisionCount, DIVISIONS, inertWith, SINGULAR_CORES, SINGULAR_IDS, SINGULAR_THRESHOLD, type CoreDivisionId, type RewardSourceId, RARITIES, SLOT_KEYS, SLOT_NAMES, abilityOfKey, potencyOfRank, rankOf} from '../game/roguelike/divisions';
import {MUTATION_CATALOG} from '../game/roguelike/mutationCatalog';
import type {BuildState, MutationId} from '../game/roguelike/types';
import {boonIcon} from './boonPresentation';
import {playerFacingStat, playerFacingText, formatDistance, WORLD_UNITS_PER_METRE} from './units';

export function offeredHandling(build: BuildState, offer: DraftOffer): HandlingId | undefined {
  return isNewHandling(offer, build);
}

const classes = {core:'Core', amplifier:'Amplifier', augment:'Augment', support:'Support', crosslink:'Cross-link', singular:'Singular', overclock:'Overclock'};
const number = (value: number) => String(Math.round(value * 100) / 100);
function format(value: number, unit: StatUnit): string {
  if(unit==='units'||unit==='units/s') return formatDistance(value)+(unit==='units/s'?'/s':'');
  if(unit==='ms') return `${number(value/1000)} s`;
  return number(value)+(unit==='pct'?'%':unit==='x'?'×':'');
}

const handlingLabels: Record<string, string> = {
  closer:'minimum distance closed', sample:'movement sample window', strafe:'minimum strafe distance', sidestep:'minimum sidestep distance', reach:'reach',
  freeze:'freeze duration', freezeCap:'freeze duration cap', window:'action window', armor:'armor restored', health:'health restored',
  damageCap:'damage cap', damagePerSpeed:'damage per m/s', transfer:'speed transferred',
  speedCap:'speed cap', sideRange:'side target range', sideMin:'minimum side angle', sideMax:'maximum side angle',
  halfWidth:'half width', halfAngle:'half angle', laneHalfWidth:'lane half width', pullCap:'maximum pull',
  minRange:'minimum range', direct:'direct damage', area:'area damage', streak:'hits in a row',
  streakGap:'time between hits', life:'time before expiry', live:'time active', arm:'arming delay',
  launchMs:'launch duration', shotRange:'shot trigger radius', dashRange:'dash trigger radius',
  launch:'launch speed', push:'push speed', targets:'maximum targets', travel:'minimum dash distance',
  trigger:'trigger radius', tick:'burn damage per tick', burst:'burst damage', bonus:'bonus damage',
  chill:'chill duration', stagger:'stagger duration', slow:'movement slow', placementGap:'time between mines',
};

// A key whose meaning depends on the card ('cap' is how many of the card's objects stay out at once).
const cardHandlingLabels: Partial<Record<HandlingId, Record<string, string>>> = {
  'piercing-rounds': {bonus:'carried shot bonus', targets:'extra contacts', window:'second hit window', cooldown:'drill cooldown'},
  'glacial-wake': {cap:'patches at once'},
  'aftershock': {cap:'mines at once'},
  'adrenaline-surge': {bonus:'movement speed bonus'},
  'breach-harvest': {cap:'repair per room'},
  'phase-drain': {cap:'armor per room'},
};

function formatHandling(key: string, value: number): string {
  if (/^(sample|freeze|freezeCap|window|cooldown|chill|duration|delay|arm|live|life|stagger|streakGap|launchMs|placementGap)$/.test(key)) return format(value,'ms');
  if (/^(closer|strafe|sidestep|length|laneLength|radius|pullRadius|range|minRange|sideRange|halfWidth|laneHalfWidth|pullCap|reach|travel|trigger|shotRange|dashRange)$/.test(key)) return format(value,'units');
  if (/^(launch|push|speedCap)$/.test(key)) return format(value,'units/s');
  if (/^(bonus|transfer|slow)$/.test(key)) return format(value*100,'pct');
  if (/Angle|^side(Min|Max)$/.test(key)) return `${number(value)}°`;
  if (key==='armor'||key==='health') return `${number(value)} pts`;
  if (key==='damagePerSpeed') return number(value*WORLD_UNITS_PER_METRE);
  return number(value);
}

type CardRank = ReturnType<typeof rankOf>;
// Guidance thresholds steer the hint and the bot, not the projectile itself.
const GUIDANCE_ONLY_HANDLING_KEYS = new Set(['fileReach']);

export function handlingStatRows(id: HandlingId, form: HandlingForm, rank: CardRank, before?: {form: HandlingForm; rank: CardRank}) {
  const prior = new Map(before ? projectHandlingStats(id,before.form,potencyOfRank(before.rank)).map(({key,value})=>[key,formatHandling(key,value)]) : []);
  return projectHandlingStats(id,form,potencyOfRank(rank)).filter(({key})=>!GUIDANCE_ONLY_HANDLING_KEYS.has(key)).map(({key,value})=>{
    const shown=formatHandling(key,value), previous=prior.get(key);
    return {label:cardHandlingLabels[id]?.[key]??handlingLabels[key]??key.replace(/[A-Z]/g,letter=>' '+letter.toLowerCase()),value:shown,previous:previous===shown?'':previous??'',gain:''};
  });
}

export function augmentUpgradeOutcome(build:BuildState,id:AugmentId) {
  const effect=AUGMENT_UPGRADE_EFFECTS[id];
  const row=statLines(BOON_STATS[id],potencyOfRank(rankOf(build,id))).find(row=>row.key===effect?.key);
  if(!row||!effect)return '';
  const after=effect.set??row.value*(effect.multiply??1);
  return `${row.label[0].toUpperCase()+row.label.slice(1)} ${format(row.value,row.unit)} → ${format(after,row.unit)}`;
}

const capstoneIds = [...CROSSLINK_IDS, ...SINGULAR_IDS];

/** With Ice Road and Twin Glacier both fitted, Glacier lays two runways side by side and raises no wall: each card's own text would be wrong. */
const twinRunways=(id:MutationId,build:BuildState)=>(id==='twin-glacier'||id==='ice-road')&&build.mutations.includes(id==='twin-glacier'?'ice-road':'twin-glacier');
function fittedLine(id: MutationId, build: BuildState): string | undefined {
  if(!isHandlingId(id))return undefined;
  const form=getCardHandling(build,id);
  return form?HANDLING[id][form].line:undefined;
}
/** One line for what a boon does on this build. */
export function boonSummary(id: MutationId, build: BuildState): string {
  if(twinRunways(id,build))return id==='twin-glacier'?'Glacier lays two parallel ice runways.':'Glacier becomes two traversable ice runways.';
  const boon=MUTATION_CATALOG[id];
  return fittedLine(id,build)??playerFacingText(boon.whatChanges??boon.description);
}
/** The full text for a boon on this build. */
export function boonDescription(id: MutationId, build: BuildState): string {
  // An owned Ice Road quotes how long this build's runway lasts, after its rarity, level and workshop upgrade.
  const upgrade=build.augmentUpgrades?.includes('ice-road')?AUGMENT_UPGRADE_EFFECTS['ice-road']:undefined;
  const lasts=id==='ice-road'&&build.mutations.includes(id)?statValue(id,'duration',potencyOfRank(rankOf(build,id)))*(upgrade?.multiply??1)/1000:5;
  const text=MUTATION_CATALOG[id].description.replace('for 5 seconds',`for ${Math.round(lasts*100)/100} seconds`);
  if(!twinRunways(id,build))return fittedLine(id,build)??playerFacingText(text);
  return playerFacingText(id==='twin-glacier'?`Glacier lays two ice runways side by side, ${TWIN_RUNWAY_OFFSET} units to either side of your aim.`:`${text} With Twin Glacier it lays two of them, ${TWIN_RUNWAY_OFFSET} units to either side of your aim.`);
}
export function capstoneChecklist(id: MutationId, build: BuildState, depth: number): {label:string;met:boolean;count?:{label:string;held:number;required:number}}[] {
  const meta=boonMeta(id), cross=meta.class==='crosslink', minDepth=cross?crosslinkMinDepth(meta):DRAFT_TUNING.singularMinDepth;
  const count=(label:string, held:number, required:number)=>({label:`${label} · ${held}/${required}`,met:held>=required,count:{label,held,required}});
  return [
    ...[meta.division as CoreDivisionId,...(meta.partner&&meta.partner!=='logistics'?[meta.partner]:[])].flatMap(division=>[
      ...(!meta.logisticsFollowup?[count(`${DIVISIONS[division].short} boons`,divisionCount(build,division),cross?CROSSLINK_THRESHOLD:SINGULAR_THRESHOLD)]:[]),
      ...(meta.resonant||meta.logisticsFollowup?[count(`${DIVISIONS[division].short} Resonance`,divisionCount(build,division),RESONANCE_THRESHOLD)]:[]),
      count(`${DIVISIONS[division].short} Cores`,coreCount(build,division),cross?1:SINGULAR_CORES),
    ]),
    ...(meta.partner==='logistics'?[count(LOGISTICS_LINK_THRESHOLD===1?'Needs a Logistics card':`Needs ${LOGISTICS_LINK_THRESHOLD} Logistics cards`,logisticsCardCount(build),LOGISTICS_LINK_THRESHOLD)]:[]),
    ...(meta.logisticsFollowup? (meta.needs??[]).map(key=>({label:`Needs ${withArticle(SLOT_NAMES[key.slice(5) as keyof typeof SLOT_NAMES])} ability`,met:holdsKey(build,key)})):[]),
    {label:`Reach sector ${minDepth+1}`,met:depth>=minDepth},
    ...(meta.status??[]).map(group=>({label:`A way to ${group.join(' or ')} enemies`,met:group.some(status=>canApply(build,status,id))})),
  ];
}

// Project individual legal acquisitions, without rolling a random Cache or searching future builds.
const pickProjections = new WeakMap<BuildState, {depth:number; builds:BuildState[]}>();
function availablePicks(build:BuildState, depth:number) {
  const cached=pickProjections.get(build);
  if(cached?.depth===depth)return cached.builds;
  const builds:BuildState[]=[], kit=kitOf(build);
  const project=(offer:DraftOffer)=>{
    try { builds.push(applyOffer(build,offer)); }
    catch { /* The draft rejects invalid kits, conflicting augments and protected Core swaps. */ }
  };
  for(const mutation of LIVE_BOON_IDS){
    if(build.mutations.includes(mutation)||unmetRequirement(mutation,build,depth))continue;
    const {division,partner,class:kind}=boonMeta(mutation);
    if(kind==='singular'&&depth<DRAFT_TUNING.singularMinDepth||kind==='crosslink'&&depth<crosslinkMinDepth(boonMeta(mutation)))continue;
    project({key:mutation,kind:'boon',class:kind,division,partner,slot:'passive',mutation,tier:0,replaces:WEAPON_CORES.includes(mutation)?ownedWeaponCore(build):undefined});
  }
  for(const ability of Object.values(ABILITY_CATALOG)){
    const {id,rig,slot}=ability, held=kit[slot];
    if(!rig||!CORE_DIVISION_IDS.includes(rig)||isNeutralAbility(id)||held===id)continue;
    project({key:abilityKey(id),kind:'ability',class:'core',division:rig,slot,ability:id,tier:0,replaces:held&&!isNeutralAbility(held)?abilityKey(held):undefined});
  }
  pickProjections.set(build,{depth,builds});
  return builds;
}

/** Missing checklist rows and an acquisition estimate that shares credit across rows. */
export function capstoneShortfall(id: MutationId, build: BuildState, depth: number) {
  const meta=boonMeta(id), cross=meta.class==='crosslink', minDepth=cross?crosslinkMinDepth(meta):DRAFT_TUNING.singularMinDepth;
  const plural=(count:number, word:string)=>`${count} ${word}${count===1?'':'s'}`, needs:string[]=[], other:string[]=[], short:CoreDivisionId[]=[];
  const divisions=[meta.division as CoreDivisionId,...(meta.partner&&meta.partner!=='logistics'?[meta.partner]:[])];
  const required=meta.resonant||meta.logisticsFollowup?RESONANCE_THRESHOLD:cross?CROSSLINK_THRESHOLD:SINGULAR_THRESHOLD;
  const missingCores=(state:BuildState, division:CoreDivisionId)=>Math.max(0,(cross?1:SINGULAR_CORES)-coreCount(state,division));
  const missingBoons=(state:BuildState, division:CoreDivisionId)=>Math.max(0,required-divisionCount(state,division)-missingCores(state,division));
  const missingLogistics=(state:BuildState)=>meta.partner==='logistics'?Math.max(0,LOGISTICS_LINK_THRESHOLD-logisticsCardCount(state)):0;
  const missingStatuses=(state:BuildState)=>(meta.status??[]).filter(group=>!group.some(status=>canApply(state,status,id)));
  const missingSlots=(state:BuildState)=>meta.logisticsFollowup?(meta.needs??[]).filter(key=>!holdsKey(state,key)):[];
  const deficit=(state:BuildState)=>divisions.reduce((sum,d)=>sum+missingCores(state,d)+missingBoons(state,d),0)+missingLogistics(state)+missingStatuses(state).length+missingSlots(state).length;
  let picks=deficit(build);
  for(const division of divisions){
    const cores=missingCores(build,division), boons=missingBoons(build,division);
    if(cores+boons)short.push(division);
    if(cores)needs.push(plural(cores,`${DIVISIONS[division].short} Core`)+((meta.resonant||meta.logisticsFollowup)&&!boons&&divisionCount(build,division)<RESONANCE_THRESHOLD?` for ${DIVISIONS[division].short} Resonance`: ''));
    if(boons)needs.push(`${plural(boons,`more ${DIVISIONS[division].short} boon`)}${meta.resonant||meta.logisticsFollowup?` for ${DIVISIONS[division].short} Resonance`:''}`);
  }
  if(meta.partner==='logistics'){
    const cards=Math.max(0,LOGISTICS_LINK_THRESHOLD-logisticsCardCount(build));
    if(cards)needs.push(LOGISTICS_LINK_THRESHOLD===1?'a Logistics card':plural(cards,'more Logistics card'));
  }
  if(depth<minDepth)other.push(`sector ${minDepth+1}`);
  for(const key of missingSlots(build))needs.push(`${withArticle(SLOT_NAMES[key.slice(5) as keyof typeof SLOT_NAMES])} ability`);
  for(const group of missingStatuses(build))needs.push(`a way to ${group.join(' or ')} enemies`);
  // A count is a promise about real Caches, so it is proven against the legal single acquisitions: the nearest result
  // sets the count, and "1 pick away" needs a pick that completes the recipe.
  let blocked='', unproven=false;
  if(picks&&!build.mutations.includes(id)){
    const nexts=availablePicks(build,depth), start=picks;
    let best=Infinity;
    for(const next of nexts){best=Math.min(best,deficit(next));if(!best)break;}
    if(best<start)picks=1+best;
    else{
      // Nothing on offer brings it nearer. The usual cause is a Core that cannot be swapped in: a swap is refused when a held card depends on the Core it would replace.
      const core=divisions.some(division=>missingCores(build,division)&&!nexts.some(next=>missingCores(next,division)<missingCores(build,division)));
      blocked=core?'blocked: cards you hold depend on every Core fitted':'blocked: no card on offer brings this nearer';
    }
    // Two picks away is exact when a legal pick leaves the recipe one proven pick away.
    if(!blocked&&picks===2&&!nexts.some(next=>deficit(next)<start&&availablePicks(next,depth).some(then=>!deficit(then)))){picks=3;unproven=true;}
  }
  // Only the proven distances are stated as exact: ready, one pick and two picks. Anything longer is an estimate,
  // because prerequisites, shared credit and Core swaps make the real route shorter or longer than the count of missing pieces.
  const approximate=!blocked&&(unproven||picks>=3);
  return {picks,approximate,blocked,needs,other,short,source:meta.division as CoreDivisionId};
}

function coreSwapModel(build: BuildState, offer: DraftOffer, depth: number) {
  const key=offer.replaces;
  if(offer.class!=='core'||!key)return;
  const id=abilityOfKey(key), ability=id?ABILITY_CATALOG[id]:undefined, mutation=key as MutationId;
  const name=ability?.name??fittedCardName(build,mutation);
  const keyCap=SLOT_KEYS[ability?.slot??'weapon'];
  const action=ability?playerFacingText(ability.summary):boonSummary(mutation,build);
  const oldStats=statLines(id?ABILITY_STATS[id]:BOON_STATS[mutation],potencyOfRank(rankOf(build,key)))
    .map(row=>`${row.label} ${format(row.value,row.unit)}`).join(' · ');
  const after=applyOffer(build,offer);
  // A legal offer preserves working boons. For the compact line, name augments
  // attached to this slot, rather than listing every unrelated card in the build.
  const slot=ability?.slot??'weapon';
  const carried=after.mutations.filter(id=>{
    const meta=boonMeta(id);
    return build.mutations.includes(id)&&
      (meta.needs?.includes(key)||meta.slot===slot&&(meta.class==='augment'||meta.class==='support'))&&
      [build,after].every(state=>!unmetRequirement(id,{...state,mutations:state.mutations.filter(held=>held!==id)}));
  }).map(id=>fittedCardName(build,id));
  const resonance=CORE_DIVISION_IDS.flatMap(division=>{
    const before=divisionCount(build,division), now=divisionCount(after,division);
    if(before===now)return [];
    const name=`${DIVISIONS[division].short} Resonance`;
    if((before>=RESONANCE_THRESHOLD)!==(now>=RESONANCE_THRESHOLD)){
      const mode=now>=RESONANCE_THRESHOLD?'on':'off';
      return [`${name} turns ${mode} (${before} → ${now} of ${RESONANCE_THRESHOLD}): ${DIVISIONS[division].resonance}`];
    }
    return [`${name} ${before} → ${now} of ${RESONANCE_THRESHOLD}`];
  });
  const recipes=capstoneIds.filter(id=>!build.mutations.includes(id)).flatMap(id=>{
    const was=capstoneChecklist(id,build,depth), next=capstoneChecklist(id,after,depth);
    const changes=was.flatMap((row,index)=>{
      const now=next[index];
      if(row.count&&now.count){
        const {label,held,required}=row.count;
        if(Math.min(held,required)===Math.min(now.count.held,required))return [];
        return [`${label} ${held} → ${now.count.held} of ${required}`];
      }
      return row.met===now.met?[]:[`${now.met?'Gains':'Loses'}: ${row.label}`];
    });
    const missing=was.filter(row=>!row.met).length, left=next.filter(row=>!row.met).length;
    // A recipe this pick makes ready, or stops being ready, leads; partial progress follows, nearest first.
    const flip:'ready'|'broken'|undefined=!missing===!left?undefined:left?'broken':'ready';
    return changes.length?[{name:MUTATION_CATALOG[id].name,changes,missing:left,flip}]:[];
  }).sort((a,b)=>Number(!a.flip)-Number(!b.flip)||Number(b.flip==='ready')-Number(a.flip==='ready')||a.missing-b.missing);
  return {name,keyCap,action,oldStats,carried,resonance,recipes};
}

const STATION_TOOL_HINTS = {
  gunnery:gunneryToolHint, 'flight-deck':flightDeckToolHint, fieldworks:fieldworksToolHint,
} satisfies Record<StationId,string>;

export const LATE_TOOL_NOTE = 'Works on its own. Too few Caches left for a recipe.';

export const STATION_GLYPHS = {
  gunnery:gunneryToolGlyph, 'flight-deck':flightDeckToolGlyph, fieldworks:fieldworksToolGlyph,
} satisfies Record<StationId,string>;

export function rewardCardModel(build: BuildState, offer: DraftOffer, depth: number, installBonus = false, source?: RewardSourceId | null, swapped?: readonly AbilityId[], stationEdition: StationEdition = STATION_CATALOG_EDITION, caches = Infinity) {
  const station=offer.station&&stationCard(offer.station);
  if(station){
    const definition=station.definition, linked=station.kind==='station-link';
    const owner=station.kind==='station-link'?stationForLink(station.definition):station.definition.source;
    const links=station.kind==='station-link'?[station.definition]:stationLinks(stationEdition).filter(link=>link.sources.some(source=>source===owner));
    const partner=station.kind==='station-link'&&station.definition.sources.find(id=>id!==owner);
    // A tool taken too late for any of its recipes is offered for what it does on its own: no checklist, no pairing hint.
    const tooLate=!linked&&!stationLinks(stationEdition).some(link=>stationForLink(link)===owner&&recipeInTime(build,link.id,caches));
    const checklists=tooLate?[]:links.map(link=>({name:link.name,afterPick:!linked,move:link.id==='return-round'&&linked?RETURN_ROUND_DETAILS:stationMove(link.id,build),rows:[...stationLinkChecklist(link.id,build,depth,linked?build.stationCards??[]:[...(build.stationCards??[]),definition.id])]})).sort((a,b)=>a.rows.filter(row=>!row.met).length-b.rows.filter(row=>!row.met).length).slice(0,1);
    const rows=definition.stats.map(row=>({label:row.label,value:row.unit==='deg'?`${row.value}°`:format(row.value,row.unit),previous:'',gain:''}));
    const fit=definition.id==='return-round' ? getCardHandling(build,'piercing-rounds') : undefined;
    const parent=fit ? handlingStatRows('piercing-rounds',fit,rankOf(build,'piercing-rounds')).map(row=>({...row,label:`${HANDLING['piercing-rounds'][fit].name} · ${row.label}`}))
      : definition.id==='bank-warrant' && getCardHandling(build,'ricochet-rounds')==='a'
        ? handlingStatRows('ricochet-rounds','a',rankOf(build,'ricochet-rounds')).map(row=>({...row,label:`Wall Bank · ${row.label}`})) : [];
    return {name:definition.name,description:stationMove(definition.id,build),summary:stationFace(definition.id,build),cost:'',swap:undefined,
      checklists,
      offSource:source!==owner&&source!==partner,fixed:true,ability:undefined,boon:undefined,
      icon:STATION_GLYPHS[owner],division:stationSource(owner),partner:partner?(isStationId(partner)?stationSource(partner):DIVISIONS[partner]):undefined,stationPartnerGlyph:partner&&isStationId(partner)?STATION_GLYPHS[partner]:undefined,
      className:linked?'Cross-link':'Station tool',rarity:RARITIES[0],slot:linked?'Combo':owner==='flight-deck'?'Dash + step':'Swap + hit',keyCap:'',rows:owner==='gunnery'||owner==='flight-deck'?[]:rows,inspectRows:[...parent,...rows],hints:linked?[]:tooLate?[{kind:'note',text:LATE_TOOL_NOTE}]:[{kind:'opens',text:STATION_TOOL_HINTS[owner]}]};
  }
  const abilityId=offer.ability??abilityOfKey(offer.target??offer.key);
  const boonId=offer.mutation??(!abilityId ? (offer.target??offer.key) as MutationId : undefined);
  const ability=abilityId?ABILITY_CATALOG[abilityId]:undefined, boon=boonId?MUTATION_CATALOG[boonId]:undefined;
  const stats=abilityId?ABILITY_STATS[abilityId]:boonId?BOON_STATS[boonId]:undefined;
  // Twin Glacier on an Ice Road build: its rows count runways and quote the spacing placement uses.
  const table=stats&&boonId==='twin-glacier'&&twinRunways(boonId,build)?stats.map(row=>row.key==='offset'?{...row,label:'offset from aim',base:TWIN_RUNWAY_OFFSET}:{...row,label:row.label.replace('wall','runway')}):stats;
  const current=offer.kind==='overclock'?rankOf(build,offer.target??offer.key):null;
  const next=current?{...current,level:current.level+1}:{tier:offer.tier,level:1};
  // A workshop-upgraded augment quotes the number the game uses, at this level and the next.
  const upgrade=boonId&&build.augmentUpgrades?.includes(boonId as AugmentId)?AUGMENT_UPGRADE_EFFECTS[boonId as AugmentId]:undefined;
  const lines=(potency:number)=>statLines(table,potency).map(line=>upgrade&&line.key===upgrade.key?{...line,value:upgrade.set??line.value*(upgrade.multiply??1)}:line);
  const previousStats=current?lines(potencyOfRank(current)):[];
  const fitted=current&&boonId&&isHandlingId(boonId)?getCardHandling(build,boonId):undefined;
  const inspectRows=fitted&&current&&boonId&&isHandlingId(boonId)?handlingStatRows(boonId,fitted,next,{form:fitted,rank:current}):table?lines(potencyOfRank(next)).map(row=>{
    const previous=current?previousStats.find(line=>line.key===row.key)?.value:undefined;
    return {label:row.label,value:format(row.value,row.unit),previous:previous===undefined||previous===row.value?'':format(previous,row.unit),
      gain:!current&&row.scaled?`${row.value>row.base?'+':'−'}${format(Math.abs(row.value-row.base),row.unit)} vs Standard`:''};
  }):!current&&ability?ability.stats.map(stat=>({label:stat.label,value:playerFacingStat(stat.label,stat.value),previous:'',gain:''})):[];
  // A Module card shows only numbers the next level really moves, and leads with the first of them.
  const rows=current&&(table||fitted)?inspectRows.filter(row=>row.previous):inspectRows;
  const gain=current&&rows[0]?`${rows[0].label[0].toUpperCase()}${rows[0].label.slice(1)} ${rows[0].previous} → ${rows[0].value}${rows.length>1?`, and ${rows.length-1} more ${rows.length>2?'stats':'stat'}`:''}.`:'';
  // Flashfire's headline needs burn. Until the build can ignite, its card leads with what the button does today and what burn adds.
  const stat=(label:string)=>inspectRows.find(row=>row.label===label)?.value;
  const unlit=!current&&abilityId==='flashfire'&&!canApply(build,'burn')&&stat('shove damage')&&stat('detonation damage')?`Shoves enemies that are not burning for ${stat('shove damage')}. Burning enemies detonate for ${stat('detonation damage')}: Thermal cards set them alight.`:'';
  // A conditional ability leads with what its button does on the first press; the number that needs a setup comes second.
  const order:readonly (readonly [string,string])[]|undefined=current?undefined:unlit?[['shove damage','shove now'],['detonation damage','after ignition']]:abilityId==='cryo-nova'?[['nova damage','nova damage'],['flash freeze','freezes for']]:undefined;
  const ledRows=order?[...order.flatMap(([label,shown])=>rows.filter(row=>row.label===label).map(row=>({...row,label:shown}))),...rows.filter(row=>!order.some(([label])=>label===row.label))]:rows;
  const plain=boonId?boonSummary(boonId,build):playerFacingText(ability?.summary??offer.key), summary=gain||unlit||plain;
  const description=table?.some(row=>row.scales)?plain:boonId?boonDescription(boonId,build):playerFacingText(ability?.description??plain);
  const hints=offerHints(build,offer,depth,installBonus,swapped);
  const swap=coreSwapModel(build,offer,depth);
  const inert=offer.kind==='boon'&&boonId?build.mutations.filter(id=>!inertWith(build,id)&&inertWith({...build,mutations:[...build.mutations,boonId]},id)):[];
  const cost=[offer.kind==='boon'?boon?.tradeoff:'',...inert.map(id=>`Disables ${fittedCardName(build,id)}.`)].filter(Boolean).join(' ');
  const capstones=capstoneIds.filter(id=>id===boonId||hints.some(hint=>hint.kind==='opens'&&hint.text.includes(`${boonMeta(id).partner?'Cross-link':'Singular'}: ${MUTATION_CATALOG[id].name}`)));
  const projected=capstones.some(id=>id!==boonId)?applyOffer(build,offer):build;
  const checklists=capstones.map(id=>({name:MUTATION_CATALOG[id].name,afterPick:id!==boonId,rows:capstoneChecklist(id,id===boonId?build:projected,depth)}));
  const offSource=!!source&&(source==='overclock'?offer.kind!=='overclock':offer.kind==='overclock'||(source!==offer.division&&source!==offer.partner));
  // A card none of whose numbers scale has no rarity to show: a pill reading Standard would promise an upgrade that cannot exist.
  const fixed=offer.kind!=='overclock'&&!scalable(offer);
  return {name:ability?.name??(boon?fittedCardName(build,boon.id):offer.key),description,summary,cost,swap,checklists,offSource,fixed,ability,boon,
    icon:ability?.id??(boon?boonIcon(boon):'loadout'),division:DIVISIONS[offer.division],partner:offer.partner?DIVISIONS[offer.partner]:undefined,
    className:boonId&&boonMeta(boonId).resonant?'Resonant Cross-link':classes[offer.class],rarity:RARITIES[offer.tier],slot:offer.slot==='passive'?(offer.class==='crosslink'?'Combo':'No key'):SLOT_NAMES[offer.slot],
    keyCap:offer.slot==='passive'?'':SLOT_KEYS[offer.slot],rows:ledRows,inspectRows,hints:hints.filter(hint=>!swap||!['replaces','resonance'].includes(hint.kind))};
}
