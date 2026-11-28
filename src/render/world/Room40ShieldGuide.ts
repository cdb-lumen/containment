import type {Group} from 'three';
import type {RoomTemplate} from '../../game/roguelike/types';
import {clipFightingDeck} from './FightingDeck';
import {paintIncidentDeck} from './Inc13DeckPaint';

export function addRoom40ShieldGuide(root: Group, room: RoomTemplate): void {
  if (room.id !== 'shielding-gate') return;
  paintIncidentDeck(root, 'room40-shield-guide', [365, 286, 660, 368], c => {
    c.save();
    clipFightingDeck(c, room);
    const guide = new Path2D('M 405 347 L 405 506 L 552 515 L 584 534 L 662 548 L 744 570 L 849 595 L 978 633');
    c.lineJoin = 'bevel';
    c.strokeStyle = '#343a46';
    c.lineWidth = 39;
    c.stroke(guide);
    for (const offset of [-11, 11]) {
      c.save();
      c.translate(0, offset);
      c.strokeStyle = '#79818a';
      c.lineWidth = 5;
      c.stroke(guide);
      c.strokeStyle = '#474953';
      c.lineWidth = 1;
      c.stroke(guide);
      c.restore();
    }
    c.fillStyle = '#8a795d';
    for (let x = 430; x < 975; x += 42) {
      const y = x < 552 ? 509 : 516 + (x - 552) * .265;
      c.save();
      c.translate(x, y);
      c.rotate(.25);
      c.fillRect(-6, -17, 3, 34);
      c.restore();
    }
    c.strokeStyle = '#514c54';
    c.lineWidth = 9;
    c.stroke(new Path2D('M 430 502 L 452 513 L 466 511 L 483 517'));
    c.restore();
  }, .0215, c => {
    c.save();
    clipFightingDeck(c, room);
    c.strokeStyle = '#687689';
    c.lineWidth = 4;
    for (const offset of [-11, 11]) {
      c.save();
      c.translate(0, offset);
      c.stroke(new Path2D('M 405 347 L 405 506 L 552 515 L 584 534 L 662 548 L 744 570 L 849 595 L 978 633'));
      c.restore();
    }
    c.restore();
  });
}
