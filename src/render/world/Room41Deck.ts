import type {Group} from 'three';
import type {RoomTemplate} from '../../game/roguelike/types';
import {clipFightingDeck} from './FightingDeck';
import {paintIncidentDeck} from './Inc13DeckPaint';
import {room41DoorStations} from './Room41Doors';
import {room41Marks, room41Traffic} from './Room41Kit';
import {paintRoom41WorkZoneIllumination, paintRoom41WorkZones} from './Room41WorkZones';
import {paintRoom41RelayTrench} from './Room41RelayRacks';

export function addRoom41Deck(root: Group, room: RoomTemplate): void {
  const lanes = room41Traffic[room.id];
  const stations = room41DoorStations[room.id];
  const mark = room41Marks[room.id];
  if (!lanes || !stations || !mark) return;
  paintIncidentDeck(root, 'room41-deck-wear-' + room.id, [0, 0, room.width, room.height], c => {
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
      c.fillStyle = 'rgba(46,50,46,.74)';
      c.fillRect(0, 0, length, span);
      for (const edge of [2, span - 9]) {
        c.fillStyle = 'rgba(104,107,91,.90)';
        c.fillRect(0, edge, length, 7);
        c.fillStyle = 'rgba(44,53,51,.90)';
        for (let step = 15; step < length - 16; step += 53) {
          c.fillRect(step, edge, 15, 7);
        }
      }
      c.fillStyle = 'rgba(31,42,44,.69)';
      for (let step = 46; step < length; step += 93) c.fillRect(step, 6, 2, span - 12);
      c.restore();
    }
    paintRoom41WorkZones(c, room);
    for (let side = 0; side < 2; side++) {
      const x = stations[side * 2], y = stations[side * 2 + 1];
      c.save();
      c.translate(x, y);
      c.scale(side === 0 ? 1 : -1, 1);
      c.fillStyle = 'rgba(131,113,78,.94)';
      c.fillRect(16, -70, 104, 140);
      c.fillStyle = 'rgba(49,54,50,.88)';
      c.fillRect(19, -56, 88, 112);
      for (let slat = -46; slat <= 46; slat += 13) {
        c.fillRect(112, slat, 6, 7);
        c.fillRect(13, slat, 5, 7);
      }
      c.restore();
    }
    if (room.id === 'relay-racks') paintRoom41RelayTrench(c);
    const [x, y, label, vertical] = mark;
    c.save();
    c.translate(x, y);
    if (vertical) c.rotate(-Math.PI / 2);
    if (room.id === 'infested-workshop') c.scale(.48, .48);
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

    c.strokeStyle = 'rgba(93,106,104,.78)';
    c.lineWidth = 12;
    for (const rectangle of room.obstacles) c.strokeRect(rectangle.x, rectangle.y, rectangle.width, rectangle.height);
    for (const ring of room.voids ?? []) {
      c.beginPath();
      c.moveTo(ring[0].x, ring[0].y);
      for (const p of ring.slice(1)) c.lineTo(p.x, p.y);
      c.closePath();
      c.stroke();
    }
  }, .0215, c => {
    clipFightingDeck(c, room);
    paintRoom41WorkZoneIllumination(c, room);
    for (let side = 0; side < 2; side++) {
      const x = stations[side * 2], y = stations[side * 2 + 1];
      c.fillStyle = '#575442';
      c.fillRect(x + (side === 0 ? 113 : -119), y - 59, 6, 118);
    }
  });
}
