import { RETURN_PAD, STATION_LINK_TUNING } from '../stations';
import type { Point } from '../types';
import type { StationHandler, StationEvent, StationHost, StationSite } from './events';

const pad = Object.fromEntries(RETURN_PAD.stats.map(({key,value})=>[key,value]));
const cold = STATION_LINK_TUNING['cold-crossing'];
const distance = (a:Point,b:Point) => Math.hypot(a.x-b.x,a.y-b.y);

type Pad = StationSite & {landing:Point; spent:boolean; entries:number; paidLaneUntil?:number};
export class FlightDeckRuntime implements StationHandler {
  private active?: Pad;
  private serial = 0;

  site() { return this.active; }
  reset() { this.active = undefined; this.serial = 0; }
  advance(now: number) {
    if (this.active && now >= this.active.until) this.active = undefined;
  }

  /** `entryMs` asks where each body will stand when the foot arrives. Payment always reads present positions. */
  private candidates(site:Pad, host:StationHost, lane:boolean, horizon=0, entryMs=0) {
    const dx=site.landing.x-site.at.x, dy=site.landing.y-site.at.y;
    const length=Math.hypot(dx,dy), ux=dx/length, uy=dy/length;
    return host.targets().filter(t=>{
      if(t.id<=0||t.immovable||t.health<=0||t.arrivalProtected)return false;
      const at=entryMs?host.position(t,entryMs):t;
      if(!host.visible(site.at,at))return false;
      if(!lane)return !t.resistant&&!t.immovable&&distance(at,site.at)<=pad.reach;
      const x=at.x-site.at.x,y=at.y-site.at.y, along=x*ux+y*uy;
      return along>=0&&along<=Math.min(length,cold.length)&&Math.abs(x*uy-y*ux)<=cold.width/2&&
        host.cryoWitness(t.id,horizon)&&(t.resistant||t.immovable ? host.canDeckStagger(t,cold.stagger) : !host.statuses(t.id).frozen);
    }).sort((a,b)=>distance(site.at,a)-distance(site.at,b)||a.id-b.id);
  }

  cue(now:number, player:Point, speed:number, host:StationHost) {
    const site=this.active;
    if(!site||site.spent||now>=site.until||!host.owns('cold-crossing'))return;
    const gap=distance(player,site.at)-pad['pad radius'];
    if(gap<=0)return;
    const entry=gap/speed*1000, horizon=entry+50;
    // Bright promises the next footstep, so it counts only bodies still chilled and still in the lane then.
    const bright=horizon+now<site.until&&gap<=speed*.15&&
      host.visible(player,site.at)&&this.candidates(site,host,true,horizon,entry).length>0;
    return bright||this.candidates(site,host,true).length?{bright}:undefined;
  }

  accept(event:StationEvent,host:StationHost) {
    if(event.kind==='dash-land'&&distance(event.from,event.to)>=pad['dash distance']){
      this.active={serial:++this.serial,at:{...event.from},landing:{...event.to},until:event.now+pad.lifetime,spent:false,entries:0};
      return;
    }
    const site=this.active;
    if(event.kind!=='foot-path'||!site||site.spent||event.now>=site.until||
      distance(event.from,site.at)<=pad['pad radius']||distance(event.to,site.at)>pad['pad radius'])return;
    site.entries++;
    const pay=(id:'return-pad'|'cold-crossing',targets:{id:number;x:number;y:number}[],outcome:string,frozen=0)=>{
      if(targets.length)host.deckPaid(id,targets[0],outcome,targets.map(t=>t.id),frozen);
    };
    let frozen=0, staggered=0;
    const affected=new Set<number>();
    const lane=host.owns('cold-crossing')?this.candidates(site,host,true):[];
    const crossed:{id:number;x:number;y:number}[]=[];
    let frozenPoint:typeof crossed[number]|undefined;
    for(const t of lane){
      if(t.resistant||t.immovable){
        if(!host.deckStagger(t,cold.stagger))continue;
        staggered++;
      }else{
        if(!host.deckFreeze(t,cold.freeze))continue;
        frozen++;frozenPoint??=t;
      }
      affected.add(t.id);crossed.push(t);
      if(crossed.length>=cold.targets)break;
    }
    if(frozenPoint&&crossed[0]!==frozenPoint){
      const index=crossed.indexOf(frozenPoint);
      [crossed[0],crossed[index]]=[crossed[index],crossed[0]];
    }
    if(crossed.length)site.paidLaneUntil=event.now+450;
    // Light bodies freeze and resistant ones stagger: a mixed lane names both counts.
    pay('cold-crossing',crossed,!staggered?`Froze ${frozen} in lane`:!frozen?`Staggered ${staggered} in lane`:`Froze ${frozen}, staggered ${staggered} in lane`,frozen);
    const pursuit=this.candidates(site,host,false).filter(t=>!affected.has(t.id));
    const stopped:{id:number;x:number;y:number}[]=[];
    for(const t of pursuit){
      if(host.stagger(t,pad.stagger))stopped.push(t);
      if(stopped.length>=pad.targets)break;
    }
    pay('return-pad',stopped,`Staggered ${stopped.length} on return`);
    site.spent=!!(crossed.length||stopped.length);
  }
}
