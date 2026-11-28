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

/** Both hull door kits build the same narrow dark lintel recess. Capture its
 * dimensions at emission, before the frame meshes merge by material. */
export function captureDoorPracticalMounts(world: Group, centreX: number, box: DoorBox, recess: Material): DoorBox {
  const mounts: DoorPracticalMount[] = [];
  roomMounts.set(world, mounts);
  return (material, x, y, z, width, height, depth, angle) => {
    box(material, x, y, z, width, height, depth, angle);
    if (material === recess && width === .055 && height === .09 && depth > 1) {
      const inward = x < centreX ? 1 : -1;
      mounts.push({x: x + inward * width / 2, y, z, width: depth, inward});
    }
  };
}

export function doorPracticalMounts(world: Group): readonly DoorPracticalMount[] {
  return roomMounts.get(world) ?? [];
}
