import {orderJunction} from '../../game/roguelike/orderJunctions';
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
import {ABILITY_CATALOG, ABILITY_KEYS, ABILITY_SLOTS, RIG_CATALOG, RIG_IDS} from '../../game/abilities/catalog';
import type {RigId} from '../../game/abilities/contract';
import {familyCount} from '../../game/roguelike/builds';
import {boonHint, pathFor} from '../../game/roguelike/boonPaths';
import {MUTATION_CATALOG, type MutationDefinition} from '../../game/roguelike/mutationCatalog';
import {expeditionRewardOffers, rerollCost} from '../../game/roguelike/expedition';
import {progressionFor} from '../../game/roguelike/progression';
import {generateRun, ROOM_KIND_LABELS, ROOM_REWARD_LABELS, runLength} from '../../game/roguelike/run';
import {ROOM_TEMPLATES} from '../../game/roguelike/roomTemplates';
import {contractFor, CONTRACT_ENDS} from '../../game/roguelike/contracts';
import {junctionConsequence, runHeader} from '../../game/roguelike/shipConditions';
import {routeVignette} from './routeVignettes';
import {storyRoomFor} from '../../game/roguelike/storyRooms';
import {getWeaponInventory, getAbilities, getRunStats, getRoomOpening, getRouteThreat, getShipCondition} from '../gameAdapter';
import {icon} from '../icons';
import {boonElement, boonIcon, boonPath, boonRuleLabel} from '../boonPresentation';
import {boonChips} from '../boonChips';
import {boonBenefit, boonNumbers} from '../boonBenefits';
import {rewardArt} from '../rewardArt';
import {formatDistance, playerFacingText, playerFacingStat} from '../units';
import {serviceArt} from './serviceArt';
import {abilityVignette, transformationPreview, supplyTransformation, boonSchematic} from './abilityVignettes';
import {completionEnding, incomingDamageReport} from './damageReport';
import {pauseRoomRecords} from '../storyPresentation';
import {rigPortrait, marinePortrait, RIG_FANTASIES} from './rigPortraits';

/** Text coming from snapshots or saved state must never become HTML. */

const tag = (text: string) => `<span class="eyebrow">${text}</span>`;
const arrow = () => icon('arrow', 'screen-arrow');
const total = (game: DepthGame) => runLength(game.expedition.run.version);
const serial = (value: number) => String(value).padStart(2, '0');
const profiles: Readonly<Record<RigId, readonly [number, number, number]>> = {
  breacher: [2, 3, 2], cryo: [3, 2, 2], pyro: [1, 3, 3], arc: [3, 2, 3],
};
/** Qualitative combat identity, rather than a damage or cooldown statistic. */
function rigProfile(id: RigId): string {
  const names = ['Control', 'Burst', 'Mobility'];
  return `<span class="rig-profile" aria-label="Playstyle: ${names.map((name,index)=>`${name} ${['','low','medium','high'][profiles[id][index]]}`).join(', ')}">${names.map((name,index)=>`<span><small>${name}</small><span class="rig-profile-pips" aria-hidden="true">${[1,2,3].map(level=>`<i class="${level<=profiles[id][index]?'lit':''}"></i>`).join('')}</span></span>`).join('')}</span>`;
}


/** Four glanceable cards with complete rules available to both focus and pointer. */
export function abilityPreview(rig: RigId, owned?: readonly string[]): string {
  return `<div class="ability-preview" role="region" aria-label="Ability manifest">${ABILITY_SLOTS.map(slot => {
    const ability = ABILITY_CATALOG[RIG_CATALOG[rig].abilities[slot]];
    const augments=(owned ?? []).filter(id=>{const boon=MUTATION_CATALOG[id as keyof typeof MUTATION_CATALOG];return augmentSlots[id]===slot&&(!boon?.rig||boon.rig===rig);});
    const statValue=(label:string,value:string)=>{
      if(slot==='dash'&&label==='Charges'&&augments.includes('reserve-thruster'))value=String(ability.charges+1);
      if(label==='Duration'&&augments.includes('reinforced-bulwark'))value=`${ability.durationMs/1000+2} s`;
      if(label==='Radius'&&augments.includes('napalm-triplet'))value='80';
      if(label==='Targets'&&augments.includes('forked-overload')&&ability.shape.kind==='chain')value=String(ability.shape.maxTargets+2);
      return playerFacingStat(label,value);
    };
    if (owned) {
      const change = augments.map(id => transformationPreview(id)).find(Boolean);
      const stats = ability.stats.map(stat => `${stat.label} ${statValue(stat.label,stat.value)}`).join(' · ');
      const briefing = augments.map(id => augmentChange(id,rig)).filter(Boolean).join(' · ');
      return `<article class="ability-detail equipped-ability" tabindex="0" data-element="${ability.element}">
        <header><kbd>${ABILITY_KEYS[slot]}</kbd><h3>${ability.name}</h3></header>
        ${change || abilityVignette(ability)}
        <p>${briefing || ability.summary}</p>
        <span class="ability-rules" role="tooltip">${playerFacingText(ability.description)}<br>${stats}</span>
      </article>`;
    }
    return `<article class="ability-detail" tabindex="0" data-element="${ability.element}" aria-label="${escapeHtml(`${ability.name}. ${playerFacingText(ability.description)}`)}"><header>${icon(ability.id,'ability-detail-icon')}<h3>${ability.name}</h3><kbd>${ABILITY_KEYS[slot]}</kbd></header><span class="ability-blueprint">${abilityVignette(ability)}</span><p>${ability.summary}</p>${augments.length?`<p class="ability-changed-value">${augments.map(id=>augmentChange(id,rig)).join(' · ')}</p>`:''}<dl>${ability.stats.map(stat=>`<div><dt>${stat.label}</dt><dd>${statValue(stat.label,stat.value)}</dd></div>`).join('')}</dl><span class="ability-rules" role="tooltip">${playerFacingText(ability.description)}</span></article>`;
  }).join('')}</div>`;
}

const RIG_EXAMPLES: Readonly<Record<RigId, string>> = {
  breacher: 'Ram a pursuer into your barricade.',
  cryo: 'Freeze a pack, then shoot it apart.',
  pyro: 'Sweep Flashfire across a crowded approach.',
  arc: 'Chain Overload through a tight cluster.',
};

/** One glanceable row: every ability with its icon, short name and key. */
function rigKitStrip(id: RigId): string {
  const rig = RIG_CATALOG[id];
  return `<ul class="rig-kit-strip" aria-label="Ability kit">${ABILITY_SLOTS.map(slot => {
    const ability = ABILITY_CATALOG[rig.abilities[slot]];
    return `<li>${icon(ability.id, 'rig-kit-icon')}<span>${ability.name}</span><kbd>${ABILITY_KEYS[slot]}</kbd></li>`;
  }).join('')}</ul>`;
}

export function rigScreen(selected: RigId, previous?: RigId): string {
  const rig = RIG_CATALOG[selected];
  const quick = previous ? `<button id="recommended-loadout" class="secondary">Repeat ${RIG_CATALOG[previous].name} ${arrow()}</button>` : '';
  const equip = `<button id="equip-rig" class="primary">Equip ${rig.name} ${arrow()}</button>`;
  return `<section class="panel rig-panel screen-enter" data-element="${rig.element}" aria-labelledby="rig-title"><div class="screen-heading"><h2 id="rig-title">Choose Combat Rig</h2><span class="keyboard-guide"><kbd>←→</kbd> Browse · <kbd>1–4</kbd> Select · <kbd>Enter</kbd> Confirm</span></div>
    <div class="rig-grid" role="group" aria-label="Combat rigs">${RIG_IDS.map((id,index)=>`<button class="rig-card ${id===selected?'selected':''}" data-rig="${id}" data-element="${RIG_CATALOG[id].element}" aria-pressed="${id===selected}"><span class="rig-number"><kbd>${index+1}</kbd></span>${icon(id,'rig-emblem')}<h3>${RIG_CATALOG[id].name}</h3><p>${RIG_CATALOG[id].tagline}</p>${rigProfile(id)}<span class="rig-path sr-only">${RIG_CATALOG[id].boonPath}</span></button>`).join('')}</div>
    <div class="rig-identity" data-element="${rig.element}">${rigPortrait(selected)}<div class="rig-identity-copy"><span class="eyebrow">${rig.name.toUpperCase()} · ${rig.element.toUpperCase()}</span><h3>${RIG_FANTASIES[selected]}</h3><p>${RIG_EXAMPLES[selected]}</p>${rigKitStrip(selected)}<div class="rig-actions">${equip}${quick}</div></div></div><details class="rig-inspect"><summary>Ability details</summary>${abilityPreview(selected)}</details></section>`;
}

const augmentSlots: Record<string, 'dash'|'tactical'|'power'|'overdrive'> = {'reserve-thruster':'dash','slide-loader':'dash','tactical-salvage':'tactical','drive-dynamo':'overdrive',afterquake:'tactical','reinforced-bulwark':'power','spreading-nova':'tactical','twin-glacier':'power','scorched-fan':'tactical','napalm-triplet':'power','forked-overload':'tactical','twin-pylon':'power','siege-plow':'power','fault-line':'tactical','ice-road':'power','meltdown-core':'overdrive','pilgrim-pylon':'power','live-wire':'tactical'};
/** Changed-value readout mirrors catalog augment rules without altering mechanics. */
function augmentChange(id: string, rig: RigId): string {
  const kit=RIG_CATALOG[rig].abilities;
  const tactical=ABILITY_CATALOG[kit.tactical],power=ABILITY_CATALOG[kit.power];
  const changes:Record<string,string>={
    'reserve-thruster':`${ABILITY_CATALOG[kit.dash].charges} → ${ABILITY_CATALOG[kit.dash].charges+1} dash charges`,
    'tactical-salvage':'−0.35 s cooldown per kill',
    'drive-dynamo':'+30% Overdrive generation',
    'slide-loader':'Dash → instant reserve reload',
    afterquake:'1 → 2 shockwaves · echo 35 damage',
    'reinforced-bulwark':`${power.durationMs/1000} → ${power.durationMs/1000+2} s · +100% health`,
    'spreading-nova':`+${formatDistance(20)} radius per chilled enemy · max +${formatDistance(100)}`,
    'twin-glacier':'1 → 2 ice walls',
    'scorched-fan':`Adds ${formatDistance(120)} fire pool · 2.5 s`,
    'napalm-triplet':`1 → 3 pools · ${formatDistance(120)} → ${formatDistance(80)} radius`,
    'forked-overload':`${tactical.shape.kind==='chain'?tactical.shape.maxTargets:6} → ${(tactical.shape.kind==='chain'?tactical.shape.maxTargets:6)+2} chain targets`,
    'twin-pylon':'1 → 2 linked pylons',
  };
  return changes[id]??MUTATION_CATALOG[id as keyof typeof MUTATION_CATALOG]?.whatChanges??'';
}

function augmentTarget(mutation: MutationDefinition, rig?: RigId): string {
  const passive=mutation.id==='shard-harvest'?{glyph:'cryo',label:'FROZEN KILLS'}:mutation.id==='ember-relay'?{glyph:'pyro',label:'FIRE ZONES'}:null;
  if(passive)return `<span class="augment-target">${icon(passive.glyph)}<span>MODIFIES <b>${passive.label}</b></span></span>`;
  const slot=augmentSlots[mutation.id], selected=mutation.rig??rig;
  if(!slot) return '';
  const ability=selected?ABILITY_CATALOG[RIG_CATALOG[selected].abilities[slot]]:null;
  return `<span class="augment-target">${icon(ability?.id??'loadout')}<span>MODIFIES <b>${ability?.name??slot.toUpperCase()}</b></span><kbd>${ABILITY_KEYS[slot]}</kbd></span>`;
}

function contractPayout(game: DepthGame) {
  const run=game.expedition.run;
  if(!run.contract||!CONTRACT_ENDS.some(depth=>depth===game.node.depth))return '';
  const contract=contractFor(run.seed);
  const detail=run.contract.lastPayout?contract.reward:'Objective missed this act';
  return `<p class="panel-intro">${escapeHtml(contract.name)} · ${escapeHtml(detail)}</p>`;
}

/** Card eyebrow: element set for boons, owning rig for augments. */
function boonType(mutation: MutationDefinition, rig?: RigId): string {
  if (!mutation.abilityOnly) return `${mutation.family} Boon`;
  const owner = mutation.rig ?? rig;
  return owner ? `${RIG_CATALOG[owner].name} Augment` : 'Ability Augment';
}

export function draftScreen(game: DepthGame): string {
  const offers = expeditionRewardOffers(game.expedition);
  const rig = getAbilities(game)?.rig ?? undefined;
  const cost = rerollCost(game.expedition);
  const exhausted = (game.expedition.run.draftRoll??0)>=2;
  const card = (mutation: MutationDefinition, index: number) => `<button class="choice-card ${mutation.rarity}" data-family="${mutation.family}" data-element="${boonElement(mutation)}" data-path="${pathFor(mutation.id)?.name??mutation.family}" data-mutation="${mutation.id}" data-risk="${mutation.risk===true}" data-augment="${mutation.abilityOnly===true}" data-augment-rig="${mutation.rig??'universal'}" aria-describedby="benefit-${mutation.id} numbers-${mutation.id}" style="--reveal-order:${index}">
      ${rewardArt(mutation)}<span class="boon-card-top">${icon(boonIcon(mutation),'boon-emblem')}<span class="boon-rarity ui-chip">${mutation.rarity}</span><kbd>${index+1}</kbd></span>
      <span class="boon-card-body"><span class="reward-taxonomy">${escapeHtml(boonType(mutation,rig))}</span><h3>${mutation.name}</h3><p class="boon-benefit" id="benefit-${mutation.id}">${boonBenefit(mutation)}</p><p class="boon-numbers" id="numbers-${mutation.id}">${boonNumbers(mutation)}</p></span>
      <span class="boon-schematic">${boonSchematic(mutation.id, rig)}</span>
      <span class="boon-inspect-detail" role="tooltip"><span class="eyebrow">EXACT VALUES / ${mutation.name}</span>${mutation.abilityOnly?augmentTarget(mutation,rig):''}${transformationPreview(mutation.id)}<p>${playerFacingText(mutation.description)}</p>${boonChips(mutation,familyCount(game.expedition.build,mutation.family))}<span class="boon-condition"><span>${boonRuleLabel(mutation)}</span>${playerFacingText(mutation.tradeoff)}</span><span class="boon-hint">${icon('check')}${boonHint(mutation,game.expedition.build)}</span><small>Press I or Esc to close.</small></span>
    </button>`;
  return `<section class="panel choice-panel draft-panel screen-enter" data-draft-kind="${offers.filter(offer=>offer.abilityOnly).length>offers.length/2?'augment':'boon'}"><div class="screen-heading"><div>${tag(`SECTOR ${serial(game.node.depth+1)} / ${total(game)}`)}<h2>Select Boon</h2>${contractPayout(game)}</div><span class="credit-balance" role="status" aria-label="${game.combat.snapshot.credits} credits">${icon('credits')}<b>${game.combat.snapshot.credits}</b> CR</span></div>
    <div class="choice-grid">${offers.map(card).join('')}</div>
    <div class="reward-footer"><span class="footer-shortcuts"><kbd>1–3</kbd> Choose · <kbd>I</kbd> Details · <kbd>R</kbd> Reroll</span><button id="reroll" class="secondary" ${game.expedition.run.version===1||exhausted||game.combat.snapshot.credits<cost?'disabled':''}>${exhausted?'No rerolls left':`Reroll · ${cost} CR`}</button></div></section>`;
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
    'rig-return':SERVICE_CATALOG['rig-return'].description,
    'route-ammo':SERVICE_CATALOG['route-ammo'].description,
  };
  const plural = (count: number, one: string, many = `${one}s`) => count === 1 ? one : many;
  const grenades = Math.min(2,6-projection.resources.find(row=>row.id==='grenades')!.free);
  const gains: Record<(typeof SERVICE_IDS)[number], string> = {
    heal: `+${gain('health','heal')} HP`, armor: `+${gain('armor','armor')} Armor`, ammo: `+${ammo.reduce((sum,n)=>sum+n,0)} Rounds`,
    medkit: '+1 Medkit', grenade: `+${grenades} ${plural(grenades,'Grenade')}`, reroll: '+1 Reroll', upgrade: '+1 Upgrade',
    revive: '+1 Revive', 'route-ammo': '', 'rig-return': '',
  };
  const pair=game.returningRigAugments;
  const rig=game.expedition.build.rig??'breacher';
  const chosen=run.service?.nodeId===run.currentNodeId&&run.service.purchases.includes('rig-return')
    ? TRANSFORMATIVE_AUGMENT_PAIRS[rig].find(id=>game.expedition.build.mutations.includes(id))
    : undefined;
  const services=(upgradesOnly:boolean)=>SERVICE_IDS.filter(id=>id!=='route-ammo'&&id!=='rig-return'&&(id==='upgrade')===upgradesOnly&&(id!=='revive'||game.node.depth===18&&run.version===3))
    .flatMap<{id:(typeof SERVICE_IDS)[number];upgrade?:typeof upgrades[number]}>(id=>id==='upgrade'&&upgrades.length?upgrades.map(upgrade=>({id,upgrade})): [{id,upgrade:undefined}]);
  const cards=(items:ReturnType<typeof services>)=>items.map(({id,upgrade})=>{
    const cost=serviceCost(id,game.node.depth), stock=serviceStock(run,id), enabled=game.canPurchaseService(id,upgrade);
    const name=id==='upgrade'&&upgrade?`Upgrade ${MUTATION_CATALOG[upgrade].name}`:SERVICE_CATALOG[id].name;
    // Only states the credit counter cannot explain earn a pill.
    let status='';
    if(!stock) status='Sold out';
    else if(!enabled&&resources.credits>=cost) status=id==='upgrade'&&!upgrade?'No augment':id==='reroll'&&run.version===1?'Unavailable':'Full';
    const outcome=upgrade?playerFacingText(AUGMENT_UPGRADE_RULES[upgrade]??''):outcomes[id];
    const gainText=upgrade?outcome.replace(/\.$/,''):gains[id];
    return `<button id="purchase-${upgrade??id}" class="requisition-item" data-purchase="${id}" ${upgrade?`data-augment="${upgrade}"`: ''} title="${escapeHtml(outcome)}" ${enabled?'':'disabled'}>
      ${serviceArt(id)}
      <strong class="requisition-name">${escapeHtml(name)}</strong>
      ${status?`<span class="requisition-status">${status}${upgrade?` · ${escapeHtml(gainText)}`:''}</span>`:`<span class="requisition-gain">${escapeHtml(gainText)}</span>`}
      <span class="requisition-price">${cost} <small>CR</small></span>
    </button>`;
  }).join('');
  const stockGroup=(name:string, upgradesOnly:boolean)=>{
    const items=services(upgradesOnly);
    const hasReserveAmmo=!upgradesOnly&&!!routeSupply;
    const cheapest=Math.min(...items.map(({id})=>serviceCost(id,game.node.depth)),hasReserveAmmo?supplyCost:Infinity);
    const summary=pair.length===2||chosen?`<span class="stock-summary"> · from ${cheapest} CR</span>`:'';
    return `<section class="${upgradesOnly?'requisition-upgrades':''}" aria-label="${name}"><h3>${name}${summary}</h3><div class="requisition-grid">${cards(items)}</div></section>`;
  };
  const pairOption=(id:AugmentId)=>`<button id="purchase-${id}" class="supply-doctrine-option" data-purchase="rig-return" data-augment="${id}" ${game.canPurchaseService('rig-return',id)?'':'disabled'}>
    <strong>${escapeHtml(MUTATION_CATALOG[id].name)}</strong>
    <span>${escapeHtml(playerFacingText(MUTATION_CATALOG[id].whatChanges ?? MUTATION_CATALOG[id].description))}</span>
    ${supplyTransformation(id,'after')}
  </button>`;
  const pairRow=pair.length===2?`<section class="supply-doctrine" aria-label="Free · choose one">
    <h3>Free · choose one</h3>
    ${pairOption(pair[0])}
    <div class="supply-original"><small>Before</small>${pair.map(id=>supplyTransformation(id,'before')).join('')}</div>
    ${pairOption(pair[1])}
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
  return `<section class="panel requisition-panel screen-enter" aria-labelledby="requisition-title">
    <header class="requisition-header">
      <div>${tag(`SECTOR ${serial(game.node.depth+1)}`)}<h2 id="requisition-title">Supply Requisition</h2>${contractPayout(game)}</div>
      <div class="requisition-resources" role="status">${badge('health',resources.health,'health')}${badge('armor',resources.armor,'armor')}${badge('medkit',resources.medkits,'medkits')}${badge('grenade',resources.grenades,'grenades')}<span class="resource-badge requisition-credits" aria-label="${resources.credits} credits">${icon('credits')}<b>${resources.credits}</b> CR</span></div>
    </header>
    ${pairRow}
    <div class="service-shop requisition-groups" data-pair-pending="${pair.length===2||!!chosen}">
      ${stockGroup('Consumables',false)}
      ${stockGroup('Paid upgrades',true)}
      ${routeSupply}
    </div>
    <footer class="requisition-footer">
      <button id="claim" class="${pairRow?'secondary':'primary'}" ${pairRow?'disabled':''}>
        ${pairRow?'Choose one to continue':chosen?`Install ${escapeHtml(MUTATION_CATALOG[chosen].name)} and leave ${augmentTarget(MUTATION_CATALOG[chosen],rig)}`:allocated?'Leave supply stop':'Collect allocation and leave'} ${arrow()}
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

function orderConsequenceSketch(scene:'loader'|'perch'|'inspection'|'sterilization') {
  if(scene==='inspection'||scene==='sterilization'){
    const lane=scene==='inspection'?'M174 20H137L117 46':'M59 72H102L121 46';
    const head=scene==='inspection'?'m112 37 5 9 9-4':'m126 55-5-9-9 4';
    return blueprint(240,92,`<path class="sketch-room" d="M18 36h204v20H18zM62 12h134v18H62zM40 62h126v18H40z"/>
      <path class="sketch-axis" d="M18 46h204"/>
      <path class="sketch-lane" d="${lane}"/><path class="sketch-lane" d="${head}"/>
      <circle class="sketch-actor" cx="${scene==='inspection'?174:59}" cy="${scene==='inspection'?20:72}" r="4"/>`);
  }
  const lane=scene==='loader'
    ?'<path class="sketch-lane" d="M82 74V32m-7 8 7-8 7 8"/><rect class="sketch-cargo" x="74" y="49" width="16" height="14" rx="2"/>'
    :'<path class="sketch-lane" d="M160 46H46m8-6-8 6 8 6"/><circle class="sketch-actor" cx="164" cy="46" r="5"/>';
  return blueprint(240,92,`<path class="sketch-room" d="M28 12h62v22H28zm112 0h70v22h-70zM28 60h62v20H28zm112 0h70v20h-70z"/>
    <path class="sketch-axis" d="M12 46h216"/>
    <path class="sketch-pillar" d="M120 14v64"/>
    ${lane}`);
}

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
  const junction=orderJunction(run);
  if(junction){
    return `<section class="panel route-briefing screen-enter" aria-labelledby="route-title">
      <h2 id="route-title">Select Sector Order</h2>
      <div class="route-briefing-grid">${offers.map((offer,index)=>{
        const room=offer.id==='direct'?0:1;
        return `<div class="route-choice"><button id="route-option-${index}" class="route-option"
          data-route="${next.id}" data-detour="${offer.id}" data-inspected="${index===0}">
          <span class="route-option-visual">${junction.depth===5?orderConsequenceSketch(room===0?'loader':'perch'):orderConsequenceSketch(room===0?'inspection':'sterilization')}<kbd aria-hidden="true">${index+1}</kbd></span>
          <span class="route-option-copy">
            <strong class="route-option-title">${escapeHtml(offer.name)}</strong>
            <span class="route-option-terms" data-route-term="risk">${escapeHtml(offer.risk)}</span>
            <span class="route-option-subtitle">${escapeHtml(offer.reward)}</span>
            <span class="route-option-subtitle">${junction.consequence[room]}</span>
          </span>
        </button></div>`;
      }).join('')}</div>
    </section>`;
  }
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
      const rigId=game.expedition.build.rig;
      const capacitor=game.node.depth===17&&offer.id==='salvage'&&rigId
        ? ABILITY_CATALOG[RIG_CATALOG[rigId].abilities.overdrive].name : undefined;
      const base={destination:next,detour:offer.id,title:capacitor?`${capacitor} capacitor`:offer.name,risk:offer.risk,cost:offer.id==='salvage'?(workshop?180:game.node.depth===6?70:undefined):undefined,reward:capacitor?`Fully charge ${capacitor} on clear`:offer.reward,vignette:offer.id==='salvage'?({2:'cache',6:'armor',10:'upgrade',14:'warden-cache',17:rigId==='pyro'?'meltdown-capacitor':'capacitor'} as Record<number,string>)[game.node.depth]??'cache':workshop?'medicine':game.node.depth===17?'protected-passage':undefined};
      if(augments.length)return augments.map(augment=>({...base,augment,vignette:augment,title:`Upgrade ${MUTATION_CATALOG[augment].name}`,
        reward:playerFacingText(AUGMENT_UPGRADE_RULES[augment]??''),disabled:game.combat.snapshot.credits<180}));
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

/** Visible compact build, with complete boon rules on pointer hover or keyboard focus. */
export function buildIcons(game: DepthGame): string {
  const inventory = game.expedition.build.mutations;
  if (!inventory.length) return '<p class="build-empty">No augments or boons installed.</p>';
  return [true, false].map(augments => {
    const ids = inventory.filter(id => Boolean(MUTATION_CATALOG[id].abilityOnly) === augments);
    if (!ids.length) return '';
    const label = augments ? 'Augments' : 'Boons';
    return `<section class="installed-group"><h3>${label} <b>${ids.length}</b></h3><div class="owned-boons" aria-label="Installed ${label.toLowerCase()}">${ids.map(id => {
      const m=MUTATION_CATALOG[id];return `<article class="owned-boon" tabindex="0" data-family="${m.family}" data-element="${boonElement(m)}" data-boon="${m.id}" data-augment="${m.abilityOnly===true}" aria-label="${escapeHtml(`${m.name}. ${boonPath(m)}. ${playerFacingText(m.description)} ${playerFacingText(m.tradeoff)}. Counts toward ${m.family} set`)}">${rewardArt(m,true)}${icon(boonIcon(m))}<span class="owned-boon-name">${m.name}${game.expedition.build.augmentUpgrades?.includes(m.id as AugmentId)?' · UPGRADED':''}</span><span class="boon-tooltip" role="tooltip" data-element="${boonElement(m)}"><span>${boonPath(m)} / ${m.rarity}</span><h4>${m.name}</h4>${transformationPreview(m.id, game.expedition.build.augmentUpgrades?.includes(m.id as AugmentId))}<p>${playerFacingText(m.description)}</p>${game.expedition.build.augmentUpgrades?.includes(m.id as AugmentId)?`<p><b>Upgraded:</b> ${escapeHtml(AUGMENT_UPGRADE_RULES[m.id as AugmentId]??'')}</p>`:''}<small>${playerFacingText(m.tradeoff)}</small>${boonChips(m,familyCount(game.expedition.build,m.family))}</span></article>`;
    }).join('')}</div></section>`;
  }).join('');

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
  const rig=getAbilities(game)?.rig;
  return `<div class="build-recap">${rig?`<div class="loadout-rig" data-element="${RIG_CATALOG[rig].element}">${marinePortrait(rig)}<div><h3>${RIG_CATALOG[rig].name}</h3><p>Rig abilities</p></div></div>${abilityPreview(rig,game.expedition.build.mutations)}`:'<p class="screen-footnote">Standard marine loadout · weapon systems online.</p>'}${buildIcons(game)}</div>`;
}

export type PauseTab = 'resume'|'loadout'|'weapons'|'settings'|'controls';
export function pauseScreen(game: DepthGame, active: PauseTab, settings: string, graphicsLost: boolean): string {
  const room = ROOM_TEMPLATES[game.node.templateId].name;
  const note = game.checkpointWarning || (game.checkpointNote.startsWith('Checkpoint saved') ? 'Checkpoint saved · leaving resumes last room boundary' : 'No checkpoint yet · clear this room to save');
  const resume = `<div class="resume-content">${marinePortrait(getAbilities(game)?.rig??'breacher','pause-marine')}<div class="resume-coordinate">${serial(game.node.depth+1)}<span>/ ${total(game)}<small>SECTORS</small></span></div><div><h3>${room}</h3><p class="resume-run-state">${game.combat.snapshot.health} health · ${game.combat.snapshot.credits} credits · ${game.expedition.build.mutations.length} boons</p><p>${escapeHtml(game.storyRoom?game.storyStatus:'')}</p><p>${escapeHtml(game.storyRoom?.objective??'')}</p></div></div>${pauseRoomRecords(game)}`;
  const panel = active==='resume'?resume:active==='loadout'?buildRecap(game):active==='weapons'?pauseWeapons(game):active==='settings'?settings:controlsScreen();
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

export function resultsScreen(game: DepthGame): string {
  const complete=game.status==='complete', stats=getRunStats(game), rig=getAbilities(game)?.rig;
  const format = (value: number) => value.toLocaleString('en-US',{maximumFractionDigits:0});
  const elapsedSeconds=Math.floor(Object.values(stats.roomTimeMs).reduce((sum,ms)=>sum+ms,0)/1000);
  const time=`${Math.floor(elapsedSeconds/60)}:${String(elapsedSeconds%60).padStart(2,'0')}`;
  const uses=ABILITY_SLOTS.reduce((sum,slot)=>sum+stats.abilityUses[slot],0);
  const damage=Object.values(stats.damageDealt).reduce((sum,value)=>sum+value,0);
  const cell=(id:string,value:string,label:string,detail='')=>`<div data-stat="${id}"><b>${value}</b><span>${label}</span>${detail?`<small class="stat-detail">${detail}</small>`:''}</div>`;
  const actions=`<div class="result-actions">${complete?'':'<button id="retry-rig" class="primary">Retry — same rig</button>'}<button id="start" class="${complete?'primary':'secondary'}">${complete?'Play again':'Choose new loadout'} ${arrow()}</button><button id="menu" class="quiet">Return to title</button></div>`;
  return `<section class="panel result-panel debrief-panel screen-enter" data-outcome="${complete?'complete':'dead'}">${complete?completionEnding(game):`<header class="debrief-heading"><div>${tag(`SIGNAL LOST · SECTOR ${serial(game.node.depth+1)}`)}<h2>Expedition Lost</h2></div><div class="debrief-rig" data-element="${rig?RIG_CATALOG[rig].element:'kinetic'}">${marinePortrait(rig??'breacher')}<span>${rig?RIG_CATALOG[rig].name:'MARINE'}<small>COMBAT RECORD</small></span></div></header>${incomingDamageReport(game,stats,actions)}`}${resultsRunRecord(game)}<details class="result-details"><summary>${complete?'View expedition statistics':'Damage dealt & expedition build'}</summary><div class="result-stats hero-stats">${cell('rooms',`${game.expedition.run.completedNodeIds.length}<small>/${total(game)}</small>`,'SECTORS CLEARED')}${cell('kills',format(stats.kills.total),'HOSTILES ELIMINATED')}${cell('time',time,'COMBAT TIME')}${cell('damage',format(damage),'DAMAGE DEALT')}</div><div class="debrief-body"><div class="debrief-telemetry"><section class="damage-summary"><div class="telemetry-heading">${tag('DAMAGE COMPOSITION')}<span>${format(damage)} TOTAL</span></div><div class="damage-source-bar" role="img" aria-label="${Object.entries(stats.damageDealt).map(([source,value])=>`${source} ${format(value)}`).join(', ')}">${Object.entries(stats.damageDealt).filter(([,value])=>value>0).map(([source,value])=>`<i data-damage-source="${source}" style="flex:${value/damage};min-width:3%"></i>`).join('')}</div><div class="damage-source-legend">${Object.entries(stats.damageDealt).map(([source,value])=>cell(source,format(value),source.toUpperCase())).join('')}</div></section><details class="combat-ledger"><summary>Combat and economy details</summary><div class="secondary-stat-groups"><section><h3>Combat</h3><div class="result-secondary">${cell('accuracy',stats.shotsFired?`${Math.round(stats.shotsHit/stats.shotsFired*100)}%`:'—','ACCURACY')}${cell('shots',format(stats.shotsFired),'SHOTS FIRED',`${format(stats.shotsHit)} confirmed hits`)}${cell('taken',format(stats.damageTaken),'DAMAGE TAKEN',stats.selfBlastDamage?`${format(stats.selfBlastDamage)} from your own blast`:'')}${cell('multi-kill',format(stats.highestMultiKill),'BEST MULTI-KILL')}</div></section><section><h3>Rig & economy</h3><div class="result-secondary">${cell('uses',format(uses),'ABILITY USES',ABILITY_SLOTS.map(slot=>`${ABILITY_KEYS[slot]} ${stats.abilityUses[slot]}`).join(' · '))}${cell('overdrives',format(stats.overdrivesUsed),'OVERDRIVES')}${cell('credits',format(stats.creditsEarned),'CREDITS EARNED')}${cell('boons',String(game.expedition.build.mutations.length),'BOONS')}</div></section></div></details></div><aside class="debrief-build">${marinePortrait(rig??'breacher','record-marine')}<div class="telemetry-heading">${tag('EXPEDITION BUILD')}<span>${game.expedition.build.mutations.length} INSTALLED</span></div>${rig?`<div class="result-ability-icons" aria-label="Equipped abilities">${ABILITY_SLOTS.map(slot=>{const a=ABILITY_CATALOG[RIG_CATALOG[rig].abilities[slot]];return `<span tabindex="0" title="${escapeHtml(`${a.name}. ${playerFacingText(a.description)}`)}" aria-label="${escapeHtml(`${a.name}. ${playerFacingText(a.description)}`)}">${icon(a.id)}<kbd>${ABILITY_KEYS[slot]}</kbd></span>`;}).join('')}</div>`:''}${buildIcons(game)}</aside></div></details>${complete?actions:''}</section>`;
}

/** Recovery templates keep system messaging consistent when the bootstrap needs them. */
