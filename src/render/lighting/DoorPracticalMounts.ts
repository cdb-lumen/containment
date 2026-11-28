import type {Group, Material} from 'three';

export type DoorPracticalMount = Readonly<{
  x: number;
  y: number;
  z: number;
  width: number;
  inward: number;
}>;

type DoorBox = (material: Material, x: number, y: number, z: number,
  width: number, height: number, depth: number, angle?: number) => void;

const roomMounts = new WeakMap<Group, DoorPracticalMount[]>();

/** Both hull door kits build a shallow cap over each lintel. Capture its
 * dimensions at emission, before the frame meshes merge by material. */
export function captureDoorPracticalMounts(world: Group, centreX: number, box: DoorBox, frame: Material): DoorBox {
  const mounts: DoorPracticalMount[] = [];
  roomMounts.set(world, mounts);
  return (material, x, y, z, width, height, depth, angle) => {
    box(material, x, y, z, width, height, depth, angle);
    if (material === frame && height === .29 && depth > 1) {
      const inward = x < centreX ? 1 : -1;
      mounts.push({x: x + inward * width * .25, y: y + height / 2, z, width: depth, inward});
    }
  };
}

export function doorPracticalMounts(world: Group): readonly DoorPracticalMount[] {
  return roomMounts.get(world) ?? [];
}
