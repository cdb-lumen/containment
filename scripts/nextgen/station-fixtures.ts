import type { DepthGame } from '../../src/DepthGame';
import { applyOffer, stationOffer } from '../../src/game/roguelike/cacheDraft';
import type { StationCardId } from '../../src/game/roguelike/stations';
import { canOccupyExpedition, hasClearExpeditionShot } from '../../src/game/world/expeditionGeometry';

export function grantStationCards(game: DepthGame, ids: readonly StationCardId[]) {
  let build = game.expedition.build;
  for (const id of ids) {
    if (build.stationCards?.includes(id)) continue;
    build = applyOffer(build, stationOffer(id));
  }
  game.expedition = Object.freeze({...game.expedition, build});
  game.combat.setBuild(build);
}

/** Rear brute and two lighter actors just outside the primary axis, inside the return strip. */
export function stageCryoLane(game: DepthGame) {
  const {geometry} = game, spawn = geometry.playerSpawn;
  for(let offset=0;offset<=240;offset+=32){
    for(let i=0;i<16;i++){
      const angle=i*Math.PI/8, dx=Math.cos(angle), dy=Math.sin(angle);
      const origin={x:spawn.x+dx*offset,y:spawn.y+dy*offset};
      const at=(along:number,side:number)=>({x:origin.x+dx*along-dy*side,y:origin.y+dy*along+dx*side});
      const seed=at(136,0), first=at(64,25), second=at(101,-25);
      if(!canOccupyExpedition(geometry,origin,game.player.radius)||!canOccupyExpedition(geometry,seed,34)||
        ![first,second].every(p=>canOccupyExpedition(geometry,p,15)&&hasClearExpeditionShot(geometry,seed,p))||
        !hasClearExpeditionShot(geometry,origin,seed))continue;
      game.enemies.reset();
      game.bullets=[];game.pools=[];
      game.player.x=origin.x;game.player.y=origin.y;
      const rear=game.enemies.spawn('brute',seed.x,seed.y,false,{healthScale:4});
      const near=[first,second].map(p=>game.enemies.spawn('crawler',p.x,p.y,false,{healthScale:4}));
      if(!rear.spawned||near.some(e=>!e.spawned))continue;
      for(const actor of [rear,...near])if(actor.spawned)game.enemies.stagger(actor.enemy.id,2500);
      return {angle,mark:rear.enemy.id,recipients:near.flatMap(e=>e.spawned?[e.enemy.id]:[])};
    }
  }
  throw new Error('No clear Ice Stitch fixture lane in this room');
}

/** Finds a clear combat formation before the native projectile actions are staged. */
export function stageGunneryFormation(game: DepthGame, id: StationCardId) {
  const {geometry} = game, spawn = geometry.playerSpawn;
  for(let offset=0;offset<=240;offset+=32)for(let i=0;i<32;i++){
    const angle=i*Math.PI/16, dx=Math.cos(angle), dy=Math.sin(angle);
    const origin={x:spawn.x+dx*offset,y:spawn.y+dy*offset};
    const at=(along:number,side:number)=>({x:origin.x+dx*along-dy*side,y:origin.y+dy*along+dx*side});
    const mark=at(136,0);
    const extra=id==='pilot-light'?[at(236,70),at(185,35)]:
      id==='return-round'?[at(205,0),at(92,19)]:[at(135,64),at(135,-64)];
    if(!canOccupyExpedition(geometry,origin,game.player.radius)||!canOccupyExpedition(geometry,mark,22)||
      !hasClearExpeditionShot(geometry,origin,mark)||
      !extra.every(p=>canOccupyExpedition(geometry,p,16)&&hasClearExpeditionShot(geometry,mark,p)))continue;
    let bankAngle: number|undefined;
    if(id==='bank-warrant'){
      for(let j=1;j<=24;j++){
        const yaw=angle+(j%2?1:-1)*Math.ceil(j/2)*.057, x=Math.cos(yaw),y=Math.sin(yaw);
        if(Math.abs((mark.x-origin.x)*y-(mark.y-origin.y)*x)<35)continue;
        for(let distance=40;distance<=290;distance+=8){
          const p={x:origin.x+x*distance,y:origin.y+y*distance};
          if(!canOccupyExpedition(geometry,p,2)){
            const previous={x:p.x-x*8,y:p.y-y*8};
            if(Math.hypot(previous.x-mark.x,previous.y-mark.y)<190&&hasClearExpeditionShot(geometry,previous,mark))bankAngle=yaw;
            break;
          }
        }
        if(bankAngle!==undefined)break;
      }
      if(bankAngle===undefined)continue;
    }
    game.enemies.reset();
    game.bullets=[];game.pools=[];
    game.player.x=origin.x;game.player.y=origin.y;
    const seed=game.enemies.spawn('brute',mark.x,mark.y,false,{healthScale:4});
    if(!seed.spawned)continue;
    game.enemies.stagger(seed.enemy.id,2500);
    return {angle,mark:seed.enemy.id,bankAngle,origin,extra};
  }
  throw Error('No clear Gunnery formation for '+id);
}

/** One pursuer in the dash lane. A slow lets the screenshots isolate each cue state. */
export function stageFlightDeckLane(game:DepthGame) {
  const {geometry}=game,origin=geometry.playerSpawn;
  for(let i=0;i<16;i++){
    const angle=i*Math.PI/8,dx=Math.cos(angle),dy=Math.sin(angle);
    const point=(d:number)=>({x:origin.x+dx*d,y:origin.y+dy*d});
    const foe=point(70),end=point(150);
    if(!canOccupyExpedition(geometry,foe,20)||!canOccupyExpedition(geometry,end,game.player.radius)||
      !hasClearExpeditionShot(geometry,origin,end))continue;
    game.enemies.reset();
    game.bullets=[];game.pools=[];
    game.player.x=origin.x;game.player.y=origin.y;
    const spawn=game.enemies.spawn('crawler',foe.x,foe.y,false,{healthScale:4});
    if(spawn.spawned)return {angle,actor:spawn.enemy.id,origin};
  }
  throw Error('No clear Flight Deck fixture lane');
}
