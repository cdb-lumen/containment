import type {Material} from 'three';
import type {RoomTemplate} from '../../game/roguelike/types';
import {ROOM40_IDS} from './Room40Doors';

type Box = (material: Material, x: number, y: number, z: number, width: number, height: number, depth: number) => void;

/** Keep the readable outer face inside the native blocking rectangle. */
export function addRoom40Cover(room: RoomTemplate, box: Box, steel: Material, dark: Material, trim: Material): void {
  if (!ROOM40_IDS.has(room.id)) return;
  for (const [index, rect] of (room.incidentObstacles ?? []).entries()) {
    const x = (rect.x + rect.width / 2) / 32;
    const z = (rect.y + rect.height / 2) / 32;
    const width = rect.width / 32 - .02;
    const depth = rect.height / 32 - .02;
    const height = room.id === 'shielding-gate' ? 1.10 : .91;
    box(dark, x, .10, z, width, .20, depth);
    box(steel, x, height / 2 + .08, z, width - .045, height - .16, depth - .045);
    box(trim, x, height - .045, z, width, .09, depth);
    const long = width > depth;
    const count = Math.max(2, Math.round(Math.max(width, depth) / .62));
    for (let i = 0; i < count; i++) {
      const offset = (i + .5) / count - .5;
      const px = long ? x + width * offset : x;
      const pz = long ? z : z + depth * offset;
      box(dark, px, height + .012, pz, long ? .09 : width * .76, .024, long ? depth * .76 : .09);
    }
    if (room.id === 'coolant-plant' && index === 1) {
      box(dark, x, height + .12, z, .60, .24, depth * .74);
      box(trim, x + .26, height + .12, z, .10, .29, depth * .82);
    }
  }
}
