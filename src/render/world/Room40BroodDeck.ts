import type {Group} from 'three';
import type {RoomTemplate} from '../../game/roguelike/types';
import {clipFightingDeck} from './FightingDeck';
import {paintIncidentDeck} from './Inc13DeckPaint';

export function addRoom40BroodDeck(root: Group, room: RoomTemplate): void {
  if (room.id !== 'swarm-junction') return;
  paintIncidentDeck(root, 'room40-brood-deck', [170, 242, 870, 587], c => {
    c.save();
    clipFightingDeck(c, room);
    c.fillStyle = '#4e4d55';
    c.fillRect(429, 288, 342, 55);
    c.fillStyle = '#37363d';
    c.fillRect(435, 295, 330, 41);
    c.fillStyle = '#7b6d5b';
    for (let x = 445; x < 767; x += 26) c.fillRect(x, 331, 11, 4);
    for (const x of [438, 758]) {
      c.fillStyle = '#6a6765';
      c.fillRect(x, 245, 4, 90);
    }
    for (const trail of [
      'M 281 442 Q 314 442 351 455 L 389 475 L 440 471 L 503 489',
      'M 919 444 Q 878 444 847 466 L 810 483 L 775 479 L 735 498',
      'M 281 777 Q 322 761 359 739 L 390 715 L 408 680 L 459 654',
      'M 919 776 Q 890 771 860 751 L 823 722 L 794 686 L 743 670',
    ]) {
      const path = new Path2D(trail);
      c.lineJoin = 'round';
      c.lineCap = 'round';
      c.strokeStyle = '#493444';
      c.lineWidth = 19;
      c.stroke(path);
      c.strokeStyle = '#725264';
      c.lineWidth = 4;
      c.stroke(path);
    }
    c.restore();
  }, .0215, c => {
    c.save();
    clipFightingDeck(c, room);
    c.fillStyle = '#72675c';
    for (let x = 445; x < 767; x += 26) c.fillRect(x, 331, 11, 4);
    c.strokeStyle = '#725469';
    c.lineWidth = 5;
    for (const trail of [
      'M 281 442 Q 315 442 350 455 L 389 475',
      'M 919 444 Q 878 444 847 466 L 810 483',
      'M 281 777 Q 322 761 359 739 L 390 715',
      'M 919 776 Q 890 771 860 751 L 823 722',
    ]) c.stroke(new Path2D(trail));
    c.restore();
  });
}
