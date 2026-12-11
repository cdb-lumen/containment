import type { StationInput } from './stations/events';
import { STATION_LINK_TUNING } from './stations';
import type { CryoChillProducer } from './stations';
import {handlingOf, handlingNumber} from './handlingVariants';
import type {DamageCardKey} from '../abilities/RunStats';
import { boonStat } from './boonStats';
import {RIG_BURN_DAMAGE} from '../abilities/catalog';
import {ElementalRuntime,type BoonEffect} from './ElementalRuntime';
import type { CombatSystem } from '../combat/CombatSystem';
import { sweptCircle } from '../combat/enemyContact';
import { BUILD_LIMITS, familyBonuses, WALL_SLAM } from './builds';
import type { BuildCause, BuildCommand, BuildEvent, BuildWeapon } from './builds';

export type MutationTarget = Readonly<{ id: number; x: number; y: number; radius: number; health: number; maxHealth?:number; immovable?:boolean; resistant?:boolean; guardian?:boolean; arrivalProtected?:true }>;
export type MutationHost = Readonly<{
  stationEvent?: (event: StationInput) => void;
  targets: () => readonly MutationTarget[];
  player?:()=>{x:number;y:number};
  playerDashing?:()=>boolean;
  /** Apply damage and ordinary death rewards; do not report another mutation kill here. */
  damage: (id: number, amount: number, source?:'status'|'boon', card?:DamageCardKey, outcome?:string|false) => Readonly<{ applied: boolean; died: boolean; damage: number }>;
  /** Move through the same collision/bounds solver used by ordinary enemies. */
  move: (id: number, dx: number, dy: number) => Readonly<{ blocked: boolean }>;
  /** Same collision solver for a corpse whose live entity was already removed. */
  moveCorpse: (target: MutationTarget, dx: number, dy: number) => Readonly<{ x: number; y: number; blocked: boolean }>;
  /** Persistent speed multiplier, 1 restores normal movement. */
  setSlow: (id: number, multiplier: number) => void;
  canAffect?:(from:Readonly<{x:number;y:number}>,to:Readonly<{x:number;y:number}>)=>boolean;
  boonEffect?:(kind:BoonEffect,x:number,y:number,targetX?:number,targetY?:number,radius?:number,durationMs?:number)=>void;
  /** Health and armor a card gave back, for the room's credit line. */
  restored?:(card:import('./types').MutationId,amount:number)=>void;
  /** Presentation only: a card with no damage of its own just did its job at this point. */
  cardWorked?:(card:'shock-absorber'|'gravity-anchor'|'scavenger'|'glacial-wake'|'cryogenic'|'incendiary'|'breacher',x:number,y:number,outcome?:string)=>void;
  effect?: (x: number, y: number, radius: number) => void;
  launchCollision?: (from: MutationTarget, target: MutationTarget, wall: boolean) => void;
  /** One presentation contact for an accepted wall collision, before its damage commands. */
  wallContact?: (from:MutationTarget,to:Point)=>WallContact;
  wallSlam?: (from:MutationTarget,to:Point,impulse:number,contact:WallContact)=>void;
}>;
type Point={x:number;y:number};
type WallContact=Point&{normal:Point};
/** Shared by the launches from one cast. Never used to resolve combat. */
export type GravityAnchorLaunch = { readonly kind: 'gravity-anchor'; readonly anchor: Readonly<Point>; reported: boolean };
type Launch = { x: number; y: number; cause: BuildCause; commandId: string; remainingMs: number; touched: Set<number>; ghost?: MutationTarget; owner?: GravityAnchorLaunch; producer?: string };
const MAX_LAUNCH_SPEED=2400;

/** Engine-independent host for all nonterminal build commands. */
export class MutationRuntime {
  readonly #combat: CombatSystem;
  readonly #host: MutationHost;
  readonly #positions = new Map<number, MutationTarget>();
  readonly #chill = new Map<number, { stacks: number; expiresAt: number; cryo?: { producer: CryoChillProducer; until: number } }>();
  readonly #launches = new Map<number, Launch>();
  readonly #killed = new Set<number>();
  readonly #hits = new Map<string, 'rejected' | 'hit' | 'bull-rush'>();
  readonly #commands: BuildCommand[] = [];
  #elements:ElementalRuntime;
  #slow=new Map<number,number>();private secondaryBudget=new Map<string,number>();
  #executing = false;
  #time = 0;
  #breachHarvested = 0;
  #phaseDrained = 0;
  #surgeUntil = 0;
  #surgeCooldownUntil = 0;
  #wallSlamKills = new Set<number>();
  #activeShot:string|undefined;
  #shotWeapons=new Map<string,BuildWeapon>();
  #fireSlowUntil = new Map<number, number>();
  #phaseSlowUntil = new Map<number, number>();
  #burns=new Map<number,{expiresAt:number;nextTick:number;ticks:number;applications:{expiresAt:number;tickDamage:number;command:BuildCommand;firestorm:boolean}[]}>();

  constructor(combat: CombatSystem, host: MutationHost) {
    this.#combat = combat;
    this.#host = host;
    this.#elements=new ElementalRuntime({combat,targets:host.targets,player:host.player??(()=>({x:0,y:0})),dashing:host.playerDashing,visible:(a,b)=>host.canAffect?.(a,b)!==false,
      stacks:id=>this.#stacks(id),burning:id=>(this.#burns.get(id)?.expiresAt??0)>this.#time,clearChill:(id,chain)=>{this.#removeChill(id);this.#elements.clearFreeze(id,chain);},clearBurn:id=>{this.#burns.delete(id);},
      chill:(t,stacks,duration,cause,producer)=>{
        const before=this.#stacks(t.id),expiry=this.#chill.get(t.id)?.expiresAt??0;
        this.#addChill(t,stacks,duration,producer);
        const reactionCause=cause??{chainId:this.#combat.nextMutationEventId('chill-shock'),depth:1};
        if(cause)this.#elements.reachedChill(t,before);else this.#elements.checkThermalShock(t,reactionCause,`chill-shock:${t.id}`);
        if(stacks>0)this.#elements.chilled(t,reactionCause,`chill:${t.id}`);
        return this.#stacks(t.id)>before||(this.#chill.get(t.id)?.expiresAt??0)>Math.max(this.#time,expiry);
      },
      ignite:(t,cause,id,react=true,firestorm=false,resonantSpread=false,tick?:number,duration?:number)=>{const cmd:BuildCommand={type:'damage',targetId:String(t.id),amount:4,source:'secondary',id,cause};this.#ignite(t,cmd,tick,duration,firestorm,resonantSpread);if(react)this.#elements.checkThermalShock(t,cause,id);},
      stationEvent:host.stationEvent,
      explosion:host.effect,
      effect:(...args)=>host.boonEffect?.(...args),
      worked:(card,x,y,outcome)=>host.cardWorked?.(card,x,y,outcome),
      damage:(t,n,cause,id,source,beforeDamage,card,outcome)=>{try{return this.#damage(t,n,{type:'damage',targetId:String(t.id),amount:n,source:'secondary',cause,id},source,beforeDamage,card,outcome);}finally{if(source==='status')this.secondaryBudget.delete(cause.chainId);}},
      push:(t,x,y,cause,id)=>{
        const live=host.targets().find(target=>target.id===t.id&&target.health>0);
        return live?this.#startLaunch(live,x,y,cause,id,700):false;
      },
    });
  }

  #movementBuild:CombatSystem['build']|undefined;
  #chillSlow=.15;#phaseSlow=.6;
  #kindling=false;#kindlingInterval=2;#kindlingContact=70;#kindlingDamage=4;#kindlingDuration=1500;#burnInterval=250;
  #prepareMovement(){
    const build=this.#combat.build;if(this.#movementBuild===build)return;this.#movementBuild=build;
    this.#chillSlow=this.v('cryogenic','slow')/100;this.#phaseSlow=1-this.v('phase-drain','slow')/100;this.#elements.prepareMovement();
    this.#kindling=this.#combat.hasMutation('scavenger');
    this.#kindlingInterval=this.v('scavenger','interval');this.#kindlingContact=this.v('scavenger','contact');
    this.#kindlingDamage=this.v('scavenger','tick');this.#kindlingDuration=this.v('scavenger','duration');this.#burnInterval=this.v('incendiary','interval');
  }
  get handlingCharges(){return {orbs:this.#elements.liveOrbs,fuses:this.form('volatile-remains')==='b'?this.#elements.liveDashFuses:[],rodId:this.#elements.liveRod};}
  private form(id:import('./handlingVariants').AmplifierId){return handlingOf(this.#combat.build,id);}
  private n(id:import('./handlingVariants').AmplifierId,key:string){return handlingNumber(this.#combat.build,id,key)!;}
  #focusBreak?: {target:number;time:number;count:number};
  get focusBreakMark(){
    const mark=this.#focusBreak;
    return mark && {target:mark.target,remainingMs:Math.max(0,mark.time+this.n('shattershot','streakGap')-this.#time)};
  }
  #focusShots=new Set<string>();
  #removeChill(id:number){
    this.#chill.delete(id);
    if(this.#focusBreak?.target===id)this.#focusBreak=undefined;
  }
  #advanceFocusStreak(target:MutationTarget,stacks:number):boolean {
    const old=this.#focusBreak;
    const count=stacks?(old?.target===target.id&&this.#time-old.time<=this.n('shattershot','streakGap')?old.count+1:1):0;
    const broke=count>=this.n('shattershot','streak');
    this.#focusBreak=broke||!count?undefined:{target:target.id,time:this.#time,count};
    return broke;
  }
  private v(id:import('./types').MutationId,key:string){return boonStat(this.#combat.build,id,key);}

  get protocolTriggers(): Readonly<Record<string,number>> {return this.#elements.protocolTriggers;}

  cryoWitness(id:number, horizonMs=0):CryoChillProducer|undefined {
    const chill=this.#chill.get(id);
    return chill?.cryo && chill.stacks>0 && chill.expiresAt>this.#time+horizonMs && chill.cryo.until>this.#time+horizonMs ? chill.cryo.producer : undefined;
  }

  /** Ability control shares weapon chill, elemental roots and ordinary burn reactions. */
  freezeForStation(target:MutationTarget,ms:number):boolean {
    if(target.resistant||target.immovable||target.arrivalProtected||this.#elements.frozen(target.id))return false;
    this.#elements.freeze(target,ms);
    this.#host.boonEffect?.('frost',target.x,target.y);
    return this.#elements.frozen(target.id);
  }

  applyAbilityStatus(target:MutationTarget,kind:'chill'|'freeze'|'burn'|'shock',amount:number,burnDamage=RIG_BURN_DAMAGE, cryo?:CryoChillProducer, reactive=true, native?:'pyro'|'arc',producer?:string):void {
    if(!Number.isFinite(amount)||amount<=0||!this.#host.targets().some(t=>t.id===target.id&&t.health>0))return;
    const id=this.#combat.nextMutationEventId(`ability-${kind}`),cause={chainId:id,depth:0};
    if(kind==='chill'){
      const before=this.#stacks(target.id),family=familyBonuses(this.#combat.build);
      this.#addChill(target,Math.min(3,before+Math.floor(amount)),this.v('cryogenic','duration')+(family.cryo?500:0),cryo);
      if(reactive){this.#elements.reachedChill(target,before);
      this.#elements.checkThermalShock(target,cause,id);
      this.#elements.chilled(target,cause,id);}
    }else if(kind==='freeze'){
      if(!target.immovable&&!target.resistant)this.#addChill(target,3,amount);
      this.#elements.freeze(target,amount,producer);
      this.#elements.checkThermalShock(target,cause,id);
    }else if(kind==='shock')this.#elements.shock(target,amount,cause,id,reactive?'primary':'crosslink',native==='arc',producer);
    else {
      this.#ignite(target,{type:'damage',targetId:String(target.id),amount:burnDamage,source:'secondary',cause,id},burnDamage,1500,false,false,native==='pyro',producer);
      if(reactive)this.#elements.checkThermalShock(target,cause,id);
    }
    this.#refreshSlow(target);
  }

  #thermalUntil = new Map<number,number>();
  thermalWitness(id:number, horizonMs=0) {
    return Math.min(this.#thermalUntil.get(id)??0, this.#burns.get(id)?.expiresAt??0)>this.#time+horizonMs &&
      this.#host.targets().some(t=>t.id===id&&t.health>0);
  }
  pendingCinderIgnition(target:MutationTarget,horizonMs:number,position:(ms:number)=>Point) {
    return this.#elements.pendingCinderIgnition(target,horizonMs,position);
  }
  gridWitness(id:number, horizonMs=0) { return this.#elements.gridShockWitness(id,horizonMs); }
  stationIgnite(target:MutationTarget, damage:number,duration:number,shot:string) {
    return !!this.#ignite(target,{type:'damage',targetId:String(target.id),amount:damage,source:'secondary',
      id:shot,cause:{chainId:shot,depth:1},pilotLight:true},damage,duration,false,true);
  }
  /** A target too heavy to stun or throw keeps the native resisted-control stagger. True when control time was added. */
  heavyStagger(target:MutationTarget, duration:number):boolean {
    const live=this.#host.targets().find(t=>t.id===target.id&&t.health>0);
    if(!live||live.arrivalProtected||!(live.immovable||live.resistant))return false;
    const added=this.#elements.extendStagger(live,duration)>0;
    if(added)this.#refreshSlow(live);
    return added;
  }
  consumeBurn(id: number): void { this.#burns.delete(id); this.#thermalUntil.delete(id); }

  impedeWithFire(target: MutationTarget): void {
    this.#fireSlowUntil.set(target.id, this.#time + 650);
    this.#refreshSlow(target);
  }

  /** Crowd constraints yield to the existing swept launch/body-chain solver. */
  /** Read-only straight flight, before deflections, using the native launch decay. */
  projectedLaunchTravel(id:number,horizonMs:number,stepMs:number):Point|undefined {
    const launch=this.#launches.get(id);
    if(!launch||launch.ghost||horizonMs<=0)return undefined;
    let travel=0;
    for(let ms=0;ms<horizonMs&&ms<launch.remainingMs;ms+=stepMs){
      const decay=Math.exp(-4*ms/1000);
      if(Math.hypot(launch.x,launch.y)*decay<10)break;
      travel+=decay*Math.min(stepMs,horizonMs-ms)/1000;
    }
    return {x:launch.x*travel,y:launch.y*travel};
  }

  isLaunched(id:number):boolean { return this.#launches.has(id); }

  #startLaunch(target:MutationTarget,x:number,y:number,cause:BuildCause,commandId:string,remainingMs:number,dead=false,upgradeShot=false,owner?:GravityAnchorLaunch,producer?:string):boolean {
    const largest=Math.max(Math.abs(x),Math.abs(y));
    if(target.arrivalProtected||!Number.isFinite(largest)||largest===0)return false;
    if(target.immovable||target.resistant){
      if(!dead){this.#elements.stagger(target);this.#refreshSlow(target);}
      return false;
    }
    // Normalize first so even very large finite components keep their direction.
    const length=Math.hypot(x/largest,y/largest);
    if(largest>MAX_LAUNCH_SPEED/length){x=x/largest/length*MAX_LAUNCH_SPEED;y=y/largest/length*MAX_LAUNCH_SPEED;}
    const old=this.#launches.get(target.id);
    if(old&&Math.hypot(x,y)<=Math.hypot(old.x,old.y)+1e-6)return false;
    const upgraded=upgradeShot&&old?.cause.chainId===cause.chainId&&old.cause.depth===cause.depth?old:undefined;
    this.#launches.set(target.id,{x,y,cause,commandId:upgraded?.commandId??commandId,remainingMs,
      touched:upgraded?.touched??new Set([target.id]),
      owner,
      producer,
      ghost:dead?(old?.ghost??{...target,health:0}):undefined,
    });
    if (!dead && this.#host.stationEvent) {
      const speed = Math.hypot(x,y);
      this.#host.stationEvent({kind:'launch',actor:target.id,at:target,direction:{x:x/speed,y:y/speed},speed,
        producer,redirected:!!old,action:upgraded?.commandId??commandId});
    }
    if(!upgraded)this.#elements.launched(target,{x,y},cause,commandId);
    return true;
  }

  /** Launch abilities use the ordinary wall/body collision reaction path. */
  /** True when the launch was accepted. Displacement is resolved later. */
  launchAbility(target:MutationTarget,x:number,y:number,owner?:GravityAnchorLaunch,producer?:string):boolean {
    if(!Number.isFinite(x)||!Number.isFinite(y)||(!x&&!y))return false;
    const live=this.#host.targets().find(t=>t.id===target.id&&t.health>0);
    if(!live)return false;
    const id=this.#combat.nextMutationEventId('ability-launch');
    return this.#startLaunch(live,x,y,{chainId:id,depth:0},id,900,false,false,owner,producer??owner?.kind);
  }

  #bullRush(eventId:string,shotId:string,target:MutationTarget,direction:Readonly<{x:number;y:number}>):void {
    this.#hits.set(eventId,'bull-rush');
    const live=this.#host.targets().find(t=>t.id===target.id&&t.health>0);
    const length=Math.hypot(direction.x,direction.y);
    if(!length||!Number.isFinite(length)||target.arrivalProtected||live?.arrivalProtected)return;
    const speed=this.form('bull-rush')?this.n('bull-rush','launch'):250;
    const launched=this.#startLaunch(live??target,direction.x/length*speed,direction.y/length*speed,
      {chainId:shotId,depth:1},`${eventId}:launch`,this.form('bull-rush')?this.n('bull-rush','launchMs'):900,!live,true);
    if(launched||live&&(live.immovable||live.resistant)&&!this.#launches.has(target.id))this.#host.boonEffect?.('impact',target.x,target.y);
  }

  /** Call after base projectile damage, preserving the target even when the hit was lethal. */
  hit(shotId: string, weapon: BuildWeapon, target: MutationTarget, direction: Readonly<{ x: number; y: number }>, _primed=false, bullRush=false, knockback=0, projectileContact=true, weaponHit=true, incoming=direction,direct?:{entryBurn:boolean;distance:number},lethalDirection?:Point): void {
    const eventId=`${shotId}:hit:${target.id}`;
    const prior=this.#hits.get(eventId);
    if(prior){
      // A later shotgun pellet cannot refresh or upgrade the shove.
      if(bullRush&&weapon!=='shotgun'&&prior==='hit')this.#bullRush(eventId,shotId,target,direction);
      return;
    }
    if(this.#hits.size>=BUILD_LIMITS.maxEncounterEvents)return;
    this.#hits.set(eventId,'rejected');
    this.#shotWeapons.set(shotId,weapon);
    this.#activeShot=shotId;
    try {
    this.#remember(target);
    const current = this.#chill.get(target.id);
    const chilledStacks = current && current.expiresAt > this.#time ? current.stacks : 0;
    const before={chill:chilledStacks,burn:(this.#burns.get(target.id)?.expiresAt??0)>this.#time};
    let focusBreak=false;
    // The primary direct contact owns the check. Splash victims and later pellets cannot spend it.
    if(weaponHit&&projectileContact&&!target.arrivalProtected&&this.form('shattershot')==='a'&&!this.#focusShots.has(shotId)){
      this.#focusShots.add(shotId);
      const streakBreak=this.#advanceFocusStreak(target,chilledStacks);
      focusBreak=chilledStacks>=3||streakBreak;
    }
    if(!this.#dispatch({ id: eventId, cause: { chainId: shotId, depth: 0 }, type: 'hit',
      weapon, targetId: String(target.id), direction, chilledStacks, ...(focusBreak?{focusBreak:true}:{}) }))return;
    this.#hits.set(eventId,'hit');
    if(focusBreak)this.#triggerShatter(target,{chainId:shotId,depth:1},`${eventId}:focus`);
    const reaction=this.#elements.hit(shotId,weapon,target,direction,before,projectileContact,weaponHit,incoming,direct,lethalDirection);
    const has=(id:import('./types').MutationId)=>this.#combat.hasMutation(id);
    const player=this.#host.player?.()??{x:target.x,y:target.y};
    if(bullRush)this.#bullRush(eventId,shotId,target,direction);
    else if(weapon==='shotgun'&&!has('breacher')&&knockback>0){
     // At 4/s velocity decay, four times the pellet allowance travels about one pellet's distance.
     const live=this.#host.targets().find(t=>t.id===target.id&&t.health>0);
     if(live)this.#startLaunch(live,direction.x*knockback*4,direction.y*knockback*4,
      {chainId:shotId,depth:1},`${eventId}:launch`,700);
    }
    else if(has('breacher')&&weapon!=='shotgun'&&Math.hypot(player.x-target.x,player.y-target.y)<=this.v('breacher','range')&&!this.#launches.has(target.id)){
     const len=Math.hypot(direction.x,direction.y)||1;
     const live=this.#host.targets().find(t=>t.id===target.id&&t.health>0);
     if(live&&this.#startLaunch(live,direction.x/len*this.v('breacher','shove'),direction.y/len*this.v('breacher','shove'),{chainId:shotId,depth:1},`${eventId}:launch`,900,false,false,undefined,'breacher'))this.#host.cardWorked?.('breacher',live.x,live.y,'Launched 1 enemy');
    }
    const command:BuildCommand={type:'damage',targetId:String(target.id),amount:0,source:'secondary',id:`${eventId}:proc`,cause:{chainId:shotId,depth:1}};
    if(!reaction.skipBurn&&has('incendiary')&&this.#host.targets().some(t=>t.id===target.id&&t.health>0)){
      if(this.#ignite(target,command,undefined,undefined,false,false,true))this.#host.cardWorked?.('incendiary',target.x,target.y,'Ignited 1 enemy');
      this.#elements.checkThermalShock(target,command.cause,command.id);
    }
    } finally {this.#activeShot=undefined;}
  }

  crossfirePrimary(shot:string,target:MutationTarget,weapon:BuildWeapon,swap:number):void{this.#elements.crossfirePrimary(shot,target,weapon,swap);}
  wallBounce(shotId:string,point:Readonly<{x:number;y:number}>){return this.#elements.wallBounce(shotId,point);}
  checkShotSegment(from:Point,to:Point,clipped=false):void{this.#elements.checkShotSegment(from,to,clipped);}
  dashSegment(from:Point,to:Point):void{this.#elements.dashSegment(from,to);}
  prepareDeckVise(point:{x:number;y:number}){return this.#elements.prepareDeckVise(point);}
  deckVise(point:{x:number;y:number},ids?:ReadonlySet<number>){return this.#elements.deckVise(point,ids);}
  onDash(start:Readonly<{x:number;y:number}>):void{this.#elements.onDash(start);}
  dashEnded(point:Readonly<{x:number;y:number}>,start:Readonly<{x:number;y:number}>,contact:ReadonlySet<number>):void{this.#combat.landBullRush(point,start);this.#elements.dashEnded(point,start,contact);}
  manualReload(point:Readonly<{x:number;y:number}>,angle:number,rounds:number,capacity:number):void{this.#elements.manualReload(point,angle,rounds,capacity);}
  dashThrough(target:MutationTarget,direction:Readonly<{x:number;y:number}>,recovering=false):boolean{
    let bodyChecked=false;
    const live=this.#host.targets().find(t=>t.id===target.id&&t.health>0);
    if(!live)return false;
    const id=this.#combat.nextMutationEventId('dash-hit'),cause={chainId:id,depth:0};
    this.#dashContact={target:live.id,chain:id};
    if(this.#combat.hasMutation('phase-drain')&&!handlingOf(this.#combat.build,'phase-drain')){
      if(this.#phaseDrained<this.v('phase-drain','cap')){
        const gain=this.#combat.restoreArmor(Math.min(this.v('phase-drain','armor'),this.v('phase-drain','cap')-this.#phaseDrained));
        this.#phaseDrained+=gain;this.#host.restored?.('phase-drain',gain);
        if(gain)this.#host.boonEffect?.('shield',live.x,live.y);
      }
      this.#phaseSlowUntil.set(live.id,this.#time+this.v('phase-drain','duration'));
      this.#refreshSlow(live);
    }
    // The ice is read once, on entry: Shattershot and Icebreaker both answer to it, and neither can clear it from under the other.
    const entry={chilled:this.#stacks(live.id)>0,frozen:this.#elements.frozen(live.id),burning:(this.#burns.get(live.id)?.expiresAt??0)>this.#time};
    this.#elements.dashedThrough(live,direction,recovering||this.#elements.shocked(live.id),cause,id,speed=>{
      const length=Math.hypot(direction.x,direction.y);
      bodyChecked=true;
      return this.#startLaunch(live.guardian?{...live,immovable:true}:live,direction.x/length*speed,direction.y/length*speed,cause,`${id}:body-launch`,900);
    });
    // Through a frozen enemy Icebreaker strikes first and Shattershot's burst follows even if that strike killed it;
    // through a chilled one Shattershot shatters first and Icebreaker freezes whoever is left standing.
    if(entry.frozen)this.#elements.icebreak(live,entry,cause,id);
    // Ice is ice whoever made it: a freeze that carries no chill stacks (Icebreaker's own) still shatters.
    if((entry.chilled||entry.frozen)&&this.#combat.hasMutation('shattershot')&&this.form('shattershot')!=='a')this.#triggerShatter(live,cause,id);
    if(!entry.frozen)this.#elements.icebreak(live,entry,cause,id);
    // Combustion answers to the fire the dash met: an earlier dash effect that killed the enemy took its burn with it, not the blast.
    const fell=!this.#host.targets().some(t=>t.id===live.id&&t.health>0);
    if(this.#combat.hasMutation('combustion')&&(fell?entry.burning:(this.#burns.get(live.id)?.expiresAt??0)>this.#time))this.#elements.tryCombustion(live,id,cause,fell,'dash',entry.burning);
    return bodyChecked;
  }
  supportBudget(card:'breach-harvest'|'phase-drain',cap:number){
    return Math.max(0,cap-(card==='breach-harvest'?this.#breachHarvested:this.#phaseDrained));
  }
  supportRestore(card:'breach-harvest'|'phase-drain',amount:number,cap:number,health=false){
    const budget=this.supportBudget(card,cap);
    const gain=health?this.#combat.restoreHealth(amount,budget):this.#combat.restoreArmor(amount,budget);
    if(card==='breach-harvest')this.#breachHarvested+=gain;else this.#phaseDrained+=gain;
    return gain;
  }
  clearSupportSlow(){this.#supportSlowUntil.clear();this.#pendingSupportPush.clear();}
  #pendingSupportPush=new Map<string,Set<number>>();
  #supportSlowUntil=new Map<number,number>();
  supportSlow(t:MutationTarget,ms:number){
    const threshold=1-(handlingNumber(this.#combat.build,'phase-drain','slow')??0);
    const stacks=this.#stacks(t.id),chill=stacks?1-Math.min(.79,stacks*this.#chillSlow+(familyBonuses(this.#combat.build).cryo?.05:0)):1;
    const previous=Math.max(this.#time,this.#supportSlowUntil.get(t.id)??0,this.#fireSlowUntil.get(t.id)??0,
      this.#elements.controlThrough(t,threshold),chill<=threshold?this.#chill.get(t.id)?.expiresAt??0:0);
    this.#supportSlowUntil.set(t.id,this.#time+ms);this.#refreshSlow(t);
    return Math.max(0,this.#time+ms-previous);
  }
  supportPulse(targets:readonly MutationTarget[],at:Point,direction:Point,freeze:number,chill:number,launch:number){
    const receipt=this.#elements.supportPulse(targets,at,direction,freeze,chill,launch);
    if(!receipt.payment&&receipt.pushedTargets.length)this.#pendingSupportPush.set(receipt.chain,new Set(receipt.pushedTargets.map(t=>t.id)));
    return receipt.payment;
  }
  surgeMultiplier():number{return this.#surgeUntil>this.#time?1+this.v('adrenaline-surge','bonus')/100:1;}
  punishedRecovery(player:Readonly<{x:number;y:number}>,target:Readonly<{x:number;y:number}>):void{
    if(!this.#combat.hasMutation('adrenaline-surge')||handlingOf(this.#combat.build,'adrenaline-surge')||this.#time<this.#surgeCooldownUntil||Math.hypot(target.x-player.x,target.y-player.y)>this.v('adrenaline-surge','range'))return;
    this.#surgeCooldownUntil=this.#time+this.v('adrenaline-surge','cooldown');this.#surgeUntil=this.#time+this.v('adrenaline-surge','duration');
    this.#host.restored?.('adrenaline-surge',this.#combat.restoreArmor(this.v('adrenaline-surge','armor')));
    this.#host.boonEffect?.('overload',player.x,player.y);
  }

  #spreadKindling(source:MutationTarget,id:string,cause:BuildCause,cap:number){
    const card='scavenger',build=this.#combat.build;
    if(cause.depth>BUILD_LIMITS.maxDepth)return;
    const n=(key:string)=>handlingNumber(build,card,key)!;
    const targets=this.#host.targets().filter(t=>t.id!==source.id&&t.health>0&&!t.arrivalProtected&&
      (this.#burns.get(t.id)?.expiresAt??0)<=this.#time&&Math.hypot(t.x-source.x,t.y-source.y)<=n('range')&&
      this.#host.canAffect?.(source,t)!==false)
      .sort((a,b)=>Math.hypot(a.x-source.x,a.y-source.y)-Math.hypot(b.x-source.x,b.y-source.y)||a.id-b.id).slice(0,cap);
    let announced=false;
    for(const t of targets){
      if((this.#burns.get(t.id)?.expiresAt??0)>this.#time)continue;
      const lit=this.#ignite(t,{type:'damage',targetId:String(t.id),amount:n('tick'),source:'secondary',id:`${id}:${t.id}`,cause,creditBoon:card},
        n('tick')*this.#combat.potency(card),n('duration')*this.#combat.potency(card),false,false,true);
      if(lit&&!announced){this.#host.cardWorked?.(card,t.x,t.y,this.form(card)==='a'?'Flame spread':this.form(card)==='b'?'Flame passed':undefined);announced=true;}
    }
  }

  #ignite(target:MutationTarget,command:BuildCommand,tickDamage=this.v('incendiary','tick'),duration=this.v('incendiary','duration'),firestorm=false,resonantSpread=false,thermal=false,producer?:string){
    if(command.cause.depth>BUILD_LIMITS.maxDepth||!this.#host.targets().some(t=>t.id===target.id&&t.health>0))return;
    const old=this.#burns.get(target.id);
    const newlyBurning=(old?.expiresAt??0)<=this.#time;
    const expiresAt=this.#time+duration;
    if(thermal)this.#thermalUntil.set(target.id,expiresAt);
    const burn=old??{expiresAt,nextTick:this.#time+(command.pilotLight?STATION_LINK_TUNING['pilot-light'].tick:this.v('incendiary','interval')),ticks:0,applications:[]};
    burn.expiresAt=Math.max(burn.expiresAt,expiresAt);
    const applications=burn.applications.filter(entry=>entry.expiresAt>this.#time);
    if(!applications.some(entry=>entry.firestorm===firestorm&&entry.tickDamage>=tickDamage&&entry.expiresAt>=expiresAt)){
      burn.applications=applications.filter(entry=>entry.firestorm!==firestorm||entry.tickDamage>tickDamage||entry.expiresAt>expiresAt);
      burn.applications.push({expiresAt,tickDamage,command,firestorm});
    }
    this.#burns.set(target.id,burn);
    if(thermal)this.#host.stationEvent?.({kind:'status',actor:target.id,status:'burn',producer:producer??'thermal',amount:duration});
    if(!old)this.#host.boonEffect?.('burn',target.x,target.y);
    if(newlyBurning&&!resonantSpread)this.#elements.ignited(target,command.cause,command.id);
    return newlyBurning;
  }

  #triggerShatter(target:MutationTarget,cause:BuildCause,id:string):void{
    const form=this.form('shattershot');
    if(form&&(target.arrivalProtected||cause.depth>BUILD_LIMITS.maxDepth))return;
    const stat=(key:string)=>form?this.n('shattershot',key)*(key==='direct'||key==='area'?this.#combat.potency('shattershot'):1):this.v('shattershot',key);
    this.#elements.shatter(target);
    this.#removeChill(target.id);this.#elements.clearFreeze(target.id,cause.chainId);this.#refreshSlow(target);
    this.#host.boonEffect?.('shatter',target.x,target.y,undefined,undefined,stat('radius'));
    const cmd:BuildCommand={type:'damage',targetId:String(target.id),amount:stat('direct'),source:'secondary',visual:'shatter',id,cause,creditBoon:'shattershot'};
    this.#damage(target,cmd.amount,cmd);
    const radius=stat('radius'),area=stat('area');const nearby=this.#host.targets().filter(t=>t.health>0&&(!form||!t.arrivalProtected)&&Math.hypot(t.x-target.x,t.y-target.y)<=radius&&this.#host.canAffect?.(target,t)!==false)
      .sort((a,b)=>Math.hypot(a.x-target.x,a.y-target.y)-Math.hypot(b.x-target.x,b.y-target.y)||a.id-b.id)
      .slice(0,stat('targets'));
    for(const victim of nearby)this.#damage(victim,area,cmd);
  }

  /** A direct lethal hit calls hit first, then kill using the same shot cause. */
  kill(target: MutationTarget, source: 'direct' | 'secondary' = 'direct', cause?: BuildCause, eventId?: string): void {
    if (this.#killed.has(target.id)) return;
    this.#killed.add(target.id);
    this.#remember(target);
    const wallSlamKill = this.#wallSlamKills.delete(target.id);
    const launch = this.#launches.get(target.id);
    if (launch) { launch.ghost ??= { ...target, health: 0 }; launch.remainingMs = Math.max(500, launch.remainingMs); }
    if (this.#combat.hasMutation('breach-harvest') && !handlingOf(this.#combat.build,'breach-harvest') && this.#breachHarvested < this.v('breach-harvest','cap')) {
      const player = this.#host.player?.() ?? { x: target.x, y: target.y };
      if (wallSlamKill || Math.hypot(target.x - player.x, target.y - player.y) <= this.v('breach-harvest','range')) {
        const res = this.#combat.mutationResources();
        if (res.armor < res.maxArmor) {
          const gained = this.#combat.restoreArmor(Math.min(this.v('breach-harvest','armor'), this.v('breach-harvest','cap') - this.#breachHarvested));
          this.#breachHarvested += gained;this.#host.restored?.('breach-harvest',gained);
          if (gained) this.#host.boonEffect?.('shield', target.x, target.y);
        } else {
          const gained = this.#combat.restoreHealth(Math.min(this.v('breach-harvest','health'), this.v('breach-harvest','cap') - this.#breachHarvested));
          this.#breachHarvested += gained;this.#host.restored?.('breach-harvest',gained);
          if (gained) this.#host.boonEffect?.('leech', target.x, target.y);
        }
      }
    }
    const killCause=cause??{chainId:eventId??this.#combat.nextMutationEventId('kill-element'),depth:0};
    const kindling=handlingOf(this.#combat.build,'scavenger');
    if(kindling==='b'&&(this.#burns.get(target.id)?.expiresAt??-1)>=this.#time)
      this.#spreadKindling(target,`${killCause.chainId}:kindling:${target.id}`,{...killCause,depth:killCause.depth+1},handlingNumber(this.#combat.build,'scavenger','targets')!);
    if(!kindling&&(this.#burns.get(target.id)?.expiresAt??-1)>=this.#time&&this.#combat.hasMutation('scavenger')&&killCause.depth<BUILD_LIMITS.maxDepth){
      const nearby=this.#host.targets().filter(t=>t.id!==target.id&&t.health>0&&Math.hypot(t.x-target.x,t.y-target.y)<=this.v('scavenger','radius')&&this.#host.canAffect?.(target,t)!==false).sort((a,b)=>Math.hypot(a.x-target.x,a.y-target.y)-Math.hypot(b.x-target.x,b.y-target.y)||a.id-b.id).slice(0,this.v('scavenger','targets'));
      for(const t of nearby)this.#ignite(t,{type:'damage',targetId:String(t.id),amount:4,source:'secondary',id:`${killCause.chainId}:kindling:${target.id}:${t.id}`,cause:{chainId:killCause.chainId,depth:killCause.depth+1}},this.v('scavenger','tick'),this.v('scavenger','duration'),false,false,true);
    }
    this.#elements.kill(target,source,killCause);
    this.#removeChill(target.id);this.#burns.delete(target.id);this.#thermalUntil.delete(target.id);this.#fireSlowUntil.delete(target.id);this.#phaseSlowUntil.delete(target.id);this.#supportSlowUntil.delete(target.id);
    const id = eventId ?? this.#combat.nextMutationEventId('kill');
    this.#dispatch({ id, cause: killCause, type: 'kill', targetId: String(target.id), source, resources: this.#combat.mutationResources(this.#shotWeapons.get(killCause.chainId)) });
  }

  update(deltaMs: number): void {
    if (!Number.isFinite(deltaMs) || deltaMs < 0) return;
    this.#time += deltaMs;
    const active = new Set(this.#host.targets().filter((target) => target.health > 0).map((target) => target.id));
    for (const [id, chill] of this.#chill) {
      if (chill.expiresAt <= this.#time || !active.has(id)) {
        this.#removeChill(id);

      }
    }
    this.#prepareMovement();
    for(const [id,burn]of this.#burns){
      const target=this.#host.targets().find(t=>t.id===id&&t.health>0);
      if(!target){this.#burns.delete(id);this.#thermalUntil.delete(id);continue;}
      let ticks=0;while(burn.nextTick<=this.#time+1e-7&&burn.nextTick<=burn.expiresAt+1e-7&&ticks++<4){
        if(!this.#host.targets().some(t=>t.id===id&&t.health>0))break;
        const applications=burn.applications.filter(entry=>entry.expiresAt+1e-7>=burn.nextTick);
        const strongest=applications.reduce((best,entry)=>entry.tickDamage>best.tickDamage?entry:best);
        const tickId=this.#combat.nextMutationEventId('burn-tick'),cause={chainId:tickId,depth:strongest.command.cause.depth};
        try{if(this.#damage(target,strongest.tickDamage*(!strongest.command.pilotLight&&familyBonuses(this.#combat.build).thermal?1.2:1),{...strongest.command,id:tickId,cause},'status',undefined,strongest.command.pilotLight?'boon:pilot-light':strongest.command.creditBoon==='scavenger'?'boon:scavenger':undefined,strongest.command.pilotLight?false:undefined)&&applications.some(entry=>!entry.firestorm&&!entry.command.pilotLight))this.#elements.burnTick(target,cause,tickId);}finally{this.secondaryBudget.delete(tickId);}
        if(++burn.ticks%this.#kindlingInterval===0&&this.#kindling&&!strongest.command.pilotLight&&strongest.command.cause.depth<BUILD_LIMITS.maxDepth){
          const form=handlingOf(this.#combat.build,'scavenger');
          if(form==='a'&&this.#host.targets().some(t=>t.id===id&&t.health>0&&!t.arrivalProtected))
            this.#spreadKindling(target,`${tickId}:contact`,{chainId:tickId,depth:strongest.command.cause.depth+1},1);
          if(!form){
            const neighbor=this.#host.targets().find(t=>t.id!==id&&t.health>0&&(this.#burns.get(t.id)?.expiresAt??0)<=this.#time&&Math.hypot(t.x-target.x,t.y-target.y)<=this.#kindlingContact&&this.#host.canAffect?.(target,t)!==false);
            if(neighbor)this.#ignite(neighbor,{type:'damage',targetId:String(neighbor.id),amount:4,source:'secondary',id:`${tickId}:contact`,cause:{chainId:tickId,depth:strongest.command.cause.depth+1}},this.#kindlingDamage,this.#kindlingDuration,false,false,true);
          }
        }
        burn.nextTick+=strongest.command.pilotLight?STATION_LINK_TUNING['pilot-light'].tick:this.#burnInterval;
      }
      if(this.#time>=burn.expiresAt){this.#burns.delete(id);this.#thermalUntil.delete(id);}
    }
    this.#elements.update(deltaMs);
    const cryo=familyBonuses(this.#combat.build).cryo;for(const target of this.#host.targets())this.#refreshSlow(target,cryo);
    for(const id of this.#slow.keys())if(!active.has(id))this.#slow.delete(id);
    // At most 100ms catch-up; body contacts sweep each resolved movement substep.
    let remaining = Math.min(deltaMs, 100);
    while (remaining > 0) {
      const step = Math.min(25, remaining);
      this.#stepLaunches(step);
      remaining -= step;
    }
  }

  reset(): void {
    for (const id of this.#slow.keys()) this.#host.setSlow(id, 1);
    this.#positions.clear();
    this.#chill.clear();
    this.#launches.clear();
    this.#killed.clear();
    this.#hits.clear();
    this.#shotWeapons.clear();this.#activeShot=undefined;
    this.#commands.length = 0;
    this.#focusBreak=undefined;this.#focusShots.clear();
    this.#elements.reset();this.#slow.clear();this.secondaryBudget.clear();this.#time = 0;this.#dashContact=undefined;this.#breachHarvested=0;this.#phaseDrained=0;this.#surgeUntil=0;this.#surgeCooldownUntil=0;this.#wallSlamKills.clear();this.#burns.clear();this.#thermalUntil.clear();this.#fireSlowUntil.clear();this.#phaseSlowUntil.clear();
    this.#combat.resetMutationEncounter();
  }

  /** The attack chain whose secondary damage is landing right now (see `#damage`). */
  #strikeChain:string|undefined;
  /** The last enemy a dash passed through and the chain its dash-through effects ran under. */
  #dashContact:{target:number;chain:string}|undefined;
  /**
   * Lands a dash's own contact damage under the chain its dash-through effects just used on the same enemy, so a Ram
   * that finishes an enemy its Shattershot thawed still makes a frozen kill. Any other target runs unchanged.
   */
  dashContact(id:number,run:()=>void):void{
    const contact=this.#dashContact;this.#dashContact=undefined;
    if(contact?.target!==id){run();return;}
    const outer=this.#strikeChain;this.#strikeChain=contact.chain;
    try{run();}finally{this.#strikeChain=outer;}
  }
  /**
   * True when the attack now landing is the one that just spent this enemy's freeze, so its killing hit still counts as a
   * frozen kill. `chain` names a weapon shot; secondary damage is recognised by the chain that is dealing it.
   */
  shatteredNow(id:number,chain?:string):boolean{return this.#elements.justThawed(id,chain??this.#strikeChain);}
  statuses(id:number){const alive=this.#host.targets().some(t=>t.id===id&&t.health>0),chillStacks=alive?this.#stacks(id):0;return{chilled:chillStacks>0,chillStacks,controlResisted:alive&&this.#elements.controlResisted(id),burning:alive&&(this.#burns.get(id)?.expiresAt??0)>this.#time,poisoned:alive&&this.#elements.poisoned(id),frozen:alive&&this.#elements.frozen(id),shocked:alive&&this.#elements.shocked(id)};}
  hurt(beforeArmor:number,afterArmor:number,player:{x:number;y:number}){this.#elements.hurt(beforeArmor,afterArmor,player);}
  #stacks(id:number){const c=this.#chill.get(id);return c&&c.expiresAt>this.#time?c.stacks:0;}
  #addChill(t:MutationTarget,stacks:number,duration:number,cryo?:CryoChillProducer){if(!this.#host.targets().some(x=>x.id===t.id&&x.health>0))return;this.#chill.set(t.id,{stacks:Math.max(stacks,this.#stacks(t.id)),expiresAt:Math.max(this.#time+duration,this.#chill.get(t.id)?.expiresAt??0),cryo:cryo?{producer:cryo,until:this.#time+duration}:this.#chill.get(t.id)?.cryo});this.#host.boonEffect?.('frost',t.x,t.y);if(cryo)this.#host.stationEvent?.({kind:'status',actor:t.id,status:'chill',producer:cryo,amount:stacks});}
  #refreshSlow(t:MutationTarget,cryo?:boolean){
    if(cryo===undefined){this.#prepareMovement();cryo=familyBonuses(this.#combat.build).cryo;}
    const stacks=this.#stacks(t.id);
    const otherSlow=Math.min(stacks?1-Math.min(.79,stacks*this.#chillSlow+(cryo?.05:0)):1,
      (this.#fireSlowUntil.get(t.id)??0)>this.#time?.55:1,(this.#phaseSlowUntil.get(t.id)??0)>this.#time?this.#phaseSlow:1,
      (this.#supportSlowUntil.get(t.id)??0)>this.#time?1-(handlingNumber(this.#combat.build,'phase-drain','slow')??0):1);
    const slow=Math.min(otherSlow,this.#elements.slow(t));
    this.#elements.wakeApplied(t,otherSlow);
    if((this.#slow.get(t.id)??1)!==slow){this.#slow.set(t.id,slow);this.#host.setSlow(t.id,slow);}
  }
  completedReload(_player:Readonly<{x:number;y:number}>):void{}

  #chainReaction(from:MutationTarget,hit:MutationTarget,direction:{x:number;y:number},speed:number,cause:BuildCause,id:string){
    const card='chain-reaction',form=this.form(card);
    if(!form||hit.arrivalProtected||cause.depth>=BUILD_LIMITS.maxDepth||speed<=0)return;
    const next={chainId:cause.chainId,depth:cause.depth+1};
    const amount=Math.min(this.n(card,'damageCap'),speed*this.n(card,'damagePerSpeed'))*this.#combat.potency(card);
    if(!this.#damage(hit,amount,{type:'damage',targetId:String(hit.id),amount,source:'secondary',cause:next,id,creditBoon:card}))return;
    this.#host.boonEffect?.('impact',hit.x,hit.y);
    let dx=direction.x,dy=direction.y;
    if(form==='b'){
      const side=this.#ordnanceTargets(hit,t=>{
        if(t.id===from.id||t.id===hit.id)return false;
        const x=t.x-hit.x,y=t.y-hit.y,d=Math.hypot(x,y);
        if(!d||d>this.n(card,'sideRange'))return false;
        const cosine=(x*dx+y*dy)/(d*speed);
        return cosine<=Math.cos(this.n(card,'sideMin')*Math.PI/180)&&cosine>=Math.cos(this.n(card,'sideMax')*Math.PI/180);
      })[0];
      if(!side)return;
      dx=side.x-hit.x;dy=side.y-hit.y;
    }
    const length=Math.hypot(dx,dy),force=Math.min(speed,this.n(card,'speedCap'))*this.n(card,'transfer');
    const live=this.#host.targets().find(t=>t.id===hit.id&&t.health>0);
    if(length)this.#startLaunch(live??hit,dx/length*force,dy/length*force,next,`${id}:transfer`,900,!live);
  }

  #ordnanceTargets(origin:MutationTarget,eligible:(t:MutationTarget)=>boolean){
    const distance=(t:MutationTarget)=>Math.hypot(t.x-origin.x,t.y-origin.y);
    return this.#host.targets().filter(t=>t.health>0&&!t.arrivalProtected&&eligible(t)&&this.#host.canAffect?.(origin,t)!==false)
      .sort((a,b)=>distance(a)-distance(b)||a.id-b.id);
  }

  #seismicImpact(origin:MutationTarget,normal:{x:number;y:number},cause:BuildCause,id:string){
    const card='seismic-impact',form=this.form(card);
    if(!form||cause.depth>=BUILD_LIMITS.maxDepth)return;
    const length=this.n(card,'length'),next={chainId:cause.chainId,depth:cause.depth+1};
    const amount=this.n(card,'damage')*this.#combat.potency(card);
    const targets=this.#ordnanceTargets(origin,t=>{
      const dx=t.x-origin.x,dy=t.y-origin.y,forward=dx*normal.x+dy*normal.y;
      if(form==='a')return Math.abs(dx*normal.y-dy*normal.x)<=length&&Math.abs(forward)<=this.n(card,'halfWidth');
      const d=Math.hypot(dx,dy);
      return d<=length&&forward>=d*Math.cos(this.n(card,'halfAngle')*Math.PI/180);
    }).slice(0,this.n(card,'targets'));
    let paid=false;
    for(const t of targets)if(this.#damage(t,amount,{type:'damage',targetId:String(t.id),amount,source:'secondary',visual:'wall-slam',cause:next,id:`${id}:wave:${t.id}`,creditBoon:card})&&!paid){
      paid=true;this.#host.boonEffect?.('impact',t.x,t.y);
    }
  }

  #remember(target: MutationTarget): void {
    this.#positions.set(target.id, { ...target });
  }

  #dispatch(event: BuildEvent, contact?:()=>void): boolean {
    const result = this.#combat.resolveMutationEvent(event);
    if(result.rejected)return false;
    contact?.(); // Accepted native contacts can react even without a damage boon.
    this.#commands.push(...result.commands);
    if (this.#executing) return true;
    this.#executing = true;
    try {
      while (this.#commands.length) this.#execute(this.#commands.shift()!);
    } finally {
      this.#executing = false;
    }
    if (event.type === 'wall-hit') {
      const targetId = Number(event.targetId);
      const origin=this.form('seismic-impact')&&this.#positions.get(targetId);
      if(origin&&event.normal&&event.impulse>0)this.#seismicImpact(origin,event.normal,event.cause,event.id);
      const live = Number.isSafeInteger(targetId) ? this.#host.targets().find(t => t.id === targetId && t.health > 0) : undefined;
      if (live) { this.#elements.stagger(live, Math.max(WALL_SLAM.staggerMs, this.#combat.hasMutation('breacher') ? this.v('breacher','stagger') : 0)); this.#refreshSlow(live); }
      if (live && this.#combat.hasMutation('shattershot') && this.form('shattershot')!=='a' && this.#stacks(live.id) > 0) {
        this.#triggerShatter(live, { chainId: event.cause.chainId, depth: event.cause.depth + 1 }, `${event.id}:wall-shatter`);
      }
    }
    return true;
  }

  #execute(command: BuildCommand): void {
    if (command.type === 'resources' || command.type === 'shot-bonus') return;
    const targetId = Number(command.type === 'explosion' ? command.centerTargetId : command.targetId);
    if (!Number.isSafeInteger(targetId)) return;
    const live = this.#host.targets().find((target) => target.id === targetId && target.health > 0);
    if (live) this.#remember(live);
    if (command.type === 'chill') {
      if (command.stacks === 0) {const target=live??this.#positions.get(targetId);if(target&&this.#stacks(targetId)>0)this.#elements.shatter(target);this.#removeChill(targetId);this.#elements.clearFreeze(targetId,command.cause.chainId);}
      if (!live) return;
      const before = this.#stacks(targetId);
      if (command.stacks > 0) this.#chill.set(targetId, { stacks: command.stacks, expiresAt: this.#time + command.durationMs, cryo:{producer:'cryogenic',until:this.#time + command.durationMs} });
      this.#host.setSlow(targetId, 1 - command.slowFraction);this.#slow.set(targetId,1-command.slowFraction);
      if(command.stacks>0){if(command.stacks>before&&this.#combat.hasMutation('cryogenic'))this.#host.cardWorked?.('cryogenic',live.x,live.y,'Chilled 1 enemy');this.#host.stationEvent?.({kind:'status',actor:targetId,status:'chill',producer:'cryogenic',amount:command.stacks});this.#host.boonEffect?.('frost',live.x,live.y);this.#elements.chilled(live,command.cause,command.id);}
    } else if (command.type === 'impulse') {
      const target = live ?? this.#positions.get(targetId);
      if (!target) return;
      this.#startLaunch(target,command.x,command.y,command.cause,command.id,900,!live,false,undefined,command.creditBoon);
    } else if (command.type === 'damage') {
      if (live){if(!command.visual)this.#host.boonEffect?.('impact',live.x,live.y);this.#damage(live, command.amount, command);}
    } else if (command.type === 'explosion') {
      const center = live ?? this.#positions.get(targetId);
      if (!center) return;
      if(command.visual==='shatter')this.#host.boonEffect?.('shatter',center.x,center.y,undefined,undefined,command.radius);
      else if(command.visual!=='wall-slam')this.#host.effect?.(center.x, center.y, command.radius);
      const targets = this.#host.targets().filter((target) => target.health > 0 && Math.hypot(target.x - center.x, target.y - center.y) <= command.radius && this.#host.canAffect?.(center,target)!==false)
        .sort((a, b) => Math.hypot(a.x - center.x, a.y - center.y) - Math.hypot(b.x - center.x, b.y - center.y) || a.id - b.id)
        .slice(0, command.maxTargets);
      for (const target of targets) {
        this.#damage(target, command.damage, command);
        if (!command.visual && !target.immovable && !target.resistant && this.#host.targets().some(t => t.id === target.id && t.health > 0)) {
          const dx = target.x - center.x, dy = target.y - center.y, dist = Math.hypot(dx, dy) || 1;
          this.#startLaunch(target,dx/dist*165,dy/dist*165,command.cause,`${command.id}:push:${target.id}`,700);
        }
      }
    }
  }

  #damage(target: MutationTarget, amount: number, command: BuildCommand, source:'status'|'boon'='boon',beforeDamage?:()=>void, card?:DamageCardKey, outcome?:string|false): boolean {
    const used=this.secondaryBudget.get(command.cause.chainId)??0;
    if((source!=='status'&&this.secondaryBudget.size>=4096&&!this.secondaryBudget.has(command.cause.chainId))||command.cause.depth>BUILD_LIMITS.maxDepth||used>=BUILD_LIMITS.maxEventsPerChain||!this.#host.targets().some(t=>t.id===target.id&&t.health>0))return false;
    this.secondaryBudget.set(command.cause.chainId,used+1);this.#remember(target);
    const outer=this.#strikeChain;this.#strikeChain=command.cause.chainId;
    let result:ReturnType<MutationHost['damage']>;
    try{
      beforeDamage?.();
      result = this.#host.damage(target.id, amount,source,card ?? (source==='status'?'status:burn':command.creditBoon?`boon:${command.creditBoon}`:undefined),outcome);
    }finally{this.#strikeChain=outer;}
    if (result.applied && result.died) {
      if ('visual' in command && command.visual === 'wall-slam') this.#wallSlamKills.add(target.id);
      this.kill(target, 'secondary', command.cause, `${command.id}:kill:${target.id}`);
    }
    // A fitted swap consumes its shared cooldown only on damage, not on contact.
    return result.applied && (card!=='boon:crossfire'||!this.form('crossfire')||result.damage>0);
  }

  #endLaunch(id: number, launch: Launch): void {
    this.#launches.delete(id);
    if (!launch.ghost) this.#host.stationEvent?.({kind:'launch-end',actor:id,action:launch.commandId});
  }

  #stepLaunches(deltaMs: number): void {
    const movedSupport=new Map<string,{count:number;at:MutationTarget}>();
    for (const [id, launch] of [...this.#launches]) {
      if (this.#launches.get(id) !== launch) continue;
      const before = launch.ghost ?? this.#host.targets().find((target) => target.id === id && target.health > 0);
      if (!before||before.arrivalProtected) { this.#endLaunch(id,launch); continue; }
      this.#remember(before);
      const from=this.#positions.get(id)!;
      const speed = Math.hypot(launch.x, launch.y);
      const dx = launch.x * deltaMs / 1000;
      const dy = launch.y * deltaMs / 1000;
      if(!Number.isFinite(dx)||!Number.isFinite(dy)){this.#endLaunch(id,launch);continue;}
      let blocked: boolean;
      if (launch.ghost) {
        const moved = this.#host.moveCorpse(before, dx, dy);
        launch.ghost = { ...before, x: moved.x, y: moved.y };
        blocked = moved.blocked;
      } else blocked = this.#host.move(id, dx, dy).blocked;
      const current = launch.ghost ?? this.#host.targets().find((target) => target.id === id && target.health > 0);
      if (!current) { if(this.#launches.get(id)===launch)this.#endLaunch(id,launch); continue; }
      const owner = launch.owner;
      if (!launch.ghost && (current.x!==from.x||current.y!==from.y))
        this.#host.stationEvent?.({kind:'launch-path',actor:id,action:launch.commandId,producer:launch.producer,from,to:current,anchor:owner?.anchor});
      if (owner && !owner.reported && !launch.ghost && this.#launches.get(id) === launch) {
        const { x, y } = owner.anchor;
        if (Math.hypot(current.x - x, current.y - y) < Math.hypot(from.x - x, from.y - y)) {
          owner.reported = true;
          this.#host.cardWorked?.(owner.kind, x, y);
        }
      }
      this.#remember(current);
      const contacts:Array<{target:MutationTarget;entry:number}>=[];
      const travelledX=current.x-from.x,travelledY=current.y-from.y;
      if(!launch.ghost&&(travelledX||travelledY)&&this.#pendingSupportPush.get(launch.cause.chainId)?.delete(id)){
        const prior=movedSupport.get(launch.cause.chainId);
        if(prior)prior.count++;else movedSupport.set(launch.cause.chainId,{count:1,at:current});
      }
      if(travelledX||travelledY){
        const targets=this.#host.targets();
        for(let i=0;i<Math.min(targets.length,BUILD_LIMITS.maxEncounterEvents);i++){
          const other=targets[i];
          if(other.health<=0||launch.touched.has(other.id))continue;
          const entry=sweptCircle(from,current,other,other.radius+current.radius);
          if(entry===null||entry===0&&travelledX*(other.x-from.x)+travelledY*(other.y-from.y)<=0)continue;
          const contact={x:from.x+travelledX*entry,y:from.y+travelledY*entry};
          if(this.#host.canAffect?.(from,contact)===false||this.#host.canAffect?.(contact,other)===false)continue;
          contacts.push({target:other,entry});
        }
      }
      contacts.sort((a,b)=>a.entry-b.entry||a.target.id-b.target.id);
      for(const {target:other,entry}of contacts){
        if(!this.#host.targets().some(t=>t.id===other.id&&t.health>0))continue;
        launch.touched.add(other.id);
        this.#host.launchCollision?.(from,other,false);
        this.#remember(other);
        if(this.#dispatch({ id: `${launch.commandId}:body:${other.id}`, cause: launch.cause, type: 'body-collision', targetId: String(other.id), impulse: speed, direction: { x: launch.x, y: launch.y } },()=>this.#elements.slam('body',current,{x:from.x+travelledX*entry,y:from.y+travelledY*entry},{x:-launch.x/speed,y:-launch.y/speed},launch.cause,`${launch.commandId}:body:${other.id}`)))this.#chainReaction(current,other,launch,speed,launch.cause,`${launch.commandId}:body:${other.id}`);
      }
      if (blocked) {
        if(!launch.ghost){
          this.#host.launchCollision?.(from,current,true);
          // A lethal environmental collision can hand off the body at its final wall pose.
          const stopped=this.#launches.get(id);
          if(stopped===launch&&stopped.ghost)this.#host.moveCorpse(stopped.ghost,0,0);
        }
        if(this.#launches.get(id)===launch)this.#endLaunch(id,launch);
        const to={x:from.x+dx,y:from.y+dy},reverse={x:-launch.x/speed,y:-launch.y/speed};
        const wall=()=>this.#host.wallContact?.(current,to)??{x:current.x,y:current.y,normal:reverse};
        const inward=(contact:ReturnType<typeof wall>)=>contact.normal.x||contact.normal.y?contact.normal:reverse;
        const seismicContact=this.form('seismic-impact')?wall():undefined;
        this.#dispatch({ id: `${launch.commandId}:wall`, cause: launch.cause, type: 'wall-hit', targetId: String(id), impulse: speed,
          ...(seismicContact?{normal:inward(seismicContact)}:{}) },()=>{
          const contact=seismicContact??wall();
          this.#host.wallSlam?.(current,to,speed,contact);
          this.#elements.slam('wall',current,contact,inward(contact),launch.cause,`${launch.commandId}:wall`);
        });
        continue;
      }
      launch.remainingMs -= deltaMs;
      const decay = Math.exp(-4 * deltaMs / 1000);
      launch.x *= decay;
      launch.y *= decay;
      if ((launch.remainingMs <= 0 || !launch.ghost && speed < 10)&&this.#launches.get(id)===launch) this.#endLaunch(id,launch);
    }
    for(const [chain,{count,at}] of movedSupport){
      this.#pendingSupportPush.delete(chain);
      this.#host.boonEffect?.('shatter',at.x,at.y);
      this.#host.cardWorked?.('shock-absorber',at.x,at.y,`Pushed ${count}`);
    }
    for(const [chain,ids] of this.#pendingSupportPush)
      if(![...ids].some(id=>this.#launches.get(id)?.cause.chainId===chain))this.#pendingSupportPush.delete(chain);

  }
}
