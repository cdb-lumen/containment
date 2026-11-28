import type {Group} from 'three';
import type {RoomTemplate} from '../../game/roguelike/types';
import {clipFightingDeck} from './FightingDeck';
import {paintIncidentDeck} from './Inc13DeckPaint';
import {room41DoorStations} from './Room41Doors';
import {room41Marks, room41Traffic} from './Room41Kit';

export function addRoom41Deck(root: Group, room: RoomTemplate): void {
  const lanes = room41Traffic[room.id];
  const stations = room41DoorStations[room.id];
  const mark = room41Marks[room.id];
  if (!lanes || !stations || !mark) return;
  paintIncidentDeck(root, 'room40-deck-wear-' + room.id, [0, 0, room.width, room.height], c => {
    clipFightingDeck(c, room);
    for (const [x, y, w, d] of lanes) {
      const horizontal = w > d;
      c.save();
      c.translate(x, y);
      if (!horizontal) {
        c.translate(w, 0);
        c.rotate(Math.PI / 2);
      }
      const length = horizontal ? w : d;
      const span = horizontal ? d : w;
      c.fillStyle = 'rgba(59,65,61,.52)';
      c.fillRect(0, 0, length, span);
      for (const edge of [2, span - 6]) {
        c.fillStyle = 'rgba(86,92,79,.84)';
        c.fillRect(0, edge, length, 4);
        c.fillStyle = 'rgba(44,53,51,.90)';
        for (let step = 15; step < length - 16; step += 53) {
          c.fillRect(step, edge, 15, 4);
        }
      }
      c.fillStyle = 'rgba(31,42,44,.69)';
      for (let step = 46; step < length; step += 93) c.fillRect(step, 6, 2, span - 12);
      c.restore();
    }
    for (let side = 0; side < 2; side++) {
      const x = stations[side * 2], y = stations[side * 2 + 1];
      c.save();
      c.translate(x, y);
      c.scale(side === 0 ? 1 : -1, 1);
      c.fillStyle = 'rgba(105,96,74,.88)';
      c.fillRect(4, -64, 91, 128);
      c.fillStyle = 'rgba(49,54,50,.88)';
      c.fillRect(7, -54, 80, 108);
      for (let slat = -46; slat <= 46; slat += 13) {
        c.fillRect(89, slat, 5, 7);
        c.fillRect(13, slat, 5, 7);
      }
      c.restore();
    }
    const [x, y, label, vertical] = mark;
    c.save();
    c.translate(x, y);
    if (vertical) c.rotate(-Math.PI / 2);
    c.fillStyle = 'rgba(89,104,102,.72)';
    c.fillRect(-52, -20, 104, 37);
    c.fillStyle = 'rgba(39,47,48,.89)';
    c.fillRect(-48, -17, 96, 29);
    c.fillStyle = 'rgba(140,145,127,.77)';
    c.font = 'bold 16px Barlow, sans-serif';
    c.textAlign = 'center';
    c.fillText(label, 0, 4);
    for (const screw of [-44, 44]) c.fillRect(screw, 8, 3, 3);
    c.restore();

    c.strokeStyle = 'rgba(91,105,106,.65)';
    c.lineWidth = 9;
    for (const rectangle of room.obstacles) c.strokeRect(rectangle.x, rectangle.y, rectangle.width, rectangle.height);
    for (const ring of room.voids ?? []) {
      c.beginPath();
      c.moveTo(ring[0].x, ring[0].y);
      for (const p of ring.slice(1)) c.lineTo(p.x, p.y);
      c.closePath();
      c.stroke();
    }
  });
}
