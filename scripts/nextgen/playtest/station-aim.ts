import type { DepthGame } from '../../../src/DepthGame';
import { handlingNumber } from '../../../src/game/roguelike/handlingVariants';
import { canOccupyExpedition, hasClearExpeditionShot } from '../../../src/game/world/expeditionGeometry';

type Contact = {id:number;x:number;y:number;radius?:number;visible:boolean;clear:boolean;vulnerable?:boolean};

/** Candidate wall points observable along sampled rays. The native Wall Bank still picks and pays the hit. */
export function observeWallBank(game: DepthGame, enemies: readonly Contact[]) {
  if(!game.expedition.build.stationCards?.includes('bank-warrant'))return;
  const {geometry, player}=game, range=handlingNumber(game.expedition.build,'ricochet-rounds','range');
  if(!range)return;
  const seen=enemies.filter(enemy=>enemy.visible&&enemy.clear&&enemy.vulnerable!==false);
  const target=seen.find(enemy=>enemy.id===game.spotterMarkId);
  if(!target)return;
  const angle=Math.atan2(target.y-player.y,target.x-player.x);
  for(let i=1;i<=16;i++){
    const yaw=angle+(i%2?-1:1)*Math.ceil(i/2)*.08, ux=Math.cos(yaw),uy=Math.sin(yaw);
    if(seen.some(enemy=>{
      const dx=enemy.x-player.x,dy=enemy.y-player.y;
      return dx*ux+dy*uy>0&&Math.abs(dx*uy-dy*ux)<(enemy.radius??18)+5;
    }))continue;
    for(let distance=32;distance<=320;distance+=8){
      const wall={x:player.x+ux*distance,y:player.y+uy*distance};
      if(canOccupyExpedition(geometry,wall,3))continue;
      const approach={x:wall.x-ux*8,y:wall.y-uy*8};
      const gap=Math.hypot(target.x-approach.x,target.y-approach.y);
      if(gap<=range&&hasClearExpeditionShot(geometry,approach,target)&&!seen.some(enemy=>enemy.id!==target.id&&
        Math.hypot(enemy.x-approach.x,enemy.y-approach.y)<gap&&hasClearExpeditionShot(geometry,approach,enemy))){
        return {x:approach.x,y:approach.y,id:target.id};
      }
      break;
    }
  }
}
