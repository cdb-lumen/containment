import {BoxGeometry, type Material, type Mesh} from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import type {StoryTemplateId} from '../../game/roguelike/storyRooms';
import {SHIP_ARCHITECTURE_PLANS} from '../../game/roguelike/shipArchitectureLayouts';

export const ROOM40_IDS = new Set<string>([
  'manual-control-chamber', 'coolant-plant', 'swarm-junction', 'shielding-gate',
]);

type Box = (material: Material, x: number, y: number, z: number, width: number, height: number, depth: number) => void;

/** Mount the leaves on the sealed hull, keeping the playable vestibules clear. */
export function addRoom40Doors(id: string, box: Box, steel: Material, dark: Material, arrival: Material, guidance: Mesh | undefined): void {
  if (!ROOM40_IDS.has(id)) return;
  const plan = SHIP_ARCHITECTURE_PLANS[id as StoryTemplateId];
  if (!plan) return;
  for (const [index, {from, to}] of plan.bays.entries()) {
    const side = index === 0 ? -1 : 1;
    const x = from.x / 32;
    const z = (from.y + to.y) / 64;
    const width = Math.min(3.5, Math.abs(to.y - from.y) / 32 - 1);
    box(dark, x + side * .25, 1.12, z, .28, 2.24, width);
    box(steel, x + side * .08, 2.19, z, .24, .18, width + .34);
    for (const end of [-1, 1]) {
      box(steel, x + side * .08, 1.1, z + end * width / 2, .28, 2.2, .24);
      box(steel, x + side * .08, 1.06, z + end * width * .32, .17, 1.92, width * .27);
      box(dark, x - side * .23, .010, z + end * width * .47, .46, .014, .07);
    }
    box(steel, x - side * .40, .008, z, .80, .016, width);
    for (const mark of [-2, -1, 0, 1, 2]) {
      box(dark, x - side * .61, .012, z + mark * width * .14, .23, .008, .084);
    }
    if (index === 0) {
      box(arrival, x + side * .08, 2.285, z, .075, .025, .30);
    } else if (guidance?.parent) {
      const exit = guidance.parent;
      const indicator = new BoxGeometry(.075, .025, .30);
      indicator.translate(x + side * .08 - exit.position.x, 2.285, z - exit.position.z);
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
