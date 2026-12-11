import { STATION_CARD_IDS, STATION_CATALOG_EDITION, STATIONS, stationLinks, stationsInEdition } from '../game/roguelike/stations';
import {abilityDivision, boonMeta, CORE_DIVISION_IDS, type CoreDivisionId} from '../game/roguelike/divisions';
import {ABILITY_CATALOG} from '../game/abilities/catalog';
import {CAPSTONE_IDS} from '../game/roguelike/checkpoints';
import {MUTATION_CATALOG} from '../game/roguelike/mutationCatalog';

export const FIELD_RECORD_KEY='containment.fieldRecord.v1';
export const LIAISON_THRESHOLD=8;
export const RECIPE_PREFERENCE_KEY='containment.recipe.v1';
export const LIAISON_KEY='containment.liaison.v1';
/** `unlockedBy` is the card that brought the count to the threshold, in the order cards were found: it ties an unlock to exactly one expedition. */
export function liaisonProgress(record:Pick<FieldRecord,'taken'>):Record<CoreDivisionId,{count:number;unlocked:boolean;unlockedBy?:string}> {
  const counts={breacher:0,cryo:0,pyro:0,arc:0}, by:Partial<Record<CoreDivisionId,string>>={};
  const add=(division:CoreDivisionId,id:string)=>{if(++counts[division]===LIAISON_THRESHOLD)by[division]=id;};
  for(const id of new Set(record.taken)){
    if(Object.hasOwn(ABILITY_CATALOG,id)){
      const division=abilityDivision(id as keyof typeof ABILITY_CATALOG);
      if(division)add(division,id);
    }else if(Object.hasOwn(MUTATION_CATALOG,id)){
      const {division,partner}=boonMeta(id as keyof typeof MUTATION_CATALOG);
      if(division!=='logistics')add(division,id);
      if(partner&&partner!=='logistics'&&partner!==division)add(partner,id);
    }
  }
  const progress=(id:CoreDivisionId)=>({count:counts[id],unlocked:counts[id]>=LIAISON_THRESHOLD,...(by[id]?{unlockedBy:by[id]}:{})});
  return {breacher:progress('breacher'),cryo:progress('cryo'),pyro:progress('pyro'),arc:progress('arc')};
}
export const FIELD_CAPSTONES=CAPSTONE_IDS;
type Capstone = typeof CAPSTONE_IDS[number];
export type FieldRecord={
  version:1; runs:number; wins:number; bestSector:number; taken:string[];
  capstones:Partial<Record<Capstone,{runs:number;best:number}>>; lastRun:string|null;
  active?:{seed:string; id:string};
  pending?:{run:string; ids:string[]};
};
export type FieldRunSummary={id:string;won:boolean;sector:number;owned:readonly string[];triggers:Partial<Record<Capstone,number>>};
type ReadStorage=Pick<Storage,'getItem'>;
/** The neutral Thruster Evade is never drafted, so it is not a discovery. */
const abilities=Object.entries(ABILITY_CATALOG).filter(([,ability])=>ability.neutral!==true).map(([id])=>id);
const capstones=new Set<string>(FIELD_CAPSTONES);
const known=new Set([...Object.keys(ABILITY_CATALOG),...Object.keys(MUTATION_CATALOG),...STATION_CARD_IDS]);
const LIMIT=1_000_000;
const SECTOR_LIMIT=1000;
const bounded=(n:number,max=LIMIT)=>Number.isFinite(n)?Math.min(max,Math.max(0,Math.floor(n))):0;
const integer=(n:unknown,max=LIMIT)=>typeof n==='number'&&Number.isInteger(n)&&n>=0&&n<=max;
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const runId=(value:unknown):value is string=>typeof value==='string'&&value.length>0&&value.length<=64;
const ids=(value:unknown):value is string[]=>Array.isArray(value)&&value.length<=known.size&&new Set(value).size===value.length&&value.every(id=>known.has(id));
const empty=():FieldRecord=>({version:1,runs:0,wins:0,bestSector:0,taken:[],capstones:{},lastRun:null});

function readFieldRecord(storage?:ReadStorage|null):FieldRecord|undefined {
  try {
    const raw=storage?.getItem(FIELD_RECORD_KEY);
    if(!raw||raw.length>16384)return undefined;
    const r:unknown=JSON.parse(raw);
    if(!object(r)||Object.keys(r).some(key=>!['version','runs','wins','bestSector','taken','capstones','lastRun','pending','active'].includes(key))||r.version!==1||!integer(r.runs)||!integer(r.wins,r.runs as number)||!integer(r.bestSector,SECTOR_LIMIT)||!ids(r.taken)||!object(r.capstones)||!(r.lastRun===null||runId(r.lastRun)))return undefined;
    if(r.active!==undefined&&(!object(r.active)||Object.keys(r.active).length!==2||!runId(r.active.seed)||!runId(r.active.id)))return undefined;
    if(r.pending!==undefined&&(!object(r.pending)||Object.keys(r.pending).length!==2||!runId(r.pending.run)||!ids(r.pending.ids)||!r.pending.ids.every(id=>(r.taken as string[]).includes(id))))return undefined;
    if(Object.keys(r.capstones).length>capstones.size||Object.entries(r.capstones).some(([id,entry])=>!capstones.has(id)||!object(entry)||Object.keys(entry).length!==2||!integer(entry.runs,r.runs as number)||entry.runs===0||!integer(entry.best)))return undefined;
    return r as FieldRecord;
  } catch {return undefined;}
}

export const loadFieldRecord=(storage?:ReadStorage|null):FieldRecord=>readFieldRecord(storage)??empty();

/** Lifetime totals come from storage, so another tab's expeditions are never written over; the expedition in progress stays with the tab playing it. */
export function refreshFieldRecord(storage:ReadStorage|null|undefined,mine:FieldRecord):FieldRecord {
  const stored=readFieldRecord(storage);
  if(!stored)return mine;
  const {active,pending}=mine;
  return {...stored,...(active?{active}:{}),...(pending?{pending,taken:[...new Set([...stored.taken,...pending.ids])]}:{})};
}

export function recordClaim(record:FieldRecord,id:string|undefined,run?:string):FieldRecord {
  if(!id||!known.has(id)||record.taken.includes(id))return record;
  return {...record,taken:[...record.taken,id],...(runId(run)?{pending:{run,ids:[...(record.pending?.run===run?record.pending.ids:[]),id]}}:{})};
}

export const fieldCardId=(offer:{mutation?:string;ability?:string;station?:string})=>offer.station??offer.mutation??offer.ability;

export function recordRunEnd(record:FieldRecord,summary:FieldRunSummary) {
  const change={record,newLiaisons:[] as CoreDivisionId[],newCapstones:[] as Capstone[],newAbilities:[] as string[],newBoons:[] as string[],bestSector:false,capstoneRecords:[] as Capstone[]};
  if(!runId(summary.id)||record.lastRun===summary.id)return change;
  const discoveries=record.pending?.run===summary.id?record.pending.ids:[];
  // Announced by the expedition that found the card completing the count, so two tabs never both claim one unlock.
  const progress=liaisonProgress(record);
  change.newLiaisons=CORE_DIVISION_IDS.filter(id=>{const by=progress[id].unlockedBy;return by!==undefined&&discoveries.includes(by);});
  change.newAbilities=discoveries.filter(id=>abilities.includes(id));
  change.newBoons=discoveries.filter(id=>!(id in ABILITY_CATALOG)&&!capstones.has(id));
  const next={...record,capstones:{...record.capstones},runs:bounded(record.runs+1),wins:bounded(record.wins+Number(summary.won)),lastRun:summary.id};
  delete next.pending;
  const sector=bounded(summary.sector,SECTOR_LIMIT);
  change.bestSector=sector>next.bestSector;
  next.bestSector=Math.max(next.bestSector,sector);
  for(const id of FIELD_CAPSTONES){
    if(!summary.owned.includes(id)&&!discoveries.includes(id))continue;
    const previous=record.capstones[id], count=bounded(summary.triggers[id]??0);
    // Claimed in an earlier, abandoned run: already discovered, so it is not announced twice.
    if(!previous&&discoveries.includes(id))change.newCapstones.push(id);
    if(count>(previous?.best??0))change.capstoneRecords.push(id);
    next.capstones[id]={runs:bounded((previous?.runs??0)+1),best:Math.max(previous?.best??0,count)};
  }
  return {...change,record:next};
}

export function saveFieldRecord(storage:Pick<Storage,'setItem'>|null|undefined,record:FieldRecord):void {
  try {storage?.setItem(FIELD_RECORD_KEY,JSON.stringify(record));} catch {}
}

const liveStationCards = [
  ...stationsInEdition(STATION_CATALOG_EDITION).map(id=>STATIONS[id].tool),
  ...stationLinks(STATION_CATALOG_EDITION).map(link=>link.id),
];

export function fieldRecordTotals(record:FieldRecord):string {
  return `Division links and Singulars ${FIELD_CAPSTONES.filter(id=>record.capstones[id]||record.taken.includes(id)).length} / ${FIELD_CAPSTONES.length} · Abilities ${abilities.filter(id=>record.taken.includes(id)).length} / ${abilities.length}${record.taken.some(id=>liveStationCards.some(station=>station===id))?` · Station discoveries ${liveStationCards.filter(id=>record.taken.includes(id)).length} / ${liveStationCards.length}`:''} · Expeditions ${record.runs}${record.runs?` · Liaisons ${Object.values(liaisonProgress(record)).filter(item=>item.unlocked).length} / ${CORE_DIVISION_IDS.length}`: ''}`;
}
