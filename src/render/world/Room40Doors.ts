import type {Material} from 'three';
import type {StoryTemplateId} from '../../game/roguelike/storyRooms';
import {SHIP_ARCHITECTURE_PLANS} from '../../game/roguelike/shipArchitectureLayouts';

export const ROOM40_IDS = new Set<string>([
  'manual-control-chamber', 'coolant-plant', 'swarm-junction', 'shielding-gate',
]);

type Box = (material: Material, x: number, y: number, z: number, width: number, height: number, depth: number) => void;

/** Mount the leaves on the sealed hull, keeping the playable vestibules clear. */
export function addRoom40Doors(id: string, box: Box, steel: Material, dark: Material, arrival: Material): void {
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
    box(steel, x - side * .25, .008, z, .5, .016, width);
    if (index === 0) box(arrival, x - side * .061, 1.95, z, .03, .085, .27);
  }
}
