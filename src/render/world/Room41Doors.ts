import {BoxGeometry, Mesh, type Material, type Object3D} from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {shipInteriorFurnishings} from '../../game/roguelike/shipInteriorFurnishings';
import type {RoomTemplate} from '../../game/roguelike/types';

type Box = (material: Material, x: number, y: number, z: number, width: number, height: number, depth: number, angle?: number) => void;

// Use the active hull stations. Some architectural bays are service frontage
// rather than the endpoints of the live route.
export const room41DoorStations: Readonly<Record<string, readonly [number, number, number, number]>> = {
  'relay-racks': [0, 500, 1280, 500],
  'transmission-chamber': [0, 440, 1200, 440],
  'diagnostic-gallery': [0, 480, 1280, 480],
  'safety-interlock-station': [0, 480, 1280, 480],
  'service-shaft-landing': [0, 440, 1200, 120],
  'infested-workshop': [0, 500, 1280, 640],
  'containment-annulus': [0, 520, 1440, 520],
  'overload-floor': [40, 520, 1240, 520],
};

export function addRoom41Doors(room: RoomTemplate, box: Box, frame: Material, dark: Material, warning: Material, status: Material, guidance?: Object3D): void {
  const pair = room41DoorStations[room.id];
  if (!pair) return;
  for (const side of [-1, 1]) {
    const offset = side === -1 ? 0 : 2;
    const hull = pair[offset];
    const depth = pair[offset + 1];
    const blocker = shipInteriorFurnishings(room).flatMap(furnishing => furnishing.colliders).find(rectangle =>
      depth >= rectangle.y && depth < rectangle.y + rectangle.height &&
      (side === -1 ? Math.abs(rectangle.x - hull) < 2 : Math.abs(rectangle.x + rectangle.width - hull) < 2));
    const inset = blocker ? blocker.width / 32 - .08 : 0;
    const x = hull / 32 - side * inset;
    const z = depth / 32;
    const width = blocker ? Math.min(3.64, (blocker.height - 16) / 32) : 3.64;
    box(dark, x + side * .42, 1.02, z, .48, 2.04, width + .60);
    box(frame, x + side * .12, 2.08, z, .32, .29, width + .72);
    box(dark, x - side * .04, 1.99, z, .055, .09, width * .72);
    for (const end of [-1, 1]) {
      box(frame, x + side * .16, 1.03, z + end * width / 2, .32, 2.06, .44);
      box(frame, x + side * .17, .95, z + end * width * .35, .26, 1.86, Math.max(.08, width * .20 - .04));
      box(warning, x - side * .012, 1.05, z + end * width / 2, .035, 1.33, .10);
      for (const height of [.38, .88, 1.38]) {
        box(dark, x - side * .01, height, z + end * width * .36, .025, .08, width * .16);
      }
    }
    box(frame, x - side * 1.12, .012, z, 2.24, .024, width + .28);
    box(dark, x - side * 1.12, .021, z, 2.12, .018, width - .18);
    for (const mark of [-2, -1, 0, 1, 2]) {
      for (const end of [-1, 1]) {
        box(warning, x - side * 1.84, .030, z + mark * .58 + end * .09, .30, .016, .075, side * end * .62);
      }
    }
    const indicatorY = 2.235;
    if (side === -1 || room.id === 'overload-floor') {
      box(side === -1 ? status : warning, x, indicatorY, z, .16, .026, .58);
    } else if (guidance instanceof Mesh && guidance.parent) {
      const exit = guidance.parent;
      const indicator = new BoxGeometry(.16, .026, .58);
      indicator.translate(x - exit.position.x, indicatorY, z - exit.position.z);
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
