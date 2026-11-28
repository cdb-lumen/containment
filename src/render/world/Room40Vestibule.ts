import type {Group} from 'three';
import type {RoomTemplate} from '../../game/roguelike/types';
import {clipFightingDeck} from './FightingDeck';
import {paintIncidentDeck} from './Inc13DeckPaint';

/** The control vestibule puts power routing and foot traffic into distinct deck bands. */
export function addRoom40Vestibule(root: Group, room: RoomTemplate): void {
  if (room.id !== 'manual-control-chamber') return;
  paintIncidentDeck(root, 'room40-authorization-vestibule', [0, 345, 435, 350], c => {
    c.save();
    clipFightingDeck(c, room);
    c.fillStyle = '#4f4537';
    c.fillRect(33, 462, 400, 116);
    for (let x = 34, index = 0; x < 425; x += 52, index++) {
      c.fillStyle = index % 2 ? '#645039' : '#786247';
      c.fillRect(x + 1, 466, 48, 108);
      c.fillStyle = '#282d2c';
      c.fillRect(x + 49, 466, 3, 108);
      c.fillRect(x + 5, 474, 2, 3);
      c.fillRect(x + 43, 567, 2, 3);
    }
    for (const y of [462, 575]) {
      c.fillStyle = '#94724b';
      c.fillRect(39, y, 390, 4);
      c.fillStyle = '#292c28';
      for (let x = 44; x < 415; x += 28) c.fillRect(x, y, 10, 4);
    }
    const cable = new Path2D('M 35 426 H 157 L 226 381 H 388 L 428 407');
    c.strokeStyle = '#262d2e';
    c.lineWidth = 20;
    c.stroke(cable);
    c.strokeStyle = '#8e6745';
    c.lineWidth = 5;
    c.stroke(cable);
    c.translate(0, 6);
    c.strokeStyle = '#5a7773';
    c.lineWidth = 3;
    c.stroke(cable);
    c.restore();
  }, .0217, c => {
    c.save();
    clipFightingDeck(c, room);
    for (let x = 34, index = 0; x < 425; x += 52, index++) {
      c.fillStyle = index % 2 ? '#75604a' : '#927350';
      c.fillRect(x + 1, 466, 48, 108);
    }
    c.fillStyle = '#b38b58';
    for (const y of [462, 575]) c.fillRect(39, y, 390, 4);
    const cable = new Path2D('M 35 426 H 157 L 226 381 H 388 L 428 407');
    c.strokeStyle = '#ab7853';
    c.lineWidth = 4;
    c.stroke(cable);
    c.restore();
  });
}
