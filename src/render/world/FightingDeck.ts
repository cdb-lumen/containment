import type {Point,RoomTemplate} from '../../game/roguelike/types';
import {shipInteriorFurnishings} from '../../game/roguelike/shipInteriorFurnishings';

/** Keep albedo, wet reflections and contact paint on supported deck. */
export function clipFightingDeck(c:CanvasRenderingContext2D,room:RoomTemplate){
  const hull=new Path2D();
  for(const ring of [room.boundary,...room.voids??[]]){
    if(!ring?.length)continue;
    hull.moveTo(ring[0].x,ring[0].y);
    for(const p of ring.slice(1))hull.lineTo(p.x,p.y);
    hull.closePath();
  }
  if(!room.boundary)hull.rect(0,0,room.width,room.height);
  c.clip(hull,'evenodd');
  for(const r of [...room.obstacles,...room.incidentObstacles??[],...shipInteriorFurnishings(room).flatMap(f=>f.colliders)]){
    const solids=new Path2D();solids.rect(0,0,room.width,room.height);
    solids.moveTo(r.x,r.y);solids.lineTo(r.x,r.y+r.height);
    solids.lineTo(r.x+r.width,r.y+r.height);solids.lineTo(r.x+r.width,r.y);solids.closePath();
    c.clip(solids,'evenodd');
  }
}

const wetContour=()=>new Path2D('M-37 0 Q-35 -8 -15 -6 Q-2 -12 7 -7 Q34 -9 38 -1 Q34 4 14 3 Q0 10 -19 5 Q-39 8 -37 0Z');

export function paintDeckWetMask(c:CanvasRenderingContext2D,arena:Point){
  c.save();c.translate(arena.x-64,arena.y+29);
  c.globalCompositeOperation='destination-out';c.fillStyle='rgba(0,0,0,.78)';
  c.fill(wetContour());c.restore();
}

// A single stain can be baked into the deck's wear texture.
const ruptureTrails: Readonly<Record<string, string>> = {
  'coolant-plant': 'M390 321 Q428 333 436 365 Q452 387 473 401 L461 416 Q415 402 412 375 Q411 350 372 330 Z',
  'swarm-junction': 'M278 342 Q290 374 308 383 L321 412 L362 430 L345 438 L317 427 L297 407 L268 392 L264 354 Z',
  'shielding-gate': 'M430 437 L456 456 L475 451 L503 479 L513 477 L541 496 L510 486 L498 487 L473 462 L453 467 L431 451 Z',
  'manual-control-chamber': 'M473 547 L511 531 L535 494 L554 478 L572 435 L592 392 L607 398 L587 442 L563 485 L542 504 L520 540 L480 556 Z',
};

export function paintFightingDeck(c:CanvasRenderingContext2D,room:RoomTemplate,_arena:Point){
  const trail=ruptureTrails[room.id];
  if(!trail)return;
  c.save();
  clipFightingDeck(c,room);
  c.fillStyle='rgba(53,61,60,.32)';
  c.fill(new Path2D(trail));
  c.restore();
}
