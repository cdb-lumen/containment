import {room41Marks, room41Traffic} from './Room41Kit';
import {paintFixtureShadow} from './ArenaFixtures';
import {paintRoomFunction} from './RoomFunctionMarks';
import type {Point,RoomTemplate} from '../../game/roguelike/types';
import {shipInteriorFurnishings} from '../../game/roguelike/shipInteriorFurnishings';
import {roomValueProfile} from '../lighting/RoomValueStandard';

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

const roomTraffic: Readonly<Record<string, readonly (readonly [number, number, number, number])[]>> = {
  'manual-control-chamber': [[0, 477, 1280, 86], [594, 0, 92, 1040]],
  'coolant-plant': [[0, 438, 1360, 84], [398, 0, 76, 960], [892, 0, 76, 960]],
  'swarm-junction': [[0, 467, 1200, 106], [550, 0, 100, 1040]],
  'shielding-gate': [[0, 424, 1408, 112], [520, 740, 370, 76]],
};

function paintTraffic(c: CanvasRenderingContext2D, room: RoomTemplate): void {
  const lanes = roomTraffic[room.id] ?? room41Traffic[room.id];
  if (!lanes) return;
  for (const [x, y, width, depth] of lanes) {
    const horizontal = width > depth;
    c.fillStyle = 'rgba(106,115,111,.25)';
    c.fillRect(x, y, width, depth);
    c.fillStyle = 'rgba(27,36,38,.65)';
    if (horizontal) {
      c.fillRect(x, y, width, 5);
      c.fillRect(x, y + depth - 5, width, 5);
    } else {
      c.fillRect(x, y, 5, depth);
      c.fillRect(x + width - 5, y, 5, depth);
    }
    c.fillStyle = 'rgba(122,129,118,.50)';
    const length = horizontal ? width : depth;
    for (let offset = 12; offset < length - 4; offset += 42) {
      if (horizontal) c.fillRect(x + offset, y + 6, 19, 2.5);
      else c.fillRect(x + 6, y + offset, 2.5, 19);
    }
  }
  const mark = room41Marks[room.id];
  if (mark) {
    const [x, y, label, vertical] = mark;
    c.save();
    c.translate(x, y);
    if (vertical) c.rotate(-Math.PI / 2);
    c.fillStyle = 'rgba(89,104,102,.62)';
    c.fillRect(-52, -20, 104, 37);
    c.fillStyle = 'rgba(39,47,48,.89)';
    c.fillRect(-48, -17, 96, 29);
    c.fillStyle = 'rgba(140,145,127,.77)';
    c.font = 'bold 16px Barlow, sans-serif';
    c.textAlign = 'center';
    c.fillText(label, 0, 4);
    for (const screw of [-44, 44]) c.fillRect(screw, 8, 3, 3);
    c.restore();
  }
  c.strokeStyle = 'rgba(91,105,106,.62)';
  c.lineWidth = 8;
  for (const r of [...room.obstacles, ...room.incidentObstacles ?? []]) {
    c.strokeRect(r.x, r.y, r.width, r.height);
  }
  for (const ring of [room.boundary, ...room.voids ?? []]) {
    if (!ring?.length) continue;
    c.beginPath();
    c.moveTo(ring[0].x, ring[0].y);
    for (const p of ring.slice(1)) c.lineTo(p.x, p.y);
    c.closePath();
    c.stroke();
  }
}

const ruptureTrails: Readonly<Record<string, {path: string; edge: string; fill: string}>> = {
  'coolant-plant': {
    path: 'M 390 321 Q 428 333 436 365 Q 452 387 473 401 L 461 416 Q 415 402 412 375 Q 411 350 372 330 Z',
    edge: '#536e70', fill: '#3c5559',
  },
  'swarm-junction': {
    path: 'M 278 342 Q 290 374 308 383 L 321 412 L 362 430 L 345 438 L 317 427 L 297 407 L 268 392 L 264 354 Z',
    edge: '#615751', fill: '#443d3c',
  },
  'shielding-gate': {
    path: 'M 430 437 L 456 456 L 475 451 L 503 479 L 513 477 L 541 496 L 510 486 L 498 487 L 473 462 L 453 467 L 431 451 Z',
    edge: '#5b5969', fill: '#383740',
  },
  'manual-control-chamber': {
    path: 'M 473 547 L 511 531 L 535 494 L 554 478 L 572 435 L 592 392 L 607 398 L 587 442 L 563 485 L 542 504 L 520 540 L 480 556 Z',
    edge: '#6d5948', fill: '#3a3530',
  },
};

function paintRuptureTrail(c: CanvasRenderingContext2D, id: string): void {
  const trail = ruptureTrails[id];
  if (!trail) return;
  const path = new Path2D(trail.path);
  c.strokeStyle = trail.edge;
  c.lineWidth = 4;
  c.stroke(path);
  c.fillStyle = trail.fill;
  c.fill(path);
}

export function paintFightingDeck(c:CanvasRenderingContext2D,room:RoomTemplate,arena:Point){
  const profile=roomValueProfile(room.id);
  if(!profile?.landmark)return;
  c.save();clipFightingDeck(c,room);c.globalCompositeOperation='source-over';
  const rgb=profile.tint, seed=[...room.id].reduce((a,b)=>a+b.charCodeAt(0),0);
  const tint=(gain:number,alpha:number)=>'rgba('+[16,8,0].map(s=>Math.round(((rgb>>s)&255)*gain)).join(',')+','+alpha+')';
  const width=93+seed%68,depth=58+seed%39;
  for(let row=-1;row*depth<room.height;row++)for(let col=-1;col*width<room.width;col++){
    const x=col*width+(row%2)*width*.48,y=row*depth;
    const variation=(Math.abs(row*11+col*7+seed)%5)*.026;
    c.fillStyle=tint(.43+variation,.54);c.fillRect(x+2,y+2,width-3,depth-3);
    c.fillStyle='rgba(13,23,27,.50)';c.fillRect(x,y,width,2);c.fillRect(x,y,2,depth);
    c.fillStyle=tint(.72,.53);c.fillRect(x+3,y+2,width-6,2.5);
  }
  paintTraffic(c, room);
  // A trimmed drainage grate interrupts the plate seams along the fighting lane.
  c.save();c.translate(arena.x,arena.y);c.rotate((seed%7-3)*.14);
  c.fillStyle='#556263';c.fillRect(-159,32,318,43);
  c.fillStyle='#202c31';c.fillRect(-156,35,312,37);
  c.fillStyle='#515c5c';
  for(let x=-150;x<154;x+=10)c.fillRect(x,36,3,35);
  c.fillRect(-156,52,312,3);c.restore();
  paintRoomFunction(c,room,arena);
  paintRuptureTrail(c, room.id);
  paintFixtureShadow(c,room,arena,profile.perimeter.inner*32);
  c.restore();
}
