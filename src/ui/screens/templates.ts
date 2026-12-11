import { createBuild } from '../../game/roguelike/builds';
import {stationMove} from '../stations/gunnery';
import type {BuildState} from '../../game/roguelike/types';
import { isPayableStationCard, isStationId, STATION_CATALOG_EDITION, STATIONS, RETURN_ROUND_MOVES, stationForLink, stationLinks, stationSource, stationCard, type StationLinkId, type FollowUpStage } from '../../game/roguelike/stations';
import { stationSignalText, stationStock, stationLinkChecklist } from '../../game/roguelike/divisions';
import {formatDamage} from '../../game/formatDamage';
import {HANDLING, type ModuleDecision, type HandlingId, type HandlingForm} from '../../game/roguelike/handlingVariants';
import {FIELD_CAPSTONES, LIAISON_THRESHOLD, liaisonProgress, fieldCardId, fieldRecordTotals, type FieldRecord, type recordRunEnd} from '../fieldRecord';
import {applyOffer, openingDivision, recipeInTime, DRAFT_TUNING, lockoutModuleAvailable, overclockPreview, divisionSignalCapstones, partnerStationLink, signalStock, suppliesPart, swapBreaks, type DraftOffer} from '../../game/roguelike/cacheDraft';
import {abilityDivision, abilityKey, boonMeta, withArticle, CORE_DIVISION_IDS, CROSSLINK_IDS, logisticsCardCount, LOGISTICS_LINK_THRESHOLD, RESONANT_CROSSLINK_MIN_DEPTH, divisionCount, DIVISIONS, DIVISION_IDS, isNeutralAbility, kitOf, MAX_LEVEL, ownedWeaponCore, RARITIES, rankOf, requirementsMet, RESONANCE_THRESHOLD, rewardSource, resonant, SINGULAR_IDS, SLOT_NAMES, SLOT_KEYS, abilityOfKey, type RewardSourceId} from '../../game/roguelike/divisions';
import type {CoreDivisionId} from '../../game/roguelike/divisions';
import {studioImage} from '../studioArt';
import {WEAPONS, WEAPON_JOBS} from '../../game/combat/catalog';
import type {WeaponId} from '../../game/combat/types';
import type {MutationId} from "../../game/roguelike/types";
import {GUARDIAN_ROUTES,GUARDIAN_ROUTE_DEPTH,GUARDIAN_SUPPLY_DEPTH,GUARDIAN_SUPPLIES} from "../../game/roguelike/economy";
import {AUGMENT_UPGRADE_RULES,TRANSFORMATIVE_AUGMENT_PAIRS,type AugmentId} from '../../game/abilities/augmentCatalog';
import {getShopProjection} from '../shopProjection';
import {EARLY_LOCKER,SERVICE_IDS,SERVICE_CATALOG,serviceCost,serviceStock,availableAugmentUpgrades,fieldWorkshopDepth,fieldInfirmaryHealth,detourOffers} from '../../game/roguelike/economy';
import {escapeHtml,controlsScreen} from './initialTemplates';
export {escapeHtml,controlsScreen,titleScreen,systemScreen} from './initialTemplates';
export type {ContinueSummary} from './initialTemplates';
import type {DepthGame} from '../../DepthGame';
import {ABILITY_CATALOG, ABILITY_KEYS, ABILITY_SLOTS, RIG_CATALOG} from '../../game/abilities/catalog';
import {MUTATION_CATALOG, type MutationDefinition} from '../../game/roguelike/mutationCatalog';
import {buildAfterPick, laterCacheRooms, rerollCost} from '../../game/roguelike/expedition';
import {progressionFor} from '../../game/roguelike/progression';
import {generateRun, ROOM_KIND_LABELS, ROOM_REWARD_LABELS, runLength} from '../../game/roguelike/run';
import {ROOM_TEMPLATES} from '../../game/roguelike/roomTemplates';
import {contractFor, CONTRACT_ENDS} from '../../game/roguelike/contracts';
import {junctionConsequence, runHeader} from '../../game/roguelike/shipConditions';
import {routeVignette} from './routeVignettes';
import {storyRoomFor} from '../../game/roguelike/storyRooms';
import {getClosingLessons, fittedCardName, hazardCost, hazardReward, getDamageCredit, getSuitCredit, getWeaponInventory, getAbilities, getRunStats, getRoomOpening, getRouteThreat, getShipCondition} from '../gameAdapter';
import {icon} from '../icons';
import {boonIcon} from '../boonPresentation';
import {augmentUpgradeOutcome, boonDescription, boonSummary, capstoneChecklist, capstoneShortfall, offeredHandling, handlingStatRows, rewardCardModel, LATE_TOOL_NOTE} from '../boonBenefits';
import {divisionRewardArt} from '../rewardArt';
import {playerFacingText, formatDistance} from '../units';
import {unreadCards} from '../hud/unreadCards';
import {serviceArt} from './serviceArt';
import {abilityVignette, transformationPreview, supplyTransformation} from './abilityVignettes';
import {completionEnding, incomingDamageReport} from './damageReport';
import {pauseRoomRecords} from '../storyPresentation';
import {CORE_QUESTIONS, recipeQuestion, repeatFit, repeatMark} from '../repeatCore';
import type {AbilityId} from '../../game/abilities/contract';
import {marinePortrait} from './rigPortraits';

/** Text coming from snapshots or saved state must never become HTML. */

const tag = (text: string) => `<span class="eyebrow">${text}</span>`;
const arrow = () => icon('arrow', 'screen-arrow');
const total = (game: DepthGame) => runLength(game.expedition.run.version);
const serial = (value: number) => String(value).padStart(2, '0');
const augmentSlots: Record<string, 'dash'|'tactical'|'power'|'overdrive'> = {'reserve-thruster':'dash','slide-loader':'dash','impact-thruster':'dash','tactical-salvage':'tactical','blitz-reset':'tactical','gravity-anchor':'power','drive-dynamo':'overdrive',afterquake:'tactical','reinforced-bulwark':'power','spreading-nova':'tactical','twin-glacier':'power','scorched-fan':'tactical','napalm-triplet':'power','forked-overload':'tactical','twin-pylon':'power','siege-plow':'power','fault-line':'tactical','ice-road':'power','meltdown-core':'overdrive','pilgrim-pylon':'power','live-wire':'tactical'};
/** Changed-value readout mirrors catalog augment rules without altering mechanics. */
function hazardPieceName(piece:Pick<DraftOffer,'ability'|'mutation'>|undefined){return piece?.ability?ABILITY_CATALOG[piece.ability].name:piece?.mutation?MUTATION_CATALOG[piece.mutation].name:undefined;}
function hazardCacheLabel(game:DepthGame){
  const cost=game.activeHazard;
  return cost?`${hazardCost(cost,true,game.hazardLockAbility)} · ${hazardCacheReward(game)}`:hazardCacheReward(game);
}
function hazardCacheReward(game:DepthGame){
  if(game.activeHazardReward==='jam')return 'pick two: your pick deals a fresh Cache';
  if(game.activeHazardReward==='lockout'&&lockoutModuleAvailable(game.expedition.build,game.rewardOffers))return 'your pick is followed by a free Module level';
  const payout=game.expedition.run.hazardPayout??0;
  if(game.activeHazardReward==='swift')return payout?`restored ${Math.round(payout*10)/10} health and armor`:'suit already full';
  if(game.activeHazardReward==='misfire')return `paid ${payout} credits`;
  const source=game.rewardSource;
  const piece=game.activeHazardReward==='brood'&&source?hazardPieceName(game.hazardPiece(source,undefined,true)):undefined;
  return piece?`holds ${piece}`:hazardReward('hits');
}
function augmentTarget(mutation: MutationDefinition, kit: ReturnType<typeof kitOf>): string {
  const passive=mutation.id==='shard-harvest'?{glyph:'cryo',label:'FROZEN KILLS'}:mutation.id==='ember-relay'?{glyph:'pyro',label:'FIRE ZONES'}:null;
  if(passive)return `<span class="augment-target">${icon(passive.glyph)}<span>MODIFIES <b>${passive.label}</b></span></span>`;
  const slot=augmentSlots[mutation.id];
  if(!slot) return '';
  const selected=kit[slot], ability=selected?ABILITY_CATALOG[selected]:null;
  return `<span class="augment-target">${icon(ability?.id??'loadout')}<span>MODIFIES <b>${ability?.name??slot.toUpperCase()}</b></span><kbd>${ABILITY_KEYS[slot]}</kbd></span>`;
}

function contractPayout(game: DepthGame) {
  const run=game.expedition.run;
  if(!run.contract||!CONTRACT_ENDS.some(depth=>depth===game.node.depth))return '';
  const contract=contractFor(run.seed);
  const detail=run.contract.lastPayout?contract.reward:'Objective missed this act';
  return `<p class="panel-intro">${escapeHtml(contract.name)} · ${escapeHtml(detail)}</p>`;
}

const rarityPill = (tier: number) => `<span class="division-rarity" data-tier="${tier}" style="--rarity:${RARITIES[tier].color}">${RARITIES[tier].name}</span>`;
const levelPips = (level: number) => `<span class="build-level" aria-label="Level ${level}">${'●'.repeat(level)}${'○'.repeat(MAX_LEVEL-level)}</span>`;

const checklistRows = (rows: ReturnType<typeof capstoneChecklist>) => `<span class="capstone-checklist">${rows.map(row=>`<span data-met="${row.met}"><span aria-hidden="true">${row.met?'✓':'○'}</span><span class="sr-only">${row.met?'Met:':'Not met:'} </span>${escapeHtml(row.label)}</span>`).join('')}</span>`;

const DIVISION_GLYPHS: Readonly<Record<string,string>> = {breacher:'boon-Kinetic',cryo:'boon-Cryo',pyro:'pyro',arc:'arc',logistics:'boon-Recovery'};
/** A swap's recipe line names a recipe the pick makes ready, or stops being ready, before partial progress. */
const recipeHeadline=(recipe:{name:string;flip?:'ready'|'broken'})=>recipe.flip==='ready'?`${recipe.name} ready`:recipe.flip==='broken'?`${recipe.name} no longer ready`:recipe.name;

function recipeNext(id: StationLinkId, build: BuildState, depth: number, offered?: string) {
  const link=stationLinks(STATION_CATALOG_EDITION).find(link=>link.id===id)!;
  const station=STATIONS[stationForLink(link)].name;
  const missing=stationLinkChecklist(id,build,depth).find(row=>!row.met);
  if(!missing&&offered!==undefined)return offered||'Ready. No offered Cache names this recipe.';
  if(!missing)return `Ready. Look for a ${station} signal naming ${link.name}.`;
  if(missing.label.startsWith('Sector '))return `Reach ${missing.label.toLowerCase()}.`;
  if(missing.label==='Return Pad')return 'Take Return Pad from a Flight Deck Cache.';
  if(missing.label==='Spotter Sight')return 'Take Spotter Sight from a Gunnery Cache.';
  if(missing.label==='Bank Shot fitted with Wall Bank')return build.mutations.includes('ricochet-rounds')
    ? 'Refit Bank Shot to Wall Bank. Look for a Module that refits Bank Shot.'
    : 'Take Bank Shot from an Ordnance Cache and fit Wall Bank.';
  const source=link.sources[1];
  return `${missing.label}. Look for ${withArticle(rewardSource(source).name)}.`;
}
const pinRecipeButton=(id:StationLinkId,name:string,active:boolean)=>`<button class="quiet" data-recipe-pin="${id}" aria-pressed="${active}">${active?'Unpin':'Pin'} ${name}</button>`;
const pinnedMark=(logistics:boolean)=>`<span class="pinned-recipe-mark" data-logistics="${logistics}">Pinned recipe</span>`;
const repeatMarkHtml=(label:string,kind:'goal'|'step')=>`<span class="repeat-mark" data-repeat-mark="${kind}">${escapeHtml(label)}</span>`;
type NextStep = Readonly<{link:StationLinkId;stage:FollowUpStage}>;
const linkName=(id:StationLinkId)=>stationCard(id)!.definition.name;
const toolOf=(id:StationLinkId)=>STATIONS[stationForLink(stationLinks(STATION_CATALOG_EDITION).find(link=>link.id===id)!)].tool;
/** The other half a link still lacks, as the checklist names it. */
const missingPart=(id:StationLinkId,build:BuildState)=>stationLinkChecklist(id,build,Infinity,[...(build.stationCards??[]),toolOf(id)]).find(row=>!row.met)?.label??'missing part';
const partPhrase=(part:string)=>part==='Bank Shot fitted with Wall Bank'?'Bank Shot, to fit with Wall Bank,':part==='Piercing Rounds'?part:`the ${part}`;
/** Where a recipe's tool comes from. Station signals are drawn by chance, so nothing here promises one. */
function stationChance(id:StationLinkId){
  const station=stationForLink(stationLinks(STATION_CATALOG_EDITION).find(link=>link.id===id)!);
  return `${STATIONS[station].name} signals, which appear by chance from sector ${STATIONS[station].minimumDepth+1}`;
}
type PartPreview = NonNullable<ReturnType<DepthGame['partPreview']>>;
/** The slot a replacement takes, as a player says it: "weapon", "dash", "Tactical". */
function replacedSlot(key:string){
  const ability=abilityOfKey(key), slot=ability?ABILITY_CATALOG[ability].slot:'weapon';
  return slot==='weapon'||slot==='dash'?slot:SLOT_NAMES[slot];
}
/** What taking the named part does to the kit, in one sentence. */
function tradeNotice({offer,build,depth}:PartPreview):string{
  const {swap}=rewardCardModel(build,offer,depth);
  if(swap)return `It replaces your ${swap.name} ${replacedSlot(offer.replaces!)} (${swap.keyCap}).`;
  const dash=offer.kind==='ability'&&offer.slot==='dash'&&isNeutralAbility(kitOf(build).dash);
  return dash?'It upgrades your starting dash. Your cards stay.':'It replaces nothing you hold.';
}
/** A named supplier that takes a slot in use, as one trade: what leaves, what arrives and why. Null when nothing leaves. */
function partTrade(build:BuildState,offer:DraftOffer,link:StationLinkId,depth:number){
  const model=rewardCardModel(build,offer,depth);
  if(!model.swap)return null;
  const part=missingPart(link,build), handling=offeredHandling(build,offer);
  const why=part==='Bank Shot fitted with Wall Bank'?`Wall Bank for ${linkName(link)}`:part==='Piercing Rounds'?`needed for ${linkName(link)}`:`${part.split(' ').pop()} for ${linkName(link)}`;
  return {out:model.swap.name,key:model.swap.keyCap,action:model.swap.action,in:model.name,incoming:handling?HANDLING[handling].choose:model.summary,
    sentence:`Trade ${model.swap.name} (${model.swap.keyCap}) for ${model.name}: ${why}.`};
}
type PartTrade = NonNullable<ReturnType<typeof partTrade>>;
/** Outgoing and incoming actions side by side. The card names both halves; the banner's sentence already has. */
const tradeSides=(trade:PartTrade,named:boolean,id='')=>`<span class="trade-sides"${id?` id="${id}"`:''}><span data-trade="out"><b>${escapeHtml(named?`Out: ${trade.out} (${trade.key})`:'You give up')}</b> ${escapeHtml(trade.action)}</span><span data-trade="in"><b>${escapeHtml(named?`In: ${trade.in}`:'You get')}</b> ${escapeHtml(trade.incoming)}</span></span>`;
/** The banner on the one signal that carries a follow-up: what it completes, what is inside, and that it will not repeat. */
function followUpBanner(followUp:NonNullable<ReturnType<DepthGame['followUp']>>,build:BuildState,repeated?:StationLinkId,preview?:PartPreview|null){
  const {link,stage,pinned}=followUp, name=linkName(link), tool=stationCard(toolOf(link))!.definition.name;
  const held=!!build.stationCards?.includes(toolOf(link));
  const yours=link===repeated?'Repeat:':'pinned';
  const title=stage==='tool'?`Start your ${yours} ${name}`:pinned?`${stage==='link'?'Finish':'Next step for'} your ${yours} ${name}`:stage==='link'?`Finish your ${tool}: ${name}`:`Next step for your ${tool}: ${name}`;
  const needs=held?`your ${tool} needs`:'it needs', part=missingPart(link,build);
  const card=stage==='part'&&preview?rewardCardModel(preview.build,preview.offer,preview.depth).name:'';
  const holds=stage==='link'?`This Cache holds ${name}.`:stage==='tool'?`This Cache holds ${tool}.`
    :!card?`This Cache holds ${partPhrase(part)} ${needs}.`
    :part==='Bank Shot fitted with Wall Bank'?`This Cache holds ${card}. Fit it with Wall Bank for your ${tool}.`
    :part===card?`This Cache holds ${card}, which ${needs}.`:`This Cache holds ${card}: the ${part} ${needs}.`;
  const trade=card?`<span class="follow-up-trade" data-follow-up-trade="${preview!.offer.replaces?'swap':'free'}">${escapeHtml(tradeNotice(preview!))}</span>`:'';
  return `<span class="follow-up" data-follow-up="${stage}" data-follow-up-link="${link}"><b>${escapeHtml(title)}</b><span>${escapeHtml(holds)}${stage==='tool'?'':' Offered once.'}</span>${trade}</span>`;
}
/** A carried Core Repeat leads every Cache, signal screen and the loadout until a Cache that shows the Core is resolved. */
function repeatCorePanel(core:AbilityId,build:BuildState,spread:readonly DraftOffer[],signals:readonly RewardSourceId[],starting:boolean):string{
  const ability=ABILITY_CATALOG[core],division=ability.rig as CoreDivisionId,short=DIVISIONS[division].short;
  const index=spread.findIndex(offer=>offer.key===abilityKey(core)),signal=signals.indexOf(division);
  const equipped=kitOf(build).tactical;
  // The dealer withholds a swap that would switch off a held card, so say that instead of promising a Cache.
  const blocked=equipped&&equipped!==core?swapBreaks(build,{...build,kit:{...kitOf(build),tactical:core}}):[];
  const where=index>=0?`Take ${escapeHtml(ability.name)} from this Cache. <kbd>${index+1}</kbd> Passing it up ends this Repeat.`
    :equipped===core?'Yours after this pick.'
    :escapeHtml(blocked.length?`Your build cannot swap it in: ${blocked.map(id=>stationCard(id)?.definition.name??MUTATION_CATALOG[id as MutationId].name).join(', ')} needs ${ABILITY_CATALOG[equipped!].name}.`
      :signal>=0?`The ${short} signal may offer it.`
      :signals.length?`Neither signal is ${short}. A later ${short} Cache may offer it.`
      :spread.length?`Not in this ${starting?'Starting ':''}Cache. A later ${short} Cache may offer it.`
      :`A ${short} Cache may offer it.`)+(signal>=0&&!blocked.length?` <kbd>${signal+1}</kbd>`:'');
  return `<aside class="recipe-pursuit repeat-core" data-repeat-goal data-pin-offered="${index>=0}"><b>Your Repeat · ${escapeHtml(ability.name)}</b><p data-repeat-question>${escapeHtml(CORE_QUESTIONS[core]??'')}</p><p>${where}</p></aside>`;
}
/** The next thing a carried recipe Repeat needs from what is on screen: its link, its tool, then its missing part. */
function repeatNext(game:DepthGame,goal:StationLinkId,build:BuildState,depth:number,spread:readonly DraftOffer[],offered?:string):{next:string;index:number;sides?:string}{
  const tool=toolOf(goal);
  const take=(index:number,after:string)=>({index,next:`Take ${escapeHtml(rewardCardModel(build,spread[index],depth).name)} from this Cache. <kbd>${index+1}</kbd> ${after}`});
  const own=spread.findIndex(offer=>offer.station===goal);
  if(own>=0)return take(own,'Passing it up ends this Repeat.');
  const start=build.stationCards?.includes(tool)?-1:spread.findIndex(offer=>offer.station===tool);
  if(start>=0)return take(start,'');
  const part=spread.findIndex(offer=>suppliesPart(build,offer,goal,depth));
  if(part>=0){
    const subject=offeredHandling(build,spread[part]),fit=repeatFit(game,subject);
    const fitted=fit&&subject?`Fit ${HANDLING[subject][fit].name}.`:'';
    const trade=partTrade(build,spread[part],goal,depth);
    if(trade)return {index:part,next:`${escapeHtml(trade.sentence)} <kbd>${part+1}</kbd>${fitted?` ${escapeHtml(fitted)}`:''}`,sides:tradeSides(trade,false)};
    return take(part,escapeHtml(fitted||`It supplies ${partPhrase(missingPart(goal,build)).replace(/,$/,'')}.`));
  }
  return {index:-1,next:escapeHtml(recipeNext(goal,build,depth,offered))};
}
function recipePursuit(game:DepthGame,build:BuildState,depth:number,offered?:(id:StationLinkId)=>string,spread:readonly DraftOffer[]=[],step?:NextStep,signals:readonly RewardSourceId[]=[]){
  if(game.expedition.run.version!==3)return '';
  if(game.repeatCore)return repeatCorePanel(game.repeatCore,build,spread,signals,game.expedition.run.phase==='starting-boon');
  const pin=game.expedition.run.recipePin;
  // A carried Repeat keeps the panel on its recipe, even when another recipe is closer or has a follow-up.
  const repeated=game.repeatRecipe;
  const caches=1+laterCacheRooms(game.expedition.run,depth);
  // The pin explanation belongs where a reward is being chosen; the paused Loadout stays a map.
  const choosing=!!offered||spread.length>0;
  const inTime=(id:string)=>recipeInTime(build,id as StationLinkId,caches);
  const padIndex=inTime('cold-crossing')?spread.findIndex(offer=>offer.station==='return-pad'):-1;
  const recipes=stationLinks(STATION_CATALOG_EDITION).filter(link=>link.id===repeated||!build.stationCards?.includes(link.id))
    .filter(link=>link.id===pin||link.id===repeated||inTime(link.id)||spread.some(offer=>offer.station===link.id))
    .map(link=>({link,missing:stationLinkChecklist(link.id,build,depth).filter(row=>!row.met).length}))
    .sort((a,b)=>a.link.id===pin?-1:b.link.id===pin?1:a.missing-b.missing)
    .filter(({link,missing})=>link.id===pin||link.id===step?.link||missing<=2||link.id==='cold-crossing'&&padIndex>=0);
  if(!recipes.length)return '';
  const choose=`<details><summary>Choose recipe</summary>${recipes.filter(({link})=>!build.stationCards?.includes(link.id)).map(({link:item})=>pinRecipeButton(item.id as StationLinkId,item.name,pin===item.id)).join('')}</details>`;
  if(repeated){
    const held=build.stationCards?.includes(repeated);
    const over=!held&&!inTime(repeated)&&!spread.some(offer=>offer.station===repeated);
    const {next,index,sides=''}:ReturnType<typeof repeatNext>=held?{next:'Yours after this pick.',index:-1}:over?{next:outOfTime(repeated),index:-1}:repeatNext(game,repeated,build,depth,spread,offered?.(repeated));
    const fit=game.repeatReturnFit??build.handlingVariants?.['piercing-rounds'];
    const note=choosing&&!held&&!over&&index<0&&!offered?.(repeated)?pinNote(game,repeated,build):'';
    return `<aside class="recipe-pursuit" data-repeat-goal data-pin-offered="${index>=0}"${step?.link===repeated?' data-next-step':''}><b>Your Repeat · ${linkName(repeated)}</b><p data-repeat-question>${escapeHtml(recipeQuestion(repeated,fit))}</p><p>${next}</p>${sides}${note}${held?'':choose}</aside>`;
  }
  // The follow-up the player is acting on leads, then a pin; otherwise prefer a recipe this very spread offers, so the panel never sends the player past it.
  const {link}=recipes.find(({link:item})=>item.id===step?.link)??(recipes[0].link.id===pin?recipes[0]:recipes.find(({link:item})=>spread.some(offer=>offer.station===item.id))??recipes.find(({link:item})=>item.id==='cold-crossing'&&padIndex>=0)??recipes[0]);
  const supplier=step?.stage==='part'&&step.link===link.id?spread.findIndex(offer=>suppliesPart(build,offer,link.id as StationLinkId,depth)):-1;
  const index=supplier>=0?supplier:spread.findIndex(offer=>offer.station===link.id);
  // On the signal screen the missing part can be one click away: say which signal holds it.
  const promised=supplier<0&&step?.stage==='part'&&step.link===link.id?offered?.(link.id as StationLinkId):undefined;
  const trade=supplier>=0?partTrade(build,spread[supplier],link.id as StationLinkId,depth):null;
  const over=index<0&&!inTime(link.id);
  const next=promised?escapeHtml(promised):trade?`${escapeHtml(trade.sentence)} <kbd>${supplier+1}</kbd>`
    :supplier>=0?`Take ${escapeHtml(rewardCardModel(build,spread[supplier],depth).name)} from this Cache. <kbd>${supplier+1}</kbd> It supplies ${escapeHtml(partPhrase(missingPart(link.id as StationLinkId,build)).replace(/,$/,''))}.`
    :over?outOfTime(link.id as StationLinkId)
    :link.id==='cold-crossing'&&padIndex>=0?`Take Return Pad from this Cache. <kbd>${padIndex+1}</kbd>`:index>=0?`Take ${escapeHtml(link.name)} from this Cache. <kbd>${index+1}</kbd>`:escapeHtml(recipeNext(link.id as StationLinkId,build,depth,offered?.(link.id as StationLinkId)));
  // A pinned Cold Crossing opens its run on the question, including saves made before a Repeat was saved on its own.
  const asked=game.expedition.run.phase==='starting-boon'&&pin===link.id&&link.id==='cold-crossing'?`<p data-repeat-question>${recipeQuestion('cold-crossing')}</p>`:'';
  const note=choosing&&pin===link.id&&!over&&index<0&&supplier<0&&padIndex<0&&!offered?.(link.id as StationLinkId)?pinNote(game,link.id as StationLinkId,build):'';
  return `<aside class="recipe-pursuit" data-pin-offered="${index>=0}"${step?.link===link.id?' data-next-step':''}><b>${step?.link===link.id?'Your next step':pin===link.id?'Pinned recipe':'Recipe to pursue'} · ${link.name}</b>${asked}<p>${next}</p>${!promised&&trade?tradeSides(trade,false):''}${note}${choose}</aside>`;
}
const outOfTime=(id:StationLinkId)=>`Too few Caches left to finish ${linkName(id)} this run.`;
/** What a pin does and does not do, and where the pinned recipe's next piece can honestly come from. */
function pinNote(game:DepthGame,id:StationLinkId,build:BuildState):string{
  if(build.rig)return '';
  const {run}=game.expedition, link=stationLinks(STATION_CATALOG_EDITION).find(link=>link.id===id)!;
  const tool=toolOf(id), toolName=stationCard(tool)!.definition.name;
  const stage=!build.stationCards?.includes(tool)?'tool':stationLinkChecklist(id,build,Infinity).some(row=>!row.met)?'part':'link';
  const where=stage==='tool'?`${toolName} comes from ${stationChance(id)}.`
    :run.followUps?.[`${id}:${stage}`]===undefined?`A later signal names ${stage==='part'?'the missing part':link.name} once.`
      :`The named offer has passed; a Cache can still draw ${stage==='part'?'the part':link.name} by chance.`;
  return `<p class="pin-note" data-pin-note>A pin marks this recipe but adds no signal. ${escapeHtml(where)}</p>`;
}

const uncapitalised = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
type DebriefChoice = Readonly<{link:ReturnType<typeof stationLinks>[number];held?:boolean;fired:number;priority:number}>;
/** The Return Round fit to carry: the one that paid. A paid Original cannot be dealt again, so it names a form that can. */
function carriedFit(game: DepthGame, item: DebriefChoice): 'a'|'b'|undefined {
  if(item.link.id!=='return-round')return undefined;
  const {build}=game.expedition,paid=item.fired?game.returnRoundOutcomeForm:undefined;
  if(paid==='a'||paid==='b')return paid;
  const fitted=build.handlingVariants?.['piercing-rounds'];
  if(fitted==='a'||fitted==='b')return fitted;
  return paid==='original'||item.held||build.mutations.includes('piercing-rounds')?'a':game.repeatReturnFit;
}
/** The one question an ending asks about a link, from what actually happened to it. */
/** A saved outcome as part of a sentence: "Rebounded into mark" reads "rebounded into the mark". */
const said=(outcome: string)=>uncapitalised(outcome).replace(/into (mark|rear target)$/,'into the $1');
function linkQuestion(game: DepthGame, item: DebriefChoice): string {
  const id=item.link.id as StationLinkId,fit=carriedFit(game,item);
  if(!item.fired)return `${item.held?'You held it but it never fired.':'You never got it.'} ${recipeQuestion(id,fit)}`;
  const last=game.protocolOutcome(id);
  if(id==='cold-crossing'&&last){
    const caught=(last.match(/\d+/g)??[]).reduce((sum,count)=>sum+Number(count),0);
    return `Your pad ${uncapitalised(last.replace(' in lane','').replace(', ',' and '))}. ${caught<2?'Can you catch two?':'Can you do it again?'}`;
  }
  if(id==='return-round'&&game.returnRoundOutcomeForm==='original'&&last)
    return `Your Original shot ${said(last)}. Original is no longer dealt. ${recipeQuestion(id,fit)}`;
  return `${last?`Last time, ${said(last)}. `:''}${recipeQuestion(id,fit,true)}`;
}
const nextButton=(value:string,label:string,repeat:boolean,asks=false,fit?:string)=>`<button class="quiet" data-recipe-pin="${value}" data-recipe-next${repeat?' data-repeat':''}${fit?` data-return-fit="${fit}"`:''}${asks?' aria-describedby="repeat-ask"':''} aria-pressed="false">${escapeHtml(label)}</button>`;
/** Short buttons beside the facts; the question gets the full width below them, so a long one never grows the buttons. */
function debriefAside({title,paid,fact,next,buttons,ask,unfinished=false}:{title:string;paid:boolean;fact:string;next:string;buttons:string;ask?:string;unfinished?:boolean}): string {
  return `<aside class="recipe-pursuit debrief-recipe" data-unfinished="${unfinished}"><div><b>${escapeHtml(title)}</b><p${paid?' data-paid-result':''}><strong>This expedition</strong> · ${escapeHtml(fact)}</p><p><strong>Next expedition</strong> · ${escapeHtml(next)}</p></div><div class="debrief-recipe-actions">${buttons}</div>${ask?`<p class="debrief-repeat-ask" id="repeat-ask" data-repeat-ask>${escapeHtml(ask)}</p>`:''}</aside>`;
}
const chanceLine=(id:StationLinkId)=>`It comes from ${stationChance(id)}.`;
/** A repeated Core is dealt into the next Starting Cache. A preset retry has none, so it waits for a later Cache. */
function coreNext(game:DepthGame,core:AbilityId):string{
  const name=ABILITY_CATALOG[core].name, preset=game.status==='dead'&&game.expedition.build.rig;
  return !preset&&openingDivision(core)?`Repeat puts ${name} in your next Starting Cache.`:`Take ${name} when a Cache offers it.`;
}
/** With no link to repeat, the ending asks about whatever the player actually made work: the pad, else the active Core. */
function repeatEarned(game: DepthGame, other: StationLinkId, otherName: string): string {
  const {build}=game.expedition;
  const staggered=build.stationCards?.includes('return-pad')?game.protocolOutcome('return-pad'):undefined;
  if(staggered){
    const did=uncapitalised(staggered.replace(' on return',''));
    return debriefAside({title:'Return Pad',paid:true,fact:`Your pad ${did}.`,next:`Take Return Pad from a Flight Deck Cache. ${chanceLine('cold-crossing')}`,
      buttons:nextButton('cold-crossing','Repeat Return Pad',true,true),ask:'Can you chill them first, so the same step fires Cold Crossing?'});
  }
  const core=kitOf(build).tactical, question=core&&CORE_QUESTIONS[core];
  const dealt=core?game.stats.damageByCard?.[`ability:${core}`]??0:0;
  if(!core||!question||dealt<=0)return '';
  const name=ABILITY_CATALOG[core].name;
  return debriefAside({title:name,paid:true,fact:`Your Q dealt ${formatDamage(dealt)} damage.`,next:coreNext(game,core),
    buttons:nextButton(`core:${core}`,`Repeat ${name}`,true,true)+nextButton(other,`Pin ${otherName} instead`,false),ask:question});
}

function debriefRecipe(game: DepthGame, shown: ReadonlySet<StationLinkId>) {
  const {run,build}=game.expedition;
  if(run.version!==3)return '';
  const choices=stationLinks(STATION_CATALOG_EDITION).map(link=>{
    const held=build.stationCards?.includes(link.id);
    const fired=game.combat.protocolTriggers[link.id]??0;
    const missing=stationLinkChecklist(link.id,build,game.node.depth).filter(row=>!row.met);
    return {link,held,fired,missing,priority:link.id===run.recipePin&&!fired?0:held&&fired?1:held?2:shown.has(link.id)?3:4};
  }).sort((a,b)=>a.priority-b.priority||b.fired-a.fired||a.missing.length-b.missing.length);
  const choice=choices[0];
  if(!choice)return '';
  const {link,held,fired,missing}=choice;
  const repeat = (item: DebriefChoice, asks: boolean) => item.priority>=3
    ? nextButton(item.link.id,item.priority===3?`Pin ${item.link.name}`:'Pin for next expedition',false)
    : nextButton(item.link.id,`Repeat ${item.link.name}`,true,asks,carriedFit(game,item));
  // A preset retry has no kit for station signals; the choice waits for a new expedition.
  const wait = build.rig&&game.status==='dead' ? ' Choose New expedition to chase it: a preset retry cannot draw it.' : '';
  // A Core Repeat that no Cache ever answered is still the player's question.
  const core=game.repeatCore;
  if(core&&kitOf(build).tactical!==core){
    const name=ABILITY_CATALOG[core].name, paid=choices.find(item=>item.held&&item.fired);
    return debriefAside({title:name,paid:false,unfinished:true,fact:'No Cache offered it.',next:coreNext(game,core),
      buttons:nextButton(`core:${core}`,`Repeat ${name}`,true,true)+(paid?repeat(paid,false):''),ask:CORE_QUESTIONS[core]});
  }
  // Nothing pinned is waiting and no link is held: lead with what this run did make work.
  if(choice.priority>=3&&!build.rig){
    const earned=repeatEarned(game,link.id,link.name);
    if(earned)return earned;
  }
  const used=choice.priority===0?choices.find(item=>item.priority===1):undefined;
  const last = getClosingLessons(game).some(lesson=>lesson.id===link.id) ? undefined : game.protocolOutcome(link.id);
  const result = last ? ` · ${last} · ${lastStationMove(game,link.id,build)}` : '';
  const fresh=createBuild(game.status==='dead'?build.rig:undefined);
  const needsTool=!fresh.rig&&stationLinkChecklist(link.id,fresh,0).some(row=>!row.met&&row.label===stationCard(toolOf(link.id as StationLinkId))!.definition.name);
  const progress=held?(fired?`Used ${fired} time${fired===1?'':'s'}${result}.`:'Held, never used.')
    :shown.has(link.id)?'Offered, not taken.':missing.length?`Missing ${missing.map(row=>row.label.replace(/^Needs /,'')).join(', ')}.`:'Ready, not claimed.';
  return debriefAside({title:`${choice.priority===0?'Pinned recipe · ':''}${link.name}`,paid:!!last,unfinished:choice.priority===0,fact:progress,
    next:`${recipeNext(link.id as StationLinkId,fresh,0)}${needsTool?` ${chanceLine(link.id as StationLinkId)}`:''}${wait}`,
    buttons:repeat(choice,true)+(used?repeat(used,false):''),ask:choice.priority<3?linkQuestion(game,choice):undefined});
}

/** Cards an older version issued that can no longer fire. They stay on the build as earned history. */
const dormantCards = (build: DepthGame['expedition']['build']) =>
  (build.stationCards ?? []).filter(id => !isPayableStationCard(id)).map(id => stationCard(id)!.definition.name);
const times = (count: number) => `${count} time${count===1?'':'s'}`;

/** What the pad did: it sets up Cold Crossing even on a step where its own stagger has no one left to catch. */
function returnPadRole(game: DepthGame): string {
  const own=game.combat.protocolTriggers['return-pad']??0, crossed=game.combat.protocolTriggers['cold-crossing']??0;
  const last=game.protocolOutcome('return-pad');
  const stagger=own?`Its own stagger fired ${times(own)}${last?`, last: ${last}`:''}`:'';
  if(crossed)return `Set up Cold Crossing ${times(crossed)} · ${stagger||'Its own stagger did not fire'}`;
  return stagger||'Held but not used';
}

function lastStationMove(game: DepthGame, id: StationLinkId, build: BuildState): string {
  return id === 'return-round' && game.returnRoundOutcomeForm ? RETURN_ROUND_MOVES[game.returnRoundOutcomeForm]
    : stationMove(id,build).replace(/\.$/,'');
}

export function draftScreen(game: DepthGame, installed?: DraftOffer, fieldRecord?: FieldRecord): string {
  const offers=game.rewardOffers, {build,run}=game.expedition, credits=game.combat.snapshot.credits;
  const starting=run.phase==='starting-boon', guardian=game.node.reward==='rare-upgrade', source=game.rewardSource;
  const division=source&&source!=='overclock'&&!isStationId(source)?DIVISIONS[source]:null;
  // A Division that can no longer fill its own Cache says so: the spread is shared with other sources.
  const shared=!starting&&!guardian&&!!division&&source!=='logistics'&&offers.length>0&&offers.filter(offer=>offer.kind!=='overclock'&&(offer.division===source||offer.partner===source)).length<2;
  const sourceName=starting?'Starting Cache':guardian?'Guardian Cache':shared?'Shared Cache':source?rewardSource(source).name:'Division Cache';
  const lines=division?.lines[game.combat.snapshot.health<game.combat.mutationResources().maxHealth*.35?'low':offers.some(offer=>offer.class==='crosslink')?'synergy':guardian||offers.some(offer=>offer.class==='singular')?'guardian':'greet'];
  const line=lines?.[((run.seed^Math.imul(game.node.depth+1,0x9e3779b9))>>>0)%lines.length];
  const cost=rerollCost(game.expedition), exhausted=(run.draftRoll??0)>=2, salvage=offers.length?game.salvageValue:0;
  // An older version could reserve or issue a card that never fires. Say so where something else can be chosen.
  const reserved=isStationId(source)&&run.signal?.stationKey&&!isPayableStationCard(run.signal.stationKey)?stationCard(run.signal.stationKey)?.definition.name:undefined;
  const held=dormantCards(build);
  const noReroll=run.version===1||exhausted||credits<cost;
  const owed=!held.length?'':game.rerollOwed?'Your free rerolls are full, so one more is added when you use one.'
    :!run.rerollTokens?'':!noReroll&&offers.length?'You have a free reroll to use here.':'This Cache cannot be rerolled, so your free reroll carries to another Cache.';
  const dormant=reserved?`${reserved} cannot fire in this version. This Cache offers another card in its place.`
    :owed?`${held.join(' and ')} cannot fire in this version. ${owed}`:'';
  const step=game.cacheStep??undefined;
  const partCard=step?.stage==='part'?offers.findIndex(offer=>offer.key===step.card):-1;
  const caches=1+laterCacheRooms(run,game.node.depth);
  // The card the pursuit panel names as the missing part: the follow-up's reservation, else a Repeat's supplier.
  const tradeFor=(offer:DraftOffer,index:number)=>{
    const link=index===partCard?step!.link:partCard<0&&game.repeatRecipe&&!offers.some(item=>item.station===game.repeatRecipe)&&suppliesPart(build,offer,game.repeatRecipe,game.node.depth)?game.repeatRecipe:undefined;
    return link?{link,trade:partTrade(build,offer,link,game.node.depth)}:undefined;
  };
  const card=(offer: DraftOffer,index: number)=>{
    const m=rewardCardModel(build,offer,game.node.depth,run.version===3&&!starting&&!run.bonusDraft&&game.activeHazardReward!=='jam'&&game.activeHazardReward!=='lockout',starting?null:source,run.swapped,run.signal?.stationEdition,caches);
    const statRow=(row: typeof m.rows[number])=>`<span class="division-stat" data-scaled="${!!(row.gain||row.previous)}"><span>${escapeHtml(row.label)}</span><strong>${row.previous?`${escapeHtml(row.previous)} → `:''}${escapeHtml(row.value)}</strong>${row.gain?`<small>${escapeHtml(row.gain)}</small>`:''}</span>`;
    const claimedId=fieldCardId(offer), fresh=!!(fieldRecord?.runs&&claimedId&&!fieldRecord.taken.includes(claimedId));
    const capstone=offer.class==='crosslink'||offer.class==='singular';
    const named=tradeFor(offer,index), trade=named?.trade??undefined;
    const offerLabel=trade?`Trade for ${linkName(named!.link)}`:index===partCard?`For ${linkName(step!.link)}`:offer.station&&isStationId(source)?'Guaranteed':m.offSource?'Also on offer':'';
    const swap=m.swap;
    const repeated=repeatMark(game,offer);
    const handling=offeredHandling(build,offer), module=game.moduleHandling(offer.key);
    const amplifier=module&&MUTATION_CATALOG[module.amplifier].name, target=m.ability?.name??m.boon?.name??m.name;
    const moduleLine=!module?'':module.kind==='exchange'?`Level ${target}, or take ${amplifier} instead`:
      module.levelsAmplifier?(module.canKeep?`Keep or switch ${module.current?HANDLING[module.amplifier][module.current].name:'Original'}`:
        module.current?`Switch to ${HANDLING[module.amplifier][module.current==='a'?'b':'a'].name}`:'Switch from Original'):
      `Level ${target} · Keep or switch ${amplifier}`;
    const out=swap?`<b>Out: ${escapeHtml(swap.name)} (${escapeHtml(swap.keyCap)})</b> · ${escapeHtml(swap.action)}`:'';
    const carry=swap?.carried.length?`<span><b>Keeps working:</b> ${escapeHtml(swap.carried.join(', '))}</span>`:'';
    const changes=swap?.resonance.length?`<span>${escapeHtml(swap.resonance.join(' · '))}</span>`:'';

    return `<button class="choice-card" data-mutation="${offer.key}"${repeated?` data-repeat-card="${repeated.kind}"`:''} data-class="${offer.class}" data-division="${offer.division}" data-tier="${offer.tier}" data-slot="${offer.slot}" aria-describedby="benefit-${index}${m.cost?` cost-${index}`:""}${swap&&(!trade||carry||changes||swap.recipes.length)?` swap-${index}`:""}" style="--division:${m.division.color};--partner:${m.partner?.color??m.division.color};--rarity:${m.rarity.color};--deal:${index*60+offer.tier*10}ms">
      ${fresh?'<span class="field-record-pip">New</span>':''}
      <span class="division-offer-label"${offerLabel?'':' aria-hidden="true"'}>${offerLabel}</span>
      <span class="division-band">${m.division.short}${m.partner?` × ${m.partner.short}`:''}</span>
      ${divisionRewardArt(m.boon,m.icon,m.ability?abilityVignette(m.ability):offer.class==='crosslink'&&m.partner?`<span class="crosslink-art"><span style="--division:${m.division.color}">${icon(offer.station?m.icon:DIVISION_GLYPHS[offer.division])}</span><b>×</b><span style="--division:${m.partner.color}">${icon(m.stationPartnerGlyph??DIVISION_GLYPHS[offer.station?offer.division:offer.partner!])}</span></span>`:'')}
      ${capstone||m.fixed?'':`<span class="division-tier-pips" aria-hidden="true">${Array.from({length:4},(_,i)=>`<i data-filled="${i<=offer.tier}"></i>`).join('')}</span>`}
      <span class="division-card-meta"><kbd>${index+1}</kbd><span class="${capstone?'division-capstone-pill':''}">${m.className}</span>${capstone||m.fixed?'':rarityPill(offer.tier)}<span class="division-taken">Taken</span><kbd>${starting&&m.keyCap?`Press ${m.keyCap} in a fight`:`${m.keyCap?`${m.keyCap} · `:''}${m.slot}`}</kbd></span>
      <span class="boon-card-body"><span class="recipe-card-title"><h3>${escapeHtml(m.name)}</h3>${repeated?repeatMarkHtml(repeated.label,repeated.kind):run.recipePin&&offer.station===run.recipePin?pinnedMark(source==='logistics'):''}</span>${trade?tradeSides(trade,true,`benefit-${index}`):`<span class="division-description" id="benefit-${index}">${swap?'<b>In:</b> ':''}${moduleLine?`<span class="division-module-choice">${escapeHtml(moduleLine)}</span><span class="division-module-summary">${escapeHtml(m.summary)}</span>`:escapeHtml(handling?HANDLING[handling].choose:m.summary)}</span>`}</span>
      ${swap&&(!trade||carry||changes||swap.recipes.length)?`<span class="division-swap" id="swap-${index}">${trade?'':`<span>${out}</span>`}${carry}${changes}${swap.recipes.length?`<span><b>Recipes:</b> ${escapeHtml(recipeHeadline(swap.recipes[0]))}${swap.recipes.length>1?`, +${swap.recipes.length-1} more`:''}</span>`:''}</span>`:''}
      ${m.cost?`<span class="division-cost" id="cost-${index}">${escapeHtml(m.cost)}</span>`:''}
      <span class="division-stats">${handling?'':m.rows.slice(0,starting?2:4).map(statRow).join('')}</span>
      <span class="division-hints">${starting&&run.liaison===offer.division?'<span data-hint="liaison">Liaison: always offered</span>':''}${m.hints.map(hint=>`<span data-hint="${hint.kind}">${escapeHtml(hint.text)}</span>`).join('')}</span>
      <span class="boon-inspect-detail" role="tooltip" tabindex="-1"><span class="eyebrow">${escapeHtml(m.name)} / ${m.className}</span>${handling?handlingDetails(handling,'a',{tier:offer.tier,level:1})+handlingDetails(handling,'b',{tier:offer.tier,level:1}):`<p>${escapeHtml(m.description)}</p>`}${swap?`<span class="division-swap"><span>${out}</span>${swap.oldStats?`<span>${escapeHtml(swap.oldStats)}</span>`:''}${carry}${changes}${swap.recipes.map(recipe=>`<span><b>${escapeHtml(recipeHeadline(recipe))}</b> · ${escapeHtml(recipe.changes.join(' · '))}</span>`).join('')}</span>`:''}<span class="division-stats">${handling?'':m.inspectRows.map(statRow).join('')}</span>${m.hints.filter(hint=>hint.kind==='opens').map(hint=>`<p>${escapeHtml(hint.text)}</p>`).join('')}${m.checklists.map(list=>`<span class="capstone-requirements"><b>${escapeHtml(list.name)} requirements${list.afterPick?' after this pick':''}</b>${'move' in list&&typeof list.move==='string'?`<span>${escapeHtml(list.move)}</span>`:''}${checklistRows(list.rows)}</span>`).join('')}<small>Press I or Esc to close.</small></span>
    </button>`;
  };
  return `<section class="panel choice-panel draft-panel screen-enter" data-reward-step="cards" data-reward-source="${starting?'starting':source??'division'}"><div class="screen-heading"><div>${tag(`SECTOR ${serial(game.node.depth+1)} / ${total(game)} · ${sourceName}`)}<h2>${starting?'Choose your first ability':sourceName}</h2>${contractPayout(game)}</div><span class="credit-balance" role="status">${icon('credits')}<b>${credits}</b> CR</span></div>
    ${starting?'<p class="division-comms starting-legend">A <b>Core</b> is a new ability on the key shown on its card. <b>Opens</b> names boons that ability makes available in later Caches.</p>':''}
    ${dormant?`<p class="division-comms dormant-card" role="status">${escapeHtml(dormant)}</p>`:division&&line&&!step&&!game.repeatCore&&!game.repeatRecipe?`<p class="division-comms" style="--division:${division.color}"><b>${division.speaker}</b> <small>${division.speakerRole}</small> · ${escapeHtml(shared?`${division.short} has little left to issue. Other Divisions fill this Cache.`:line)}</p>`:''}
    ${run.bonusDraft?`<p class="division-comms install-bonus" role="status" style="--division:${installed?DIVISIONS[installed.division].color:'var(--accent)'}"><b>${installed?.replaces?'Refit bonus':installed?'Install bonus':'Bonus Cache'}</b> ${run.bonusDraftReason==='lockout'?'Your wager pays for this Module level. ':''} ${installed?.ability?`${escapeHtml(ABILITY_CATALOG[installed.ability].name)} installed in ${SLOT_NAMES[ABILITY_CATALOG[installed.ability].slot]}. `:''}Pick again.</p>`:game.hazardActive?`<p class="division-comms install-bonus hazard-cache" role="status"><b>Hazard Cache</b> · ${escapeHtml(hazardCacheLabel(game))}</p>`:''}
    ${recipePursuit(game,build,game.node.depth,undefined,offers,step)}<div class="choice-grid">${offers.map(card).join('')}</div>
    ${!offers.length?`<div class="reward-footer"><div><h3>Cache empty</h3><p>Every upgrade from this source is installed. Salvage value: 60 CR</p></div><button id="claim" class="primary">Take salvage</button></div>`:`
    <div class="reward-footer"><span class="footer-shortcuts"><kbd>1–3</kbd> Choose · <kbd>I</kbd> Details · <kbd>R</kbd> Reroll${salvage?' · <kbd>X</kbd> Salvage':''}</span>${salvage?`<button id="salvage" class="quiet" data-salvage title="Take no card from this Cache">Salvage: no card, +${salvage} CR</button>`:''}<button id="reroll" class="secondary" ${run.version===1||exhausted||credits<cost?'disabled':''}>${exhausted?'No rerolls left':`Reroll · ${cost} CR`}</button></div>`}</section>`;
}

function handlingDetails(id: HandlingId, key: HandlingForm, rank: ReturnType<typeof rankOf>, before?: {form: HandlingForm; rank: ReturnType<typeof rankOf>}): string {
  const form=HANDLING[id][key];
  return `<strong>${escapeHtml(form.name)}</strong><span class="handling-line">${escapeHtml(form.line)}</span><span class="handling-numbers">${handlingStatRows(id,key,rank,before).map(row=>
    `<span><span>${escapeHtml(row.label)}</span><b>${row.previous?`${escapeHtml(row.previous)} → `:''}${escapeHtml(row.value)}</b></span>`
  ).join('')}</span>`;
}

export function handlingPanel(game: DepthGame, offer: DraftOffer, selected?: ModuleDecision, suggested?: ModuleDecision): string {
  const build=game.expedition.build, module=game.moduleHandling(offer.key);
  const id=module?.amplifier??offeredHandling(build,offer);
  if(!id) return '';
  const division=DIVISIONS[boonMeta(id).division], name=MUTATION_CATALOG[id].name;
  const model=rewardCardModel(build,offer,game.node.depth);
  const target=model.ability?.name??model.boon?.name??model.name;
  const exchange=module?.kind==='exchange';
  const heldRank=rankOf(build,id);
  const fittedRank=exchange?{tier:0 as const,level:1}:module?{...heldRank,level:heldRank.level+Number(module.levelsAmplifier)}:rankOf(applyOffer(build,offer),id);
  const before=module?.current?{form:module.current,rank:heldRank}:undefined;
  const title=!module?`Fit ${name}`:exchange?`Level ${target} or take ${name}`:`Level ${target}`;
  const heading=!module?`Level ${rankOf(applyOffer(build,offer),id).level}`:
    exchange?`Level ${target} to ${offer.level}, or fit ${name} at Standard · Level 1`:
    `${target} reaches Level ${offer.level} · Choose handling for ${name}`;
  const exchangeEffects=(()=>{
    if(!exchange)return '';
    const meta=boonMeta(id);
    const fit:DraftOffer={key:id,kind:'boon',class:meta.class,division:meta.division,slot:meta.slot,tier:0,mutation:id};
    const projected=applyOffer(build,fit), count=divisionCount(projected,meta.division);
    const recipes=[...CROSSLINK_IDS,...SINGULAR_IDS].filter(recipe=>!build.mutations.includes(recipe)).flatMap(recipe=>{
      const before=capstoneChecklist(recipe,build,game.node.depth), after=capstoneChecklist(recipe,projected,game.node.depth);
      const improved=after.filter((row,index)=>row.met&&!before[index]?.met);
      return improved.length?[`${MUTATION_CATALOG[recipe].name} · ${after.every(row=>row.met)?'Ready':improved.map(row=>row.label).join(', ')}`]:[];
    });
    const resonance=resonant(projected,meta.division)
      ?`Resonance online · ${division.resonance}`:`Resonance ${count}/${RESONANCE_THRESHOLD} · ${division.short}`;
    return [resonance,...(recipes.length?recipes:['No recipe changes'])].map(line=>`<span class="handling-line">${escapeHtml(line)}</span>`).join('');
  })();
  const moduleNumbers=`<strong>Level ${escapeHtml(target)}</strong><span class="handling-line">${escapeHtml(model.summary)}</span>${exchange?'<span class="handling-line">Resonance and recipes unchanged.</span>':''}<span class="handling-numbers">${model.inspectRows.map(row=>`<span><span>${escapeHtml(row.label)}</span><b>${row.previous?`${escapeHtml(row.previous)} → `:''}${escapeHtml(row.value)}</b></span>`).join('')}</span>`;
  const options: {key:ModuleDecision; name:string; line:string; detail:string}[]= [];
  if(exchange) options.push({key:'level',name:`Level ${target}`,line:model.summary,detail:moduleNumbers});
  const order=module?.current==='b'?(['b','a'] as const):(['a','b'] as const);
  for(const key of order){
    if(module?.kind==='refit'&&module.current===key&&!module.canKeep) continue;
    const form=HANDLING[id][key];
    const label=exchange?`${name} · ${form.name}`:module?.current?`${module.current===key?'Keep':'Switch to'} ${form.name}`:form.name;
    const stationHint=id==='ricochet-rounds'&&key==='a'?' Wall Bank opens Bank Warrant with Spotter Sight.':'';
    options.push({key,name:label,line:(module?.kind==='refit'&&!module.current?`Change from Original · ${form.line}`:form.line)+stationHint,
      detail:handlingDetails(id,key,fittedRank,before)+(stationHint?`<span class="handling-line">${stationHint.trim()}</span>`:'')+exchangeEffects+(module?.kind==='refit'&&!module.levelsAmplifier?moduleNumbers:'')});
  }
  if(module?.kind==='refit'&&!module.current&&module.canKeep) options.push({key:'original',name:'Keep Original',line:`Level ${target} without changing ${name}'s handling.`,detail:moduleNumbers});
  return `<section class="handling-fit" data-handling-subject-class="${boonMeta(id).class}" aria-labelledby="handling-title" style="--division:${division.color}">
    <header><span>${division.short} · ${module?'':rarityPill(offer.tier)+' · '}${escapeHtml(heading)}</span><h2 id="handling-title">${escapeHtml(title)}</h2></header>
    ${options.map(({key,name,line},index)=>`<button type="button" class="handling-option" data-handling="${key}" aria-pressed="${selected===key}"><kbd>${index+1}</kbd><span><strong>${escapeHtml(name)}</strong><span>${escapeHtml(line)}</span></span>${selected===key?'<small>Selected</small>':key===suggested?'<small data-repeat-fit>Your Repeat</small>':''}</button>`).join('')}
    <div class="handling-controls"><button type="button" class="quiet" data-handling-back>Back</button><span><kbd>I</kbd> Details · <kbd>Esc</kbd> Back</span></div>
    ${options.map(({key,detail})=>`<section class="handling-inspect" data-handling-detail="${key}" tabindex="0" aria-live="polite" hidden>${detail}</section>`).join('')}
  </section>`;
}

export function signalPanel(game: DepthGame, options: readonly RewardSourceId[], key?: string, decision?: ModuleDecision): string {
  const build=buildAfterPick(game.expedition,key,decision), kit=kitOf(build);
  const {run}=game.expedition, target=run.phase==='starting-boon'?game.node:generateRun(run.seed,run.version,run.roomOrder).nodes.find(node=>node.id===game.node.next[0]);
  const depth=target?.depth??game.node.depth+1, elite=target?.reward==='rare-upgrade';
  const stationEdition=target&&progressionFor(target).guardian?undefined:STATION_CATALOG_EDITION;
  const partner=(source:RewardSourceId)=>partnerStationLink(build,{source,depth,elite,recipePin:run.recipePin,stationEdition});
  const followUp=game.followUp(key), preview=game.partPreview(key);
  const caches=1+laterCacheRooms(run,depth);
  const issuing=(recipe:StationLinkId)=>options.flatMap(id=>{
    if(followUp?.stage==='part'&&followUp.link===recipe&&followUp.source===id)return [`${rewardSource(id).name} holds the missing part.${preview?.offer.replaces?` ${tradeNotice(preview)}`:''}`];
    if(isStationId(id))return stationEdition&&stationStock(id,build,depth,stationEdition,run.recipePin)===recipe
      ? [`${STATIONS[id].name} guarantees the card.`] : [];
    return partner(id)?.id===recipe
      ? [`${rewardSource(id).name} ${id==='logistics'?'guarantees the card':'has a chance to draw the card'}.`] : [];
  }).sort((a,b)=>Number(b.includes('guarantees'))-Number(a.includes('guarantees'))).join(' ');
  const cards=options.map((id,index)=>{
    const source=rewardSource(id);
    const details:string[]=[];
    const link=partner(id);
    const pinned=run.recipePin&&(isStationId(id)
      ? stationEdition&&stationStock(id,build,depth,stationEdition,run.recipePin)===run.recipePin
      : link?.id===run.recipePin);

    if(id!=='overclock'&&id!=='logistics'&&!isStationId(id)){
      // A Division that is nearly spent says so before the choice, not after it.
      const stock=signalStock(build,id,depth,elite);
      if(stock<DRAFT_TUNING.signalMinCards) details.push(`Low stock: ${stock===1?'1 card':'no sure card'} from ${source.name.replace(/ Cache$/,'')}, the rest from other sources`);
      const openSlots=[...(!ownedWeaponCore(build)?[SLOT_NAMES.weapon]:[]),...ABILITY_SLOTS.filter(slot=>!kit[slot]||isNeutralAbility(kit[slot])).map(slot=>SLOT_NAMES[slot])];
      if(openSlots.length) details.push(`Can fill ${openSlots.join(', ')}`);
      // Name the capstone this door can pay and what it does: a reason to route, not a bare flag.
      const {singulars,links}=divisionSignalCapstones(build,id,depth,elite,!!link&&link.id===run.recipePin);
      const path=(label:string,ids:readonly MutationId[])=>{
        if(!ids.length)return;
        const boon=MUTATION_CATALOG[ids[0]];
        details.push(`${label}: ${boon.name}${ids.length>1?` +${ids.length-1}`:''} · ${boonSummary(ids[0],build)}`);
      };
      path('Singular',singulars);
      path('Cross-link',links);
    }
    if(id==='logistics'&&!link){
      const {links}=divisionSignalCapstones(build,id,depth,elite);
      if(links.length){
        const names=links.map(boon=>MUTATION_CATALOG[boon].name);
        details.push(`Can draw ${names.join(', ')} · ${boonSummary(links[0],build)}`);
      }
    }
    if(link)details.push(`Can draw ${link.name}`);
    if(id==='overclock'){
      const lead=overclockPreview(build,depth);
      if(lead){const model=rewardCardModel(build,lead,depth);details.push(`First card, guaranteed: ${model.name} · ${model.summary}`);}
    }
    if(id!=='overclock'&&!isStationId(id)){
      const count=divisionCount(build,id), bonus=DIVISIONS[id].resonance;
      details.push(count>=RESONANCE_THRESHOLD?`Resonance online: ${bonus}`:`${DIVISIONS[id].short} cards held ${count}/${RESONANCE_THRESHOLD} · Resonance at ${RESONANCE_THRESHOLD}: ${bonus}`);
    }
    const late=isStationId(id)&&!!stationEdition&&stationStock(id,build,depth,stationEdition,run.recipePin)===STATIONS[id].tool
      &&!stationLinks(stationEdition).some(link=>stationForLink(link)===id&&recipeInTime(build,link.id,caches));
    if(late&&isStationId(id))details.push(`${stationCard(STATIONS[id].tool)!.definition.name}: ${LATE_TOOL_NOTE.charAt(0).toLowerCase()}${LATE_TOOL_NOTE.slice(1)}`);
    const next=followUp?.source===id?followUpBanner(followUp,build,game.repeatRecipe,preview):'';
    const core=game.repeatCore;
    const mark=core?ABILITY_CATALOG[core].rig===id&&kitOf(build).tactical!==core?repeatMarkHtml('May offer your Repeat','step'):''
      :pinned?run.recipePin===game.repeatRecipe?repeatMarkHtml('Your Repeat','goal'):pinnedMark(id==='logistics'):'';
    return `<button data-signal="${id}" style="--division:${source.color}"><kbd>${index+1}</kbd><strong>${escapeHtml(isStationId(id)?stationSignalText(id,build,depth,run.recipePin)??source.name:source.name)}</strong>${mark}${next}<span>${escapeHtml(source.summary)}</span><small>${id===run.liaison&&!resonant(build,id)?'<span data-hint="liaison">Liaison: on offer until Resonance</span>':''}${details.map(detail=>`<span>${escapeHtml(detail)}</span>`).join('')}</small></button>`;
  }).join('');
  const hazards=game.hazardOptions(key);
  const hazardBlock=hazards.length?`<div class="hazard-signals"><h4>Hazard signal · optional <small>Your suit: ${Math.ceil(game.combat.snapshot.health)} / ${game.combat.mutationResources().maxHealth}${game.combat.snapshot.armor>0?` · armor ${Math.ceil(game.combat.snapshot.armor)}`:''}</small></h4><div>${hazards.map((id,index)=>{
    const {cost,reward}=game.hazardWager(id,key)!;
    const piece=reward==='brood'?hazardPieceName(game.hazardPiece(id,key)):undefined;
    return `<button data-signal="${id}" data-hazard="${cost}" data-reward="${reward}"><kbd>${index+3}</kbd><strong>${escapeHtml(rewardSource(id).name)} · Hazard</strong><span>${escapeHtml(hazardCost(cost,true,kit.tactical??kit.power))}</span><span>${escapeHtml(hazardReward(reward,piece,true))}</span>${reward==='hits'?'<small>Cross-links, Singulars and other cards without a rarity stay as they are.</small>':''}</button>`;
  }).join('')}</div></div>`:'';
  const passed=key===undefined&&game.rewardOffers.length?`<p class="division-salvaged" role="status">Cache salvaged · +${game.salvageValue} CR</p>`:'';
  return `<section class="division-signals" aria-labelledby="signal-title">${passed}<h3 id="signal-title">Choose the reward you earn after the next fight</h3><div>${cards}</div>${hazardBlock}${recipePursuit(game,build,depth,issuing,[],followUp??undefined,options)}<button class="quiet" data-signal-back><kbd>Esc</kbd> Back</button></section>`;
}

export function shopScreen(game: DepthGame): string {
  const run=game.expedition.run, resources=game.combat.snapshot;
  const allocated=run.service?.nodeId===run.currentNodeId&&run.service.allocationClaimed;
  const upgrades=availableAugmentUpgrades(game.expedition.build);
  const projection = getShopProjection(game);
  const gain = (id: string, service: 'heal'|'armor'|'ammo') => {
    const row = projection.resources.find(resource => resource.id === id)!;
    return row.after[service] - row.free;
  };
  const ammo = ['rifle','shotgun','plasma','rocket'].map(id => gain(id,'ammo'));
  const outcomes = {
    heal: SERVICE_CATALOG.heal.description,
    armor: SERVICE_CATALOG.armor.description,
    ammo: `${ammo[0]} rifle · ${ammo[1]} shells · ${ammo[2]} plasma · ${ammo[3]} rockets.`,
    medkit: 'Add one medkit.',
    grenade: 'Add up to two grenades.',
    reroll: 'Bank one free boon reroll.',
    upgrade: 'Improve an installed augment.',
    revive: SERVICE_CATALOG.revive.description,
    'final-fitting':SERVICE_CATALOG['final-fitting'].description,
    'rig-return':SERVICE_CATALOG['rig-return'].description,
    'route-ammo':SERVICE_CATALOG['route-ammo'].description,
  };
  const plural = (count: number, one: string, many = `${one}s`) => count === 1 ? one : many;
  const grenades = Math.min(2,6-projection.resources.find(row=>row.id==='grenades')!.free);
  const gains: Record<(typeof SERVICE_IDS)[number], string> = {
    heal: `+${gain('health','heal')} HP`, armor: `+${gain('armor','armor')} Armor`, ammo: `+${ammo.reduce((sum,n)=>sum+n,0)} Rounds`,
    medkit: '+1 Medkit', grenade: `+${grenades} ${plural(grenades,'Grenade')}`, reroll: '+1 Reroll', upgrade: '+1 Upgrade',
    revive: '+1 Revive', 'route-ammo': '', 'rig-return': '', 'final-fitting':'',
  };
  const pair=game.returningRigAugments;
  const kit=kitOf(game.expedition.build);
  // A service purchase appends its augment to the saved mutation list.
  const chosen=run.service?.nodeId===run.currentNodeId&&run.service.purchases.includes('rig-return')
    ? [...game.expedition.build.mutations].reverse().find((id):id is AugmentId=>Object.values(TRANSFORMATIVE_AUGMENT_PAIRS).some(pair=>pair.some(augment=>augment===id)))
    : undefined;
  const services=(upgradesOnly:boolean)=>SERVICE_IDS.filter(id=>id!=='route-ammo'&&id!=='rig-return'&&id!=='final-fitting'&&(id==='upgrade')===upgradesOnly&&(id!=='revive'||game.node.depth===18&&run.version===3))
    .flatMap<{id:(typeof SERVICE_IDS)[number];upgrade?:typeof upgrades[number]}>(id=>id==='upgrade'&&upgrades.length?upgrades.map(upgrade=>({id,upgrade})): [{id,upgrade:undefined}]);
  const cards=(items:ReturnType<typeof services>)=>items.map(({id,upgrade})=>{
    const cost=serviceCost(id,game.node.depth), stock=serviceStock(run,id), enabled=game.canPurchaseService(id,upgrade);
    const name=id==='upgrade'&&upgrade?`Upgrade ${MUTATION_CATALOG[upgrade].name}`:SERVICE_CATALOG[id].name;
    // Only states the credit counter cannot explain earn a pill.
    let status='';
    if(!stock) status='Sold out';
    else if(!enabled&&resources.credits>=cost) status=id==='upgrade'&&!upgrade?'No augment':id==='reroll'&&run.version===1?'Unavailable':'Full';
    const outcome=upgrade?AUGMENT_UPGRADE_RULES[upgrade]??outcomes[id]:outcomes[id];
    const gainText=upgrade?`${outcome} ${augmentUpgradeOutcome(game.expedition.build,upgrade)}`:gains[id];
    return `<button id="purchase-${upgrade??id}" class="requisition-item" data-purchase="${id}" ${upgrade?`data-augment="${upgrade}"`: ''} title="${escapeHtml(outcome)}" ${enabled?'':'disabled'}>
      ${serviceArt(id)}
      <strong class="requisition-name">${escapeHtml(name)}</strong>
      ${status?`<span class="requisition-status">${status}${upgrade?` · ${escapeHtml(gainText)}`:''}</span>`:`<span class="requisition-gain">${escapeHtml(gainText)}</span>`}
      <span class="requisition-price">${cost} <small>CR</small></span>
    </button>`;
  }).join('');
  const fitting=game.finalFitting;
  const fittingCard=fitting?(()=>{
    const {id,installed}=fitting, augment=MUTATION_CATALOG[id];
    const own=boonMeta(id).slot;
    const slot=(['tactical','power','dash','overdrive'] as const).find(slot=>kit[slot]&&boonMeta(id).needs?.includes(abilityKey(kit[slot]!)))??(own!=='passive'&&own!=='weapon'&&kit[own]?own:undefined);
    return `<button id="purchase-final-fitting" class="requisition-item" data-purchase="final-fitting" data-augment="${id}" ${game.canPurchaseService('final-fitting',id)?'':'disabled'}>
      ${serviceArt('final-fitting')}
      <strong class="requisition-name">Final fitting: ${escapeHtml(augment.name)}</strong>
      <span class="requisition-gain">${slot?`<kbd>${SLOT_KEYS[slot]}</kbd> · `:''}${escapeHtml(boonSummary(id,game.expedition.build))}</span>
      <span class="requisition-price">${installed?'Installed':`Optional · ${serviceCost('final-fitting',game.node.depth)} <small>CR</small>`}</span>
    </button>`;
  })():'';
  const stockGroup=(name:string, upgradesOnly:boolean)=>{
    const items=services(upgradesOnly);
    const hasReserveAmmo=!upgradesOnly&&!!routeSupply;
    const cheapest=Math.min(...items.map(({id})=>serviceCost(id,game.node.depth)),hasReserveAmmo?supplyCost:Infinity);
    const summary=pair.length>0||chosen?`<span class="stock-summary"> · from ${cheapest} CR</span>`:'';
    return `<section class="${upgradesOnly?'requisition-upgrades':''}" aria-label="${name}"><h3>${name}${summary}</h3><div class="requisition-grid">${upgradesOnly?fittingCard:''}${cards(items)}</div></section>`;
  };
  const twinGlacier=game.expedition.build.mutations.includes('twin-glacier');
  const pairOption=(id:AugmentId)=>`<button id="purchase-${id}" class="supply-doctrine-option" data-purchase="rig-return" data-augment="${id}" ${game.canPurchaseService('rig-return',id)?'':'disabled'}>
    <strong>${escapeHtml(MUTATION_CATALOG[id].name)}</strong>
    <span>${escapeHtml(boonSummary(id,game.expedition.build))}</span>
    <span class="supply-comparison">${supplyTransformation(id,'before',twinGlacier)}${supplyTransformation(id,'after',twinGlacier)}</span>
  </button>`;
  const pairRow=pair.length?`<section class="supply-doctrine" style="--supply-options:${pair.length}" aria-label="Free · choose one">
    <h3>Free · choose one</h3>
    ${pair.map(pairOption).join('')}
  </section>`:'';
  const route=game.node.depth===GUARDIAN_SUPPLY_DEPTH?run.guardianRoute:undefined;
  const supply=route?GUARDIAN_SUPPLIES[route]:undefined;
  const supplyCost=serviceCost('route-ammo',game.node.depth);
  const supplyStock=serviceStock(run,'route-ammo');
  const supplyEnabled=game.canPurchaseService('route-ammo');
  const supplyStatus=!supplyStock?'Sold out':supplyEnabled||resources.credits<supplyCost?'':'Full';
  const routeSupply=route&&supply?`<section class="route-supply">
    <div class="route-supply-heading">${studioImage(`route-threat-${route==='brood'?'matron':'warden'}`,'route-supply-guardian',160,90)}
      <div><strong>Coolant Plant · ${GUARDIAN_ROUTES[route].fight}</strong><p>${supply.guidance}</p></div>
    </div>
    <button id="purchase-route-ammo" data-purchase="route-ammo" class="secondary" ${supplyEnabled?'':'disabled'}>
      ${serviceArt("route-ammo")} ${supply.name} <span class="requisition-gain">+${supply.rounds}</span><span class="requisition-price">${supplyCost} <small>CR</small></span>${supplyStatus?`<span class="requisition-status">${supplyStatus}</span>`:''}
    </button>
  </section>`:'';
  const badge=(name:string,value:number,label:string)=>`<span class="resource-badge" data-resource="${name}" title="${label}" aria-label="${value} ${label}">${icon(name)}<b>${value}</b></span>`;
  return `<section class="panel requisition-panel screen-enter" data-reward-step="cards" data-reward-source="${game.node.reward}" aria-labelledby="requisition-title">
    <header class="requisition-header">
      <div>${tag(`SECTOR ${serial(game.node.depth+1)}`)}<h2 id="requisition-title">Supply Requisition</h2>${contractPayout(game)}</div>
      <div class="requisition-resources" role="status">${badge('health',resources.health,'health')}${badge('armor',resources.armor,'armor')}${badge('medkit',resources.medkits,'medkits')}${badge('grenade',resources.grenades,'grenades')}<span class="resource-badge requisition-credits" aria-label="${resources.credits} credits">${icon('credits')}<b>${resources.credits}</b> CR</span></div>
    </header>
    ${pairRow}
    <div class="service-shop requisition-groups" data-pair-pending="${pair.length>0||!!chosen}">
      ${stockGroup('Consumables',false)}
      ${stockGroup('Paid upgrades',true)}
      ${routeSupply}
    </div>
    <footer class="requisition-footer">
      <button id="claim" class="${pairRow?'secondary':'primary'}" ${pairRow?'disabled':''}>
        ${pairRow?'Choose one to continue':chosen?`Install ${escapeHtml(MUTATION_CATALOG[chosen].name)} and leave ${augmentTarget(MUTATION_CATALOG[chosen],kit)}`:allocated?'Leave supply stop':'Collect allocation and leave'} ${arrow()}
      </button>
    </footer>
  </section>`;
}

/** Blueprint plate shared by the junction sketches and the infirmary forecast. */
const blueprint = (width: number, height: number, body: string, label?: string) => `<svg class="route-sketch" viewBox="0 0 ${width} ${height}" ${label ? `role="img" aria-label="${escapeHtml(label)}"` : 'aria-hidden="true"'}>
  <rect class="sketch-plate" x=".5" y=".5" width="${width-1}" height="${height-1}" rx="3"/>
  <path class="sketch-datum" d="${[1,2,3].map(i=>`M0 ${(height*i/4).toFixed(1)}H${width}`).join('')}${[1,2,3,4,5].map(i=>`M${(width*i/6).toFixed(1)} 0V${height}`).join('')}"/>
  <path class="sketch-corners" d="M5 13V5h8M${width-13} 5h8v8M${width-5} ${height-13}v8h-8M13 ${height-5}H5v-8"/>
  ${body}
</svg>`;

/** Compact sectional map: environment decks descend, actual graph edges remain intact. */
export function deckMap(game: DepthGame, selected = game.node.next[0]): string {
  const run = game.expedition.run, graph = generateRun(run.seed,run.version,run.roomOrder), count=total(game);
  const positions = new Map<string,{x:number;y:number}>();
  const layers = Array.from({length:count},(_,depth)=>graph.nodes.filter(node=>node.depth===depth));
  layers.forEach((layer,depth)=>layer.forEach((node,index)=>positions.set(node.id,count===20?{x:365+(depth%2)*112,y:30+Math.floor(depth/2)*36}:{x:420+(index-(layer.length-1)/2)*88,y:24+depth*31})));
  const height=count===20?394:count*31+16;
  const bands=count===20?layers.filter((_,i)=>i%2===0).map((layer,i)=>({name:storyRoomFor(layer[0].templateId)?.environment??`DECK ${i+1}`,y:30+i*36})):Array.from({length:3},(_,i)=>({name:['OUTER DECKS','INNER SYSTEMS','REACTOR CORE'][i],y:24+i*4*31}));
  return `<div class="deck-map" role="group" aria-label="Full ship descent map. ${count} sectors. Arrows inspect available destinations."><svg class="deck-connections" viewBox="0 0 720 ${height}" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><defs><linearGradient id="deck-hull" x2="1" y2="1"><stop stop-color="#24434e" stop-opacity=".5"/><stop offset="1" stop-color="#08141c"/></linearGradient></defs><path class="deck-hull" d="M420 4 584 30 617 ${height-65} 535 ${height-9} 305 ${height-9} 224 ${height-65} 257 30Z" fill="url(#deck-hull)"/>${bands.map(band=>`<g class="deck-band"><path d="M250 ${band.y+17}H590"/><text x="205" y="${band.y+4}" text-anchor="end">${escapeHtml(band.name.toUpperCase())}</text><path d="M220 ${band.y}H238"/></g>`).join('')}${graph.nodes.flatMap(node=>node.next.map(id=>{const a=positions.get(node.id)!,b=positions.get(id)!;return `<path data-edge="${node.id}/${id}" d="M${a.x} ${a.y}C${a.x} ${(a.y+b.y)/2} ${b.x} ${(a.y+b.y)/2} ${b.x} ${b.y}" class="map-edge ${run.completedNodeIds.includes(node.id)&&(run.completedNodeIds.includes(id)||id===game.node.id)?'traversed':''} ${node.id===game.node.id?'reachable':''}"/>`;})).join('')}</svg><div class="deck-node-layer" style="aspect-ratio:720/${height}">${graph.nodes.map(node=>{
    const point=positions.get(node.id)!;
    const state=node.id===game.node.id?'current':run.completedNodeIds.includes(node.id)?'visited':game.node.next.includes(node.id)?'available':'locked';
    const name=ROOM_TEMPLATES[node.templateId].name, label=`Sector ${node.depth+1}: ${name}. ${state}. ${playerFacingText(ROOM_REWARD_LABELS[node.reward])}`;
    const contents=`${icon(state==='visited'?'check':node.kind)}<b>${serial(node.depth+1)}</b>`;
    return state==='available'?`<button id="inspect-route-${game.node.next.indexOf(node.id)}" class="deck-node available ${node.id===selected?'selected':''}" data-map-state="${state}" data-node-id="${node.id}" data-inspect-route="${node.id}" aria-pressed="${node.id===selected}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}" style="left:${point.x/7.2}%;top:${point.y/height*100}%">${contents}</button>`:`<div class="deck-node ${state}" data-map-state="${state}" data-node-id="${node.id}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}" style="left:${point.x/7.2}%;top:${point.y/height*100}%">${contents}</div>`;
  }).join('')}</div><div class="map-descent-label">WAKE DECK <span>↓ DESCENT</span> REACTOR</div></div>`;
}

export function routeScreen(game: DepthGame, selected = game.node.next[0]): string {
  const run=game.expedition.run;
  const graph=generateRun(run.seed,run.version,run.roomOrder);
  const destinations=game.node.next.map(id=>graph.nodes.find(node=>node.id===id)!);
  const booked = run.guardianRoute && game.node.depth < GUARDIAN_ROUTE_DEPTH
    ? run.guardianRoute === 'brood' ? 'Matron' : 'Warden' : undefined;
  const guardian = booked ? `<span class="route-booked-guardian">${studioImage(`route-threat-${booked.toLowerCase()}`,'',64,36)}<span>${booked} · Sector ${GUARDIAN_ROUTE_DEPTH+1}</span></span>` : '';
  const offers=detourOffers(run,game.difficulty);
  const contract=game.contractOffer;
  const next=destinations[0];
  const nextName=escapeHtml(ROOM_TEMPLATES[next.templateId].name);
  if (!offers.length && destinations.length===1 && !getShipCondition(game,next.depth)) {
    return `<section class="panel screen-enter"><h2>${nextName}</h2><p>${escapeHtml(getRoomOpening(game,next.depth,false)??'')}</p>${guardian}<button class="primary" data-route="${next.id}">Continue ${arrow()}</button></section>`;
  }
  const workshop=run.version===3&&game.node.depth===fieldWorkshopDepth;
  const health=Math.ceil(game.combat.snapshot.health);
  const repaired=Math.ceil(Math.min(100,game.combat.snapshot.health+fieldInfirmaryHealth));
  const repairForecast=workshop?`<section class="repair-forecast" aria-label="Safety Interlock entry forecast">
    <div><h3>Next hold · Safety Interlock</h3>
      <p><b>${health} HP</b> now · <b>${repaired} HP</b> after repair</p>
    </div>
    ${blueprint(230,76,`<path class="sketch-room" d="M8 22h58V8h156v60H66V54H8Z"/>
      <path class="sketch-lane" d="M70 18h62l38 18m-12-1 12 1-7-9M70 58h62l38-18m-7 9 7-9-12 1"/>
      <circle class="sketch-target" cx="187" cy="38" r="11"/><circle class="sketch-target-core" cx="187" cy="38" r="3"/>`,'Recorder approach from above and battery approach from below converge on the interlock hold.')}
  </section>`:'';

  const options=offers.length
    ? offers.flatMap<{destination:typeof next;detour?:(typeof offers)[number]['id'];title:string;risk?:string;reward?:string;vignette?:string;augment?:ReturnType<typeof availableAugmentUpgrades>[number];disabled:boolean;cost?:number}>(offer=>{
      const augments=offer.id==='salvage'&&workshop?availableAugmentUpgrades(game.expedition.build):[];
      const overdrive=kitOf(game.expedition.build).overdrive;
      const capacitor=game.node.depth===17&&offer.id==='salvage'&&overdrive
        ? ABILITY_CATALOG[overdrive].name : undefined;
      const base={destination:next,detour:offer.id,title:capacitor?`${capacitor} capacitor`:offer.name,risk:offer.risk,cost:offer.id==='salvage'?(workshop?180:game.node.depth===6?70:undefined):undefined,reward:capacitor?`Fully charge ${capacitor} on clear`:offer.reward,vignette:offer.id==='salvage'?({2:'cache',6:'armor',10:'upgrade',14:'warden-cache',17:overdrive==='meltdown'?'meltdown-capacitor':'capacitor'} as Record<number,string>)[game.node.depth]??'cache':workshop?'medicine':game.node.depth===17?'protected-passage':undefined};
      if(augments.length)return augments.map(augment=>({...base,augment,vignette:augment,title:`Upgrade ${MUTATION_CATALOG[augment].name}`,
        reward:`${AUGMENT_UPGRADE_RULES[augment]??''} ${augmentUpgradeOutcome(game.expedition.build,augment)}.`,disabled:game.combat.snapshot.credits<180}));
      return [{...base,augment:undefined,disabled:offer.id==='salvage'&&(workshop||game.node.depth===6&&game.combat.snapshot.credits<70)}];
    })
    : destinations.map(destination=>({destination, title:ROOM_TEMPLATES[destination.templateId].name,
      detour:undefined, risk:undefined, reward:undefined,vignette:undefined,augment:undefined,disabled:false,cost:undefined}));
  return `<section class="panel route-briefing screen-enter" aria-labelledby="route-title">
    ${tag(`SECTOR ${serial(next.depth+1)} / ${total(game)}`)}
    ${runHeader(run)?`<p>${escapeHtml(runHeader(run)!)}</p>`:''}
    <h2 id="route-title">${workshop?'Field infirmary':offers.length?nextName:'Select Next Sector'}</h2>
    ${repairForecast}
    ${run.runStructure&&next.depth===3?`<p>45 CR now · 35 CR after Breached Loading Bay · 35 HP and 25 armor after Coolant Plant</p>`:''}
    ${contract?`<aside><strong>Optional contract · ${escapeHtml(contract.name)}</strong><p>${escapeHtml(contract.objective)} Each sector pays ${escapeHtml(contract.reward.toLowerCase())}.</p><button id="accept-contract" class="secondary">Accept contract</button></aside>`:run.contract?`<p>Contract · ${escapeHtml(contractFor(run.seed).name)} · ${run.contract.earned}/3 payouts earned</p>`:''}
    <div class="route-briefing-grid">
      ${options.map(({destination,detour,title,risk,reward:deal,vignette,augment,disabled,cost},index)=>{
        const firstJunction=run.runStructure&&destination.depth===3;
        const condition=getShipCondition(game,destination.depth,detour==='salvage');
        const variant=getRoomOpening(game,destination.depth,detour==='salvage');
        const consequence=run.runStructure?junctionConsequence(destination.depth,detour==='salvage'):undefined;
        const inventory = game.combat.getRunResources();
        const direct = detour === 'direct';
        const salvage = detour === 'salvage';
        const legacyArt = destination.kind==='medical' ? 'medicine'
          : destination.kind==='armory' ? 'cache' : destination.kind==='boss' ? 'legacy-queen' : undefined;
        const routeArt = firstJunction && detour ? (salvage ? 'brood' : 'plate-breaker')
          : direct && game.node.depth===2 ? 'locker' : legacyArt ?? vignette;
        const showOpening = !routeArt || routeArt==='protected-passage';
        const threat = showOpening && (run.runStructure || game.difficulty==='story' || run.version!==3)
          ? getRouteThreat(game,destination,salvage) : undefined;
        const depth = game.node.depth;
        const health = Math.min(100, inventory.health + (direct && depth === 2 ? EARLY_LOCKER.health : direct && workshop ? fieldInfirmaryHealth : 0));
        const armor = Math.min(game.combat.snapshot.maxArmor, inventory.armor + (salvage && depth === 6 ? 25 : 0));
        const grenades = Math.min(6, inventory.grenades + (direct && depth === 2 ? EARLY_LOCKER.grenades : salvage && depth === 6 ? 2 : 0));
        const credits = inventory.credits + (salvage && depth === 2 ? EARLY_LOCKER.salvageCredits : 0) - (cost ?? 0);
        const later = firstJunction?undefined:consequence ?? (salvage && (depth === 14 || depth === 17) ? deal : undefined);
        const conditionTerms = condition && {
          dark: 'Ambush damage / − hidden hostiles',
          coolant: 'Stronger shoves / − slippery deck',
          vent: 'Eject hostiles / − breach suction',
          conduit: 'Longer Arc chains / − live wires',
          brood: 'More credits, fewer arrivals / − crawler eggs',
          sealed: 'Known breaches / − timed exit',
        }[condition.id];
        const outcome = disabled ? (credits < 0 ? `Need ${-credits} CR` : 'Requires eligible augment')
          : `${Math.ceil(health)} HP · ${Math.ceil(armor)} Armor · ${credits} CR${grenades !== inventory.grenades ? ` · ${grenades} Grenades` : ''}`;
        return `<div class="route-choice"><button id="route-option-${index}" class="route-option" data-route="${destination.id}" ${disabled?'aria-disabled="true"':''} ${augment?`data-augment="${augment}"`:''} ${detour?`data-detour="${detour}"`:`data-inspected="${destination.id===selected}"`}>
          <span class="route-option-visual">${routeVignette(destination.templateId,routeArt,threat)}<kbd aria-hidden="true">${index+1}</kbd></span>
          <span class="route-option-copy">
            ${augment?transformationPreview(augment,true):''}
            ${guardian}
            <span class="route-title-row"><strong class="route-option-title">${escapeHtml(title)}</strong>${cost ? `<span class="route-option-price">${cost} CR</span>` : ''}</span>
            <span class="route-option-terms" data-route-term="reward">${firstJunction?escapeHtml(deal??''):outcome}</span>
            <span class="route-option-subtitle">${escapeHtml((firstJunction?risk:variant ?? risk) ?? ROOM_KIND_LABELS[destination.kind])}</span>
            ${condition&&!firstJunction ? `<small class="condition-chip" title="${escapeHtml(condition.name)}">${conditionTerms}</small>` : ''}
          </span>
        </button>${later ? `<details class="route-later"><summary>Later</summary><p>${escapeHtml(later)}</p></details>` : ''}</div>`;
      }).join('')}
    </div>
  </section>`;
}

/** One counted fact per capstone (singular, plural), worded for what its trigger counter really counts. */
const CAPSTONE_FACTS={
  icebreaker:['icy dash contact','icy dash contacts'],backdraft:['backdraft','backdrafts'],
  'return-stroke':['return bolt','return bolts'],'deck-vise':['vise closure','vise closures'],
  'frost-pocket':['cold landing','cold landings'],'flash-vent':['reload vent','reload vents'],
  'jumper-cable':['charge discharged','charges discharged'],'body-check':['body check','body checks'],
  'flashover':['flashover lit','flashovers lit'],
  'cold-circuit':['cold snap','cold snaps'],
  'avalanche':['avalanche sent','avalanches sent'],
  'live-fuse':['fire spread','fire spreads'],
  'comet-trail':['comet trail laid','comet trails laid'],
  'short-circuit':['collision burst','collision bursts'],
  'thermal-shock':['thermal shock set off','thermal shocks set off'],superconductor:['shock chained through chill','shocks chained through chill'],
  'brittle-impact':['chilled impact shattered','chilled impacts shattered'],'plasma-arc':['plasma burst ignited','plasma bursts ignited'],
  'meteor-slam':['burning slam erupted','burning slams erupted'],'ground-fault':['wall slam arced','wall slams arced'],
  'demolition-protocol':['charge planted','charges planted'],'zero-kelvin':['freeze wave released','freeze waves released'],
  firestorm:['fire pillar called','fire pillars called'],'storm-network':['shock chain','shock chains'],
} as const;

/** Equipped slots and owned ranks use the actual kit, including mixed Divisions. */
export function buildIcons(game: DepthGame, recap = false): string {
  const build=game.expedition.build, kit=kitOf(build), weapon=ownedWeaponCore(build);
  const shares=new Map(recap?[]:getDamageCredit(game,'run').map(row=>[row.key as string,Math.round(row.share*100)]));
  const restores=new Map(recap?[]:getSuitCredit(game,'run').map(row=>[row.key as string,row]));
  const credit=(key:string)=>{
    const share=shares.get(key), suit=share===undefined?restores.get(key):undefined;
    if(suit)return ` <span class="loadout-credit" title="${suit.amount} ${suit.kind} restored this run"><span aria-hidden="true">+${suit.amount}</span><span class="sr-only">${suit.amount} ${suit.kind} restored this run</span></span>`;
    return share===undefined?'':` <span class="loadout-credit" title="${share}% of this run's damage"><span aria-hidden="true">${share}%</span><span class="sr-only">${share}% of this run's damage</span></span>`;
  };
  const tile=(slot:keyof typeof SLOT_KEYS,name='',key='',art='',division?:keyof typeof DIVISIONS)=>{
    const rank=rankOf(build,key), d=division?DIVISIONS[division]:undefined;
    return `<article class="build-socket" data-empty="${!name}" style="--division:${d?.color??'#a6b8c5'}"><header><kbd>${SLOT_KEYS[slot]}</kbd> ${SLOT_NAMES[slot]}</header><div class="build-socket-art" aria-hidden="true">${art||icon('loadout')}</div><strong>${escapeHtml(name||(slot==='weapon'?'Standard rounds':'Empty'))}</strong>${name?`<small>${d?.short??'Built-in'}${credit(slot==='weapon'?`boon:${key}`:key)}</small>${d?`<div>${rarityPill(rank.tier)} ${levelPips(rank.level)}</div>`:''}`:''}</article>`;
  };
  const slots=[tile('weapon',weapon?MUTATION_CATALOG[weapon].name:'',weapon,weapon?icon(boonIcon(MUTATION_CATALOG[weapon])):'',weapon?boonMeta(weapon).division:undefined),...ABILITY_SLOTS.map(slot=>{
    const id=kit[slot], ability=id?ABILITY_CATALOG[id]:undefined;
    return id&&ability?tile(slot,ability.name,abilityKey(id),abilityVignette(ability)||icon(id),abilityDivision(id)):tile(slot);
  })].join('');
  const capstoneIds=[...CROSSLINK_IDS,...SINGULAR_IDS];
  const capstoneFact=(id:MutationId)=>{
    // What the capstone actually did this run, from the simulation's own trigger counters.
    const fired=game.combat.protocolTriggers[id as keyof typeof CAPSTONE_FACTS]??0;
    return fired?`${fired} ${CAPSTONE_FACTS[id as keyof typeof CAPSTONE_FACTS][fired===1?0:1]}`:recap?'Never fired this run':'Not fired yet';
  };
  // Every recipe is ranked by how far this build is from it, so the map answers "what is next" before "what exists":
  // the nearest ones are cards, the rest one line each that opens to its detail. A dash maneuver is a recipe like any other.
  const pairLine=(id:MutationId)=>{const meta=boonMeta(id);return `${DIVISIONS[meta.division].short}${meta.partner?` × ${DIVISIONS[meta.partner].short}`:' · Singular'}`;};
  // Eligibility is not a draw: a supply or medical stop deals no cards, so a ready recipe names the Cache that can hold it.
  // A Guardian Cache of the Singular's own Division always shows it (in whatever position the deal gives it); another Division's does not.
  const capital=(text:string)=>text[0].toUpperCase()+text.slice(1);
  const cacheFor=(id:MutationId)=>{const meta=boonMeta(id), name=DIVISIONS[meta.division].short;return meta.partner?`${withArticle(name)} or ${DIVISIONS[meta.partner].short} Cache can draw it`:`${withArticle(name)} Cache can draw it. ${capital(withArticle(name))} Guardian Cache always shows it, ahead of any Cross-link`;};
  const effectOf=(id:MutationId)=>`<span class="capstone-effect">${escapeHtml(playerFacingText(MUTATION_CATALOG[id].whatChanges??MUTATION_CATALOG[id].description))}</span>`;
  const needLabel=(need:string)=>need.startsWith('sector')?`Reach ${need}`:need[0].toUpperCase()+need.slice(1);
  const stationCards=build.stationCards??[];
  const stationRecipes=stationLinks(STATION_CATALOG_EDITION).map((link,index)=>{
    const rows=stationLinkChecklist(link.id,build,game.node.depth);
    const needs=rows.filter(row=>!row.met).map(row=>row.label);
    const picks=needs.filter(label=>!label.startsWith('Sector ')).length;
    const owned=!!build.stationCards?.includes(link.id), fired=game.combat.protocolTriggers[link.id]??0;
    const away=owned?fired?`Fired ${fired}`:'Not fired yet':picks?`${picks} pick${picks===1?'':'s'} away`:needs.length?`From sector ${link.minDepth+1}`:'Ready';
    const issuing=stationForLink(link), owner=stationSource(issuing);
    const other=link.sources.find(id=>id!==issuing)!;
    const partner=isStationId(other)?stationSource(other):DIVISIONS[other];
    const pair=`${owner.short} × ${partner.short}`;
    const detail=`<span class="capstone-effect">${escapeHtml(stationMove(link.id,build))}</span>${checklistRows([...rows])}${owned?'':`<span>${escapeHtml(recipeNext(link.id,build,game.node.depth))}</span>${pinRecipeButton(link.id,link.name,game.expedition.run.recipePin===link.id)}` }`;
    return {id:link.id,link,owner,partner,pair,detail,owned,needs,away,order:capstoneIds.length+index,fired,picks,blocked:false};
  });
  const recipes=[...capstoneIds.map((id,order)=>{
    const owned=build.mutations.includes(id), gap=capstoneShortfall(id,build,game.node.depth), needs=[...gap.needs,...gap.other,...(gap.blocked?[gap.blocked]:[])].map(needLabel);
    const fired=game.combat.protocolTriggers[id as keyof typeof CAPSTONE_FACTS]??0;
    const away=gap.blocked?'blocked':gap.picks?`${gap.approximate?'about ':''}${gap.picks} pick${gap.picks===1?'':'s'} away`:gap.other[0]?.startsWith('sector')?`from ${gap.other[0]}`:needs.length?'locked':'ready';
    // Picks weigh most: a sector arrives by playing on.
    return {id,owned,needs,away,order,fired,picks:gap.picks,blocked:!!gap.blocked};
  }),...stationRecipes];
  // A recipe no Cache can bring nearer is not "next", however few pieces it lacks.
  const nearest=recipes.filter(recipe=>!recipe.owned).sort((a,b)=>Number(a.blocked)-Number(b.blocked)||a.picks-b.picks||a.needs.length-b.needs.length||a.order-b.order);
  const mine=recipes.filter(recipe=>recipe.owned).sort((a,b)=>b.fired-a.fired||a.order-b.order);
  type Recipe=typeof recipes[number];
  const recipeCard=(recipe:Recipe)=>{
    if('link' in recipe)return `<article class="build-node" data-capstone="${recipe.id}" data-state="${recipe.owned?'owned':recipe.needs.length?'locked':'available'}" style="--division:${recipe.owner.color};--partner:${recipe.partner.color}"><b>${recipe.link.name}</b><span>${recipe.pair} · ${recipe.away}</span>${recipe.detail}</article>`;
    const {id,owned,needs}=recipe, meta=boonMeta(id), d=DIVISIONS[meta.division], partner=meta.partner?DIVISIONS[meta.partner]:d;
    // Three rows at most, so every card in the row keeps the same height budget.
    const rows=needs.slice(0,3), extra=needs.slice(3);
    const checklist=(labels:string[])=>checklistRows(labels.map(label=>({label,met:false})));
    const unmet=extra.length?`${checklist(rows.slice(0,2))}<div class="capstone-more-row"><div class="capstone-third" title="${escapeHtml(rows[2])}">${checklist(rows.slice(2))}</div><details class="capstone-also capstone-more" data-open="up"><summary>and ${extra.length} more</summary><div>${checklist(needs.slice(2))}</div></details></div>`:checklist(rows);
    const cache=cacheFor(id);
    const body=owned?`<span class="capstone-fact">${capstoneFact(id)}</span>${effectOf(id)}`
      :effectOf(id)+(rows.length?unmet:checklistRows([{label:cache[0].toUpperCase()+cache.slice(1),met:true}]));
    return `<article class="build-node" data-capstone="${id}" data-state="${owned?'owned':needs.length?'locked':'available'}" style="--division:${d.color};--partner:${partner.color}"><b>${escapeHtml(MUTATION_CATALOG[id].name)}</b><span>${pairLine(id)}${owned||needs.length?'':' · Ready'}</span>${body}</article>`;
  };
  const recipeLine=(recipe:Recipe)=>{
    if('link' in recipe)return `<details class="capstone-also" data-capstone="${recipe.id}" data-open="up" data-met="${!recipe.needs.length}" style="--division:${recipe.owner.color}"><summary><span aria-hidden="true">${recipe.needs.length?'○':'✓'}</span><b>${recipe.link.name}</b><span class="recipe-away"> · ${recipe.away}</span></summary><div><span>${recipe.pair}</span>${recipe.detail}</div></details>`;
    const {id,owned,needs}=recipe, meta=boonMeta(id), d=DIVISIONS[meta.division], met=owned||!needs.length;
    const tail=owned?capstoneFact(id).toLowerCase():recipe.away;
    const detail=`<span>${pairLine(id)}</span>${effectOf(id)}${owned?'':needs.length?`${checklistRows(needs.map(label=>({label,met:false})))}<span>Then ${cacheFor(id)}.</span>`:`<span>Ready: ${cacheFor(id)}.</span>`}`;
    return `<details class="capstone-also" data-capstone="${id}" data-open="up" data-met="${met}" style="--division:${d.color}"><summary><span aria-hidden="true">${met?'✓':'○'}</span><span class="sr-only">${owned?'Owned:':met?'Ready:':'Not yet:'} </span><b>${escapeHtml(MUTATION_CATALOG[id].name)}</b><span class="recipe-away"> · ${escapeHtml(tail)}</span></summary><div>${detail}</div></details>`;
  };
  // Two owned capstones keep a card; the other cards go to what the build can reach next.
  const cards=recap?mine:[...mine.slice(0,2),...nearest].slice(0,5), listed=recap?[]:[...mine,...nearest].filter(recipe=>!cards.includes(recipe));
  const nodes=cards.map(recipeCard).join('');
  const capstones=nodes?`<section class="build-capstones"><h3>Cross-links and Singulars${recap?'':' <small>nearest first</small>'}</h3><div>${nodes}</div>${listed.length?`<details class="recipe-catalog"><summary>All other recipes (${listed.length})</summary><div class="build-recipes">${listed.map(recipeLine).join('')}</div></details>`:''}</section>`:'';
  const columns=DIVISION_IDS.filter(id=>id==='logistics'||divisionCount(build,id)>0||build.mutations.some(boon=>boonMeta(boon).division===id)).map(id=>{
    const d=DIVISIONS[id], count=divisionCount(build,id), online=count>=RESONANCE_THRESHOLD;
    const owned=build.mutations.filter(boon=>boon!==weapon&&!capstoneIds.some(capstone=>capstone===boon)&&boonMeta(boon).division===id).map(boon=>{
      const m=MUTATION_CATALOG[boon], rank=rankOf(build,boon);
      return `<li title="${escapeHtml(fittedCardName(build,boon)+' · '+boonDescription(boon,build))}">${icon(boonIcon(m))}<span>${escapeHtml(fittedCardName(build,boon))}</span><small>${rarityPill(rank.tier)} ${levelPips(rank.level)}${credit(`boon:${boon}`)}</small></li>`;
    });
    return `<section style="--division:${d.color}"><h3>${d.short}</h3><b>${online?'Resonance online':`Resonance ${count}/${RESONANCE_THRESHOLD}`}</b>${online?`<p>${escapeHtml(d.resonance)}</p>`:''}<ul>${owned.join('')}</ul></section>`;
  }).join('');
  const station=Object.values(STATIONS).map(({tool,name,color})=>{
    const card=stationCard(tool);
    return stationCards.includes(tool)&&card?.kind==='station-tool'
      ? `<section class="build-capstones loadout-station" style="--division:${color}"><h3>${icon('loadout')} ${name}</h3><p><b>${card.definition.name}</b> · ${isPayableStationCard(tool)?card.definition.action:'Cannot fire in this version.'}</p></section>`:'';
  }).join('');
  const ownedLinks=stationRecipes.filter(recipe=>recipe.owned).map(recipe=>recipe.link.name);
  const pinned=stationRecipes.find(recipe=>recipe.id===game.expedition.run.recipePin);
  const preview=pinned??nearest[0];
  const previewName=preview&&('link' in preview?preview.link.name:MUTATION_CATALOG[preview.id].name);
  let previewState=preview?.away;
  if(preview&&'link' in preview&&!preview.owned){
    const missing=preview.needs[0];
    if(!missing)previewState=pinned?'Ready':'Ready, pin it';
    else if(!missing.startsWith('Sector '))previewState=`Needs ${missing.replace(/^Needs /i,'')}`;
  }
  const mapSummary=previewName&&previewState?`${pinned?'Pinned · ':''}${previewName} · ${previewState}`:'Explore Cross-links and Singulars';
  const silent=dormantCards(build);
  const heldLinks=(!recap&&ownedLinks.length?`<p class="loadout-station-links"><b>Station links</b> · ${ownedLinks.map(escapeHtml).join(' · ')}</p>`:'')+
    (!recap&&silent.length?`<p class="loadout-station-links"><b>Cannot fire in this version</b> · ${silent.map(escapeHtml).join(' · ')}</p>`:'');
  return `<div class="division-loadout"><div class="build-sockets">${slots}</div>${recap?capstones:recipePursuit(game,build,game.node.depth)}<div class="build-divisions">${columns}</div>${station}${heldLinks}${!recap&&capstones?`<details class="loadout-recipes"><summary>${escapeHtml(mapSummary)} <small>· Recipe map</small></summary>${capstones}</details>` : ''}</div>`;
}

function pauseWeapons(game: DepthGame): string {
  const {weapon, ammo} = getWeaponInventory(game);
  const ids = Object.keys(WEAPON_JOBS) as WeaponId[];
  return `<section class="pause-weapons">
    <div class="pause-weapon-picker" aria-label="Inspect weapons">${ids.map((id, index) =>
      `<button type="button" id="inspect-weapon-${id}" data-weapon="${id}" aria-controls="pause-weapon-${id}" aria-pressed="${id === weapon}"><kbd>${index + 1}</kbd> ${WEAPONS[id].label}</button>`
    ).join('')}</div>
    ${ids.map(id => `<article class="pause-weapon-detail" id="pause-weapon-${id}" ${id === weapon ? '' : 'hidden'}>
      ${studioImage(`weapon-${id}`, 'pause-weapon-art')}
      <div><h3>${WEAPONS[id].label}</h3><p>${WEAPON_JOBS[id]}</p>
      <p class="weapon-ammo" aria-label="${ammo[id].magazine} loaded, ${ammo[id].reserve === -1 ? 'unlimited' : ammo[id].reserve} reserve"><strong>${ammo[id].magazine}</strong><span>/ ${ammo[id].reserve === -1 ? '∞' : ammo[id].reserve}</span></p></div>
    </article>`).join('')}
  </section>`;
}

export function buildRecap(game: DepthGame): string {
  return `<div class="build-recap">${buildIcons(game,true)}</div>`;
}

export type PauseTab = 'resume'|'loadout'|'weapons'|'settings'|'controls';
export function pauseScreen(game: DepthGame, active: PauseTab, settings: string, graphicsLost: boolean): string {
  const room = ROOM_TEMPLATES[game.node.templateId].name;
  const note = game.checkpointWarning || (game.checkpointNote.startsWith('Checkpoint saved') ? 'Checkpoint saved · leaving resumes last room boundary' : 'No checkpoint yet · clear this room to save');
  const resume = `<div class="resume-content">${marinePortrait(getAbilities(game)?.rig??'breacher','pause-marine')}<div class="resume-coordinate">${serial(game.node.depth+1)}<span>/ ${total(game)}<small>SECTORS</small></span></div><div><h3>${room}</h3><p class="resume-run-state">${game.combat.snapshot.health} health · ${game.combat.snapshot.credits} credits · ${game.expedition.build.mutations.length} boons</p><p>${escapeHtml(game.storyRoom?game.storyStatus:'')}</p><p>${escapeHtml(game.storyRoom?.objective??'')}</p></div></div>${pauseRoomRecords(game)}`;
  const panel = active==='resume'?resume:active==='loadout'?buildIcons(game):active==='weapons'?pauseWeapons(game):active==='settings'?settings:controlsScreen();
  return `<section class="panel pause-panel screen-enter"><div class="screen-heading"><h2>${graphicsLost?'Restoring graphics…':'Paused'}</h2><span class="pause-location">${icon('pause')} ${serial(game.node.depth+1)} / ${total(game)} · ${room}</span></div><div class="pause-tabs" role="tablist" aria-label="Pause menu">${(['resume','loadout','weapons','settings','controls'] as const).map(tab=>`<button id="tab-${tab}" role="tab" data-tab="${tab}" data-pause-tab="${tab}" aria-selected="${active===tab}" aria-controls="pause-tabpanel" tabindex="${active===tab?'0':'-1'}">${tab}</button>`).join('')}</div><div id="pause-tabpanel" role="tabpanel" aria-labelledby="tab-${active}" tabindex="0">${panel}</div><footer class="pause-footer"><button id="resume" class="primary" ${graphicsLost?'disabled':''}>Resume ${arrow()}</button>${graphicsLost?'<button id="recover" class="secondary">Reload game</button>':''}<button id="menu" class="quiet">Return to title ${arrow()}</button><p class="save-note" role="status" title="${escapeHtml(game.checkpointNote)}">${escapeHtml(note)}</p></footer></section>`;
}

/** Destruction is only ever dispatched from the visible, explicit consent button. */
export function destroyScreen(): string {
  return `<section class="panel result-panel destroy-panel screen-enter">${icon('warning','destroy-emblem')}${tag('MANUAL CONTROL / OVERLOAD NOT ARMED')}<h2>Destroy the Ship?</h2><p class="panel-intro">The passengers are alive. Overload will kill them and you. New Earth has received the warning.</p><div class="destroy-divider"></div><button id="destroy-ship" class="primary">Destroy ship</button><button id="menu" class="secondary destroy-alternative">Not yet · return to title</button></section>`;
}

function resultsRunRecord(game: DepthGame) {
  const run=game.expedition.run, header=runHeader(run);
  if(!header)return '';
  const decisions=Object.entries(run.junctions??{}).map(([key,choice])=>{
    const depth=Number(key);
    const names:Readonly<Record<number,string>>={3:'Early salvage',7:'Field requisition',11:'Field workshop'};
    if(depth===3&&run.guardianRoute){
      const route=GUARDIAN_ROUTES[run.guardianRoute];
      return `<li>${route.name} · Coolant Plant · ${route.fight}</li>`;
    }
    const name=choice==='salvage'?names[depth]:depth===fieldWorkshopDepth+1?'Field infirmary':depth===3?'Emergency supply locker':depth===18?'Protected passage':'Stay on mission';
    return `<li>Sector ${depth+1} · ${escapeHtml(name)} · ${escapeHtml(getRoomOpening(game,depth,choice==='salvage')??'')}</li>`;
  });
  const contract=run.contract;
  return `<section class="run-record" aria-label="Expedition record"><h3>${escapeHtml(header)}</h3>
    ${decisions.length?`<ul>${decisions.join('')}</ul>`:''}
    ${contract?`<p>${escapeHtml(contractFor(run.seed).name)} · ${contract.earned}/3 payouts earned</p>`:''}
  </section>`;
}

/** One plan for the next run: a capstone the player has never held comes first, then the one this build came nearest to, with what it still needed. */
function goalPlan(game:DepthGame, record:FieldRecord, prefer?:CoreDivisionId) {
  const {build}=game.expedition, list=(items:string[])=>items.length>1?`${items.slice(0,-1).join(', ')} and ${items.at(-1)}`:items[0];
  const candidates=FIELD_CAPSTONES.filter(id=>!build.mutations.includes(id)).map((id,order)=>{
    const shortfall=capstoneShortfall(id,build,game.node.depth);
    return {id,order,...shortfall,total:shortfall.picks+shortfall.other.length,found:Object.hasOwn(record.capstones,id)||record.taken.includes(id)};
  }).sort((a,b)=>Number(a.found)-Number(b.found)||a.total-b.total||a.order-b.order);
  // A short run has nothing within reach: it still gets one step, the first requirement of the nearest capstone.
  // A liaison recruited by this run steers the plan to a capstone it serves, when one is within reach.
  const near=candidates.filter(item=>item.total<=3), goal=near.find(item=>prefer!==undefined&&(item.source===prefer||boonMeta(item.id).partner===prefer))??near[0]??candidates[0];
  if(!goal)return undefined;
  const boon=MUTATION_CATALOG[goal.id], division=DIVISIONS[goal.source], partner=DIVISIONS[boonMeta(goal.id).partner??goal.source];
  // Every requirement met and still not owned: it was never drawn. A Guardian Cache shows one eligible capstone of its own Division, its Singular before a Cross-link.
  const plan=!near.length?`First step toward ${boon.name}: ${[...goal.needs,...goal.other][0]}`:goal.total?`${boon.name} needed ${list([...goal.needs,...goal.other])}`:partner===division?`${boon.name} was ready: ${withArticle(division.short)} Cache can draw it, and ${withArticle(division.short)} Guardian Cache always shows it`:`${boon.name} was ready: ${withArticle(division.short)} or ${partner.short} Cache can draw it. A Guardian Cache of either Division always shows one ready capstone, its Singular before a Cross-link`;
  // A liaison for a Division the plan is short of comes first. Failing that, a liaison for the recipe's other Division secures that half,
  // and the text says which half it is, so the plan and the restart button never point at different Divisions. A just-recruited one is preferred.
  const progress=liaisonProgress(record), unlocked=(ids:readonly CoreDivisionId[])=>[...ids].sort((a,b)=>Number(b===prefer)-Number(a===prefer)).find(id=>progress[id].unlocked);
  const pair=[...new Set([goal.source,boonMeta(goal.id).partner??goal.source])].filter((id):id is CoreDivisionId=>CORE_DIVISION_IDS.some(core=>core===id));
  // A legacy rig preset restarts without a Liaison, so its goal gives no Liaison advice either.
  const preset=!!game.expedition.build.rig, missing=preset?undefined:unlocked(goal.short), half=preset||missing?undefined:unlocked(pair), liaison=missing??half;
  const tactical=liaison?ABILITY_CATALOG[RIG_CATALOG[liaison].abilities.tactical].name:'', name=liaison?DIVISIONS[liaison].short:'';
  // A liaison puts its Tactical in the Starting Cache; the player still picks it. "Half" is only said of a two-Division recipe.
  const guidance=missing?` Your ${name} liaison puts ${tactical} in your Starting Cache and keeps ${name} signals on offer until its Resonance.`
    :half?(goal.short.length?` Take ${DIVISIONS[goal.short[0]].short} signals early: that is the half this run was missing. Your ${name} liaison covers the ${name} half.`:` Your ${name} liaison puts ${tactical} in your Starting Cache: pick it to rebuild ${partner!==division?`the ${name} half`:'this recipe'}.`)
    :goal.short.length?` Take ${DIVISIONS[goal.short[0]].short} signals early.`:'';
  return {liaison,html:`<div class="next-goal" style="--division-a:${division.color};--division-b:${partner.color}"><small>Next expedition${goal.found?'':' · undiscovered'}</small><b>${escapeHtml(plan)}</b><span>${escapeHtml(playerFacingText(boon.whatChanges??boon.description)+guidance+(boonMeta(goal.id).partner==='logistics'&&logisticsCardCount(game.expedition.build)<LOGISTICS_LINK_THRESHOLD?' Take a Logistics signal when one is offered.':''))}</span></div>`};
}
const nextGoal=(game:DepthGame, record:FieldRecord, prefer?:CoreDivisionId)=>goalPlan(game,record,prefer)?.html??'';
function hasUnfinishedPin(game:DepthGame):boolean {
  const {run,build}=game.expedition;
  return !!run.recipePin&&!build.stationCards?.includes(run.recipePin);
}
/** The liaison the debrief's goal names, when the restart should switch to it. The button label and the Mission Profile it opens both read this, so they cannot differ. */
export function debriefLiaison(game:DepthGame, record?:FieldRecord, change?:ReturnType<typeof recordRunEnd>):CoreDivisionId|undefined {
  if(!record||hasUnfinishedPin(game)||game.expedition.build.rig||game.status!=='dead'&&game.status!=='complete')return undefined;
  const liaison=goalPlan(game,record,change?.newLiaisons[0])?.liaison;
  return liaison&&liaison!==game.expedition.run.liaison?liaison:undefined;
}
function fieldRecordRecap(game:DepthGame, record:FieldRecord, change?:ReturnType<typeof recordRunEnd>, withGoal=true):string {
  const discoveries=change?[...change.newCapstones.map(id=>MUTATION_CATALOG[id].name),...change.newAbilities.map(id=>ABILITY_CATALOG[id as keyof typeof ABILITY_CATALOG].name),...change.newBoons.map(id=>stationCard(id)?.definition.name??MUTATION_CATALOG[id as keyof typeof MUTATION_CATALOG].name)]:[];
  const progress=liaisonProgress(record), closest=CORE_DIVISION_IDS.filter(id=>!progress[id].unlocked).sort((a,b)=>progress[b].count-progress[a].count)[0];
  const lines=[
    ...(change?.newLiaisons.length?change.newLiaisons.map(id=>`New liaison: ${DIVISIONS[id].name}. Your Starting Cache can now always offer ${ABILITY_CATALOG[RIG_CATALOG[id].abilities.tactical].name}.`):closest?[`${DIVISIONS[closest].name} liaison: ${progress[closest].count} / ${LIAISON_THRESHOLD} cards taken`]:[]),
    ...(change?.bestSector?[`New best · Sector ${record.bestSector}`]:[]),
    ...(change?.capstoneRecords.map(id=>{const count=record.capstones[id]!.best;return `${MUTATION_CATALOG[id].name} · ${count} ${CAPSTONE_FACTS[id][count===1?0:1]} · new record`;})??[]),
    ...discoveries.map(name=>`New · ${name} discovered`),
  ];
  return `<section class="field-record" aria-label="Field record">${withGoal?nextGoal(game,record,change?.newLiaisons[0]):''}<div class="field-record-head"><b>Field record</b><span>${fieldRecordTotals(record)}</span></div>${lines.length?`<ul>${lines.slice(0,4).map(line=>`<li>${escapeHtml(line)}</li>`).join('')}</ul>`:''}${lines.length>4?`<details class="field-record-more"><summary>${lines.length-4} more</summary><ul>${lines.slice(4).map(line=>`<li>${escapeHtml(line)}</li>`).join('')}</ul></details>`:''}</section>`;
}

export function resultsScreen(game: DepthGame, fieldRecord?:FieldRecord, fieldChange?:ReturnType<typeof recordRunEnd>, stationOfferState:'unknown'|'unseen'|'shown'='unknown', shownStationLinks:ReadonlySet<StationLinkId>=new Set()): string {
  const stationCards=game.expedition.build.stationCards??[];
  const stationLines=stationLinks(STATION_CATALOG_EDITION).map(link=>{
    const missing=stationLinkChecklist(link.id,game.expedition.build,game.node.depth).filter(row=>!row.met);
    const held=stationCards.includes(link.id), fired=game.combat.protocolTriggers[link.id]??0;
    const issuing=stationForLink(link), stationName=STATIONS[issuing].name;
    const other=link.sources.find(source=>source!==issuing)!;
    const partner=isStationId(other)?STATIONS[other].name:DIVISIONS[other].short;
    const state=shownStationLinks.has(link.id)?'shown':stationOfferState;
    const last = getClosingLessons(game).some(lesson=>lesson.id===link.id) ? undefined : game.protocolOutcome(link.id);
    const move = lastStationMove(game,link.id,game.expedition.build);
    const line=held?fired?`Fired ${fired} time${fired===1?'':'s'}${last?` · ${last} · ${move}`:''}`:`Held but never used. ${stationMove(link.id,game.expedition.build)}`:missing.length?`Missing part: ${missing.map(row=>row.label).join(', ')}`:state==='shown'?'Offered this session but not taken.':state==='unseen'?`Ready but not offered. A ${stationName} signal naming ${link.name} guarantees it.${isStationId(other)?' A named '+partner+' signal can also guarantee it.':' A '+partner+' Cache can draw it.'}`:`Ready for a ${stationName} or ${partner} Cache.`;
    return {held,html:`<p data-station-debrief="${link.id}"><b>${link.name}</b> · ${escapeHtml(line)}</p>`};
  });
  const stationDebrief=stationLines.map(line=>line.html).join('');
  const dormantDebrief=dormantCards(game.expedition.build).map(name=>`<p data-station-debrief="dormant"><b>${escapeHtml(name)}</b> · Earned in an earlier version. It cannot fire in this one.</p>`).join('');
  const padDebrief=dormantDebrief+(stationCards.includes('return-pad')?`<p data-station-debrief="return-pad"><b>Return Pad</b> · ${escapeHtml(returnPadRole(game))} · Dash away, then walk back onto the pad.</p>`:'');
  const complete=game.status==='complete', stats=getRunStats(game), rig=getAbilities(game)?.rig;
  const format = (value: number) => escapeHtml(formatDamage(value));
  const elapsedSeconds=Math.floor(Object.values(stats.roomTimeMs).reduce((sum,ms)=>sum+ms,0)/1000);
  const time=`${Math.floor(elapsedSeconds/60)}:${String(elapsedSeconds%60).padStart(2,'0')}`;
  const uses=ABILITY_SLOTS.reduce((sum,slot)=>sum+stats.abilityUses[slot],0);
  const damage=Object.values(stats.damageDealt).reduce((sum,value)=>sum+value,0);
  const credit=getDamageCredit(game,'run').slice(0,8), leader=credit[0];
  // The closed summary names the three biggest contributors, so the credit is read without opening anything.
  const creditLine=leader?` · top damage: ${credit.slice(0,3).filter(row=>row.share>=.05||row===leader).map(row=>`${escapeHtml(row.name)} ${Math.round(row.share*100)}%`).join(' · ')}`:'';
  const suit=getSuitCredit(game,'run').slice(0,3);
  // A new card whose first payoff came as the run ended is named here, since the fight never showed it.
  const closingLessons=getClosingLessons(game);
  const closingLine=closingLessons.length?'<div class="record-first-payment" role="status">'+closingLessons.map(lesson=>`<p><strong>This expedition</strong> · ${escapeHtml(lesson.text)}</p>`).join('')+'</div>':'';
  const unread=unreadCards(game).filter(name=>!closingLessons.some(lesson=>lesson.cardName===name)), unreadLine=unread.length?`<p class="damage-credit-suit damage-credit-unread">First worked as the run ended: ${unread.map(name=>escapeHtml(name)).join(' · ')}</p>`:'';
  const suitLine=suit.length?`<p class="damage-credit-suit">Restored by your cards: ${suit.map(row=>`${escapeHtml(row.name)} ${format(row.amount)} ${row.kind}`).join(' · ')}</p>`:'';
  const creditList=leader||suit.length||unread.length?`<section class="damage-credit"><h3>What did the work</h3>${leader?`<ol>${credit.map(row=>`<li><span>${escapeHtml(row.name)}</span><span class="damage-credit-track" aria-hidden="true"><i style="width:${100*row.amount/leader.amount}%;background:${row.tint??(row.division?DIVISIONS[row.division].color:'var(--muted)')}"></i></span><span>${format(row.amount)} · ${Math.round(row.share*100)}%</span></li>`).join('')}</ol>`:''}${suitLine}${unreadLine}</section>`:'';

  const cell=(id:string,value:string,label:string,detail='')=>`<div data-stat="${id}"><b>${value}</b><span>${label}</span>${detail?`<small class="stat-detail">${detail}</small>`:''}</div>`;
  // A Division Protocol run redrafts from the first Cache, so both restarts begin a new expedition: the first at once, the second after the difficulty screen.
  const legacyRig=!!game.expedition.build.rig;
  // The restart offers the liaison the goal can use (or the one just recruited), unless this run already had it.
  const recruited=legacyRig?undefined:debriefLiaison(game,fieldRecord,fieldChange);
  // The Mission Profile holds the difficulty and, after the first ended run, the liaison: the button names what it leads to.
  const profile=complete?(recruited?`Play again with the ${DIVISIONS[recruited].short} liaison`:'Play again'):legacyRig?'New expedition':recruited?`${fieldChange?.newLiaisons.includes(recruited)?'Try':'Start with'} the ${DIVISIONS[recruited].short} liaison`:fieldRecord?.runs?'Change difficulty or liaison':'Change difficulty';
  const actions=`<div class="result-actions">${complete?'':`<button id="retry-rig" class="${recruited?'secondary':'primary'}">${legacyRig?'Retry expedition':'New expedition'}</button>`}<button id="start" class="${complete||recruited?'primary':'secondary'}">${profile} ${arrow()}</button><button id="menu" class="quiet">Return to title</button></div>`;
  const goalFirst=!complete&&fieldRecord&&!game.expedition.run.recipePin?`<div class="field-record field-record-goal">${nextGoal(game,fieldRecord,fieldChange?.newLiaisons[0])}</div>`:'';
  const focusPin=complete&&hasUnfinishedPin(game);
  // The next-run panel and its question need the primary screen: it keeps the lines for cards the player held,
  // and the other recipes (and, after a win, the build) move into the details below.
  const aside=debriefRecipe(game,shownStationLinks);
  const heldDebrief=stationLines.filter(line=>line.held).map(line=>line.html).join('');
  const otherDebrief=stationLines.filter(line=>!line.held).map(line=>line.html).join('');
  const primaryDebrief=focusPin?'':padDebrief+(aside?heldDebrief:stationDebrief);
  const foldedDebrief=focusPin?padDebrief+stationDebrief:aside?otherDebrief:'';
  const foldBuild=complete&&(focusPin||!!aside);
  return `<section class="panel result-panel debrief-panel screen-enter" data-outcome="${complete?'complete':'dead'}">${complete?completionEnding(game)+closingLine:`<header class="debrief-heading"><div>${tag(`SIGNAL LOST · SECTOR ${serial(game.node.depth+1)}`)}<h2>Expedition Lost</h2></div><div class="debrief-rig" data-element="${rig?RIG_CATALOG[rig].element:'kinetic'}">${marinePortrait(rig??'breacher')}<span>MARINE<small>COMBAT RECORD</small></span></div></header>${closingLine}${goalFirst}${incomingDamageReport(game,stats,actions)}`}${aside}${fieldRecord?fieldRecordRecap(game,fieldRecord,fieldChange,complete&&!focusPin):''}${complete?actions+(foldBuild?'':buildRecap(game)):''}${resultsRunRecord(game)}${primaryDebrief}<details class="result-details"><summary><span class="damage-credit-summary">Damage dealt &amp; expedition build${creditLine}</span></summary>${creditList}${foldedDebrief}${complete&&!foldBuild?'':buildRecap(game)}<div class="result-stats hero-stats">${cell('rooms',`${game.expedition.run.completedNodeIds.length}<small>/${total(game)}</small>`,'SECTORS CLEARED')}${cell('kills',format(stats.kills.total),'HOSTILES ELIMINATED')}${cell('time',time,'COMBAT TIME')}${cell('damage',format(damage),'DAMAGE DEALT')}</div><div class="debrief-telemetry"><section class="damage-summary"><div class="telemetry-heading">${tag('DAMAGE COMPOSITION')}<span>${format(damage)} TOTAL</span></div><div class="damage-source-bar" role="img" aria-label="${Object.entries(stats.damageDealt).map(([source,value])=>`${source} ${format(value)}`).join(', ')}">${Object.entries(stats.damageDealt).filter(([,value])=>value>0).map(([source,value])=>`<i data-damage-source="${source}" style="flex:${value/damage};min-width:3%"></i>`).join('')}</div><div class="damage-source-legend">${Object.entries(stats.damageDealt).map(([source,value])=>cell(source,format(value),source.toUpperCase())).join('')}</div></section><details class="combat-ledger"><summary>Combat and economy details</summary><div class="secondary-stat-groups"><section><h3>Combat</h3><div class="result-secondary">${cell('accuracy',stats.shotsFired?`${Math.round(stats.shotsHit/stats.shotsFired*100)}%`:'—','ACCURACY')}${cell('shots',format(stats.shotsFired),'SHOTS FIRED',`${format(stats.shotsHit)} confirmed hits`)}${cell('taken',format(stats.damageTaken),'DAMAGE TAKEN',stats.selfBlastDamage?`${format(stats.selfBlastDamage)} from your own blast`:'')}${cell('multi-kill',format(stats.highestMultiKill),'BEST MULTI-KILL')}</div></section><section><h3>Abilities &amp; economy</h3><div class="result-secondary">${cell('uses',format(uses),'ABILITY USES',ABILITY_SLOTS.map(slot=>`${ABILITY_KEYS[slot]} ${stats.abilityUses[slot]}`).join(' · '))}${cell('overdrives',format(stats.overdrivesUsed),'OVERDRIVES')}${cell('credits',format(stats.creditsEarned),'CREDITS EARNED')}${cell('boons',String(game.expedition.build.mutations.length),'BOONS')}</div></section></div></details></div></details></section>`;
}

/** Recovery templates keep system messaging consistent when the bootstrap needs them. */
