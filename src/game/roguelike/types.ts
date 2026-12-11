/** Serializable contracts shared by generation, build resolution and checkpoints. */
export type RoomKind = 'combat' | 'medical' | 'armory' | 'elite' | 'boss';
import type {StoryTemplateId} from './storyRooms';
export type TemplateId = StoryTemplateId | 'receiving' | 'forklift-loop' | 'cold-aisle' | 'freight-crossing' | 'pump-ring' | 'specimen-bay' | 'security-lock' | 'reactor-vault'|'rail-depot'|'quarantine-cross'|'cryo-gallery'|'filtration'|'turbine-hall'|'waste-processing'|'power-conduits'|'hive-approach';
export type Point = Readonly<{x:number;y:number}>;
export type Rect = Point & Readonly<{width:number;height:number}>;
export type RoomTemplate = Readonly<{id:TemplateId;name:string;width:number;height:number;spawn:Point;exit:Point;obstacles:readonly Rect[];incidentObstacles?:readonly Rect[];breaches:readonly Point[];boundary?:readonly Point[];voids?:readonly (readonly Point[])[]}>;
export type RunNode = Readonly<{id:string;depth:number;kind:RoomKind;templateId:TemplateId;next:readonly string[];reward:'upgrade'|'healing'|'supplies'|'rare-upgrade'|'victory'}>;
export type RunGraph = Readonly<{seed:number;nodes:readonly RunNode[];startId:string;bossId:string}>;
export type RunPhase = 'rig-select'|'starting-boon'|'combat'|'reward'|'route'|'complete'|'dead';
export const HAZARD_KINDS = ['hits','jam','brood','lockout','swift','misfire'] as const;
export type HazardKind = typeof HAZARD_KINDS[number];
export type RunState = Readonly<{version:1|2|3;seed:number;runStructure?:1;roomOrder?:import("./orderJunctions").RoomOrder;weaponLessons?:1|2|3;guardianRoute?:import('./economy').GuardianRoute;contract?:Readonly<{progress:number;earned:number;lastPayout?:boolean}>;junctions?:Readonly<Partial<Record<number,import('./economy').DetourChoice>>>;currentNodeId:string;completedNodeIds:readonly string[];phase:RunPhase;recipePin?:import('./stations').StationLinkId;followUps?:import('./stations').FollowUpLedger;openingCore?:import('../abilities/contract').AbilityId;stationClaims?:Readonly<Partial<Record<import('./stations').StationCardId,number>>>;draftRoll?:number;rerollSpend?:number;bonusDraft?:true;wagerRule?:1;bonusDraftCost?:Exclude<HazardKind,'lockout'>;bonusDraftReason?:'jam'|'lockout';hazardPayout?:number;installPrototypeSeen?:true;liaison?:import('./divisions').CoreDivisionId;swapped?:readonly import('../abilities/contract').AbilityId[];startingForm?:import('./handlingVariants').HandlingForm;pendingChoice?:string;pendingChoiceForm?:import('./handlingVariants').HandlingForm;pendingModuleDecision?:import('./handlingVariants').ModuleDecision;supportDraftFromRoll?:0|1|2;moduleDraftFromRoll?:0|1|2;handlingDraftFromRoll?:0|1|2;rerollTokens?:number;finaleRevive?:true;detour?:Readonly<{depth:number;choice:import('./economy').DetourChoice}>;signal?:Readonly<{depth:number;part?:import('./stations').StationLinkId;stationEdition?:import('./stations').StationEdition;recipePin?:import('./stations').StationLinkId;stationKey?:import('./stations').StationCardId;wagerRule?:1;hazard?:true|Exclude<HazardKind,'hits'>;reward?:HazardKind;source:import('./divisions').RewardSourceId}>;luck?:number;service?:Readonly<{nodeId:string;allocationClaimed:boolean;purchases:readonly import('./economy').ServiceId[]}>}>;
export type MutationId = 'breacher'|'heavy-pellets'|'chain-reaction'|'volatile-remains'|'cryogenic'|'shattershot'|'scavenger'|'blood-price'|'hot-reload'|'last-shell'|'magnetic-feed'|'field-medic'|'piercing-rounds'|'pressure-point'|'seismic-impact'|'permafrost'|'cold-snap'|'frost-armor'|'arc-filament'|'conductive-shell'|'incendiary'|'rapid-cycle'|'leech-rounds'|'emergency-plating'|'ricochet-rounds'|'concussion-rounds'|'executioner'|'first-impact'|'crossfire'|'fragmentation'|'absolute-zero'|'ice-lance'|'frostbite'|'thermal-shock'|'glacial-wake'|'cryo-conductor'|'caustic-rounds'|'toxic-bloom'|'combustion'|'ball-lightning'|'aftershock'|'reactor-cascade'|'siphon-shells'|'combat-medic'|'reactive-barrier'|'salvage-engine'|'blood-capacitor'|'shock-absorber'|'bull-rush'|'implosion-grenade'|'breach-harvest'|'phase-drain'|'adrenaline-surge'|ProtocolBoonId|import('../abilities/augmentCatalog').AugmentId;
/** Division Protocol cross-links (two Divisions) and singulars (one Division capstone). See divisions.ts. */
export type ProtocolBoonId = 'return-stroke'|'deck-vise'|'frost-pocket'|'flash-vent'|'icebreaker'|'backdraft'|'jumper-cable'|'body-check'|'flashover'|'cold-circuit'|'avalanche'|'live-fuse'|'comet-trail'|'short-circuit'|'superconductor'|'brittle-impact'|'plasma-arc'|'meteor-slam'|'ground-fault'|'demolition-protocol'|'zero-kelvin'|'firestorm'|'storm-network';
/** Rolled quality of an owned boon or ability: 0 Standard, 1 Enhanced, 2 Prototype, 3 Experimental. */
export type RarityTier = 0|1|2|3;
/** Absent rank = Standard tier, level 1. */
export type BoonRank = Readonly<{tier:RarityTier;level:number}>;
/** Abilities equipped per slot. Slots other than dash may be empty early in a run. */
export type AbilityKit = Readonly<Partial<Record<import('../abilities/contract').AbilitySlot,import('../abilities/contract').AbilityId>>>;
/**
 * `rig` is the legacy full-kit preset (old saves, fixtures): it expands to that rig's four abilities.
 * `kit` is the Division Protocol per-slot loadout and wins over `rig` when present.
 * `ranks` is keyed by offer key: a MutationId, or `ability:<AbilityId>`.
 */
export type BuildState = Readonly<{stationCards?:readonly import('./stations').StationCardId[];mutations:readonly MutationId[];augmentUpgrades?:readonly import('../abilities/augmentCatalog').AugmentId[];rig?:import('../abilities/contract').RigId;kit?:AbilityKit;ranks?:Readonly<Record<string,BoonRank>>;
  /** Chosen form per owned Amplifier (`handlingVariants.ts`); a missing entry runs the card's original rule. */
  handlingVariants?:import('./handlingVariants').HandlingVariants}>;
export type RunResources = Readonly<{health:number;armor:number;credits:number;grenades:number;medkits:number;weapon:'pistol'|'rifle'|'shotgun'|'plasma'|'rocket';ammo:Readonly<Record<'pistol'|'rifle'|'shotgun'|'plasma'|'rocket',Readonly<{magazine:number;reserve:number}>>>}>;
export type RepairDecision = Readonly<{
  room: string;
  offer: 'locker' | 'infirmary' | 'service';
  choice: 'took' | 'passed';
  hp: number;
}>;

export type RunCheckpoint = Readonly<{difficulty?:import('../difficulty').DifficultyId;version:1;savedAt:number;repairDecision?:RepairDecision;pendingRigDrill?:import('../abilities/augmentCatalog').AugmentId;run:RunState;build:BuildState;resources:RunResources;abilities?:Readonly<{overdriveCharge:number}>;stats?:import('../abilities/RunStats').RunStatsSnapshot}>;

export function signalReward(signal:RunState['signal']):HazardKind|undefined {
  return signal?.reward ?? (signal?.hazard===true?'hits':signal?.hazard);
}
