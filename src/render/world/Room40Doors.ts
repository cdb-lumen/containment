import {room41DoorBaysA} from './Room41DoorsA';
import {BoxGeometry, type Material, type Mesh} from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {shipInteriorFurnishings} from '../../game/roguelike/shipInteriorFurnishings';
import type {RoomTemplate} from '../../game/roguelike/types';
import type {StoryTemplateId} from '../../game/roguelike/storyRooms';
import {SHIP_ARCHITECTURE_PLANS} from '../../game/roguelike/shipArchitectureLayouts';

export const ROOM40_IDS = new Set<string>([
  'manual-control-chamber', 'coolant-plant', 'swarm-junction', 'shielding-gate',
  'awakening-bay', 'passenger-vault', 'residential-gallery', 'communal-atrium',
  'crew-checkpoint', 'armory', 'freight-hold', 'breached-loading-bay',
]);

type Box = (material: Material, x: number, y: number, z: number, width: number, height: number, depth: number, angle?: number) => void;

/** Mount the leaves on the sealed hull, keeping the playable vestibules clear. */
export function addRoom40Doors(room: RoomTemplate, box: Box, frame: Material, dark: Material, warning: Material, arrival: Material, guidance: Mesh | undefined): void {
  const id = room.id;
  if (!ROOM40_IDS.has(id)) return;
  const plan = SHIP_ARCHITECTURE_PLANS[id as StoryTemplateId];
  if (!plan) return;
  for (const [index, {from, to}] of (room41DoorBaysA[id] ?? plan.bays).entries()) {
    const side = index === 0 ? -1 : 1;
    const depth = (from.y + to.y) / 2;
    const collider = shipInteriorFurnishings(room).flatMap(furnishing => furnishing.colliders).find(rect =>
      (side < 0 ? rect.x < 2 : rect.x + rect.width > room.width - 2) &&
      rect.y <= depth && rect.y + rect.height >= depth);
    const inset = collider
      ? (side < 0 ? collider.x + collider.width : room.width - collider.x) / 32
      : .12;
    const x = from.x / 32 - side * (inset - .26);
    const z = depth / 32;
    const width = collider ? Math.min(3.64, (collider.height - 2) / 32) : 3.64;
    // Deep frames sit outboard of the native hull. The sole inboard
    // extension is the flush sill and its painted warning band.
    box(dark, x + side * .38, 1.02, z, .52, 2.04, width + .60);
    box(frame, x + side * .10, 2.08, z, .45, .29, width + .72);
    box(dark, x - side * .14, 1.99, z, .055, .09, width * .72);
    for (const end of [-1, 1]) {
      box(frame, x + side * .20, 1.03, z + end * width / 2, .52, 2.06, .44);
      box(frame, x + side * .17, .95, z + end * width * .36, .34, 1.86, width * .20);
      box(warning, x - side * .02, 1.05, z + end * width / 2, .035, 1.33, .10);
      for (const height of [.38, .88, 1.38]) {
        box(dark, x - side * .01, height, z + end * width * .36, .025, .08, width * .16);
      }
      box(frame, x - side * .19, .024, z + end * (width * .5 + .06), .65, .028, .12);
    }
    box(frame, x - side * 1.12, .012, z, 2.24, .024, width + .28);
    box(dark, x - side * 1.12, .021, z, 2.12, .018, width - .18);
    for (const mark of [-2, -1, 0, 1, 2]) {
      for (const end of [-1, 1]) {
        box(warning, x - side * 1.84, .030, z + mark * .58 + end * .09, .30, .016, .075, side * end * .62);
      }
    }
    const markerX = x + side * .03;
    const markerY = 2.235;
    if (index === 0) {
      box(arrival, markerX, markerY, z, .16, .026, .58);
    } else if (guidance?.parent) {
      const exit = guidance.parent;
      const indicator = new BoxGeometry(.16, .026, .58);
      indicator.translate(markerX - exit.position.x, markerY, z - exit.position.z);
      const combined = mergeGeometries([guidance.geometry, indicator], false);
      indicator.dispose();
      if (combined) {
        guidance.geometry.dispose();
        guidance.geometry = combined;
        exit.userData.room40Door = true;
      }
    }
  }
}
