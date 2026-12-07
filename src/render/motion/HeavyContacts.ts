import * as T from 'three';
import {originalPalmSole} from '../OriginalCreatureAnatomy';

/** Keep the loaded pad in world space as the actor moves over it. */
export function heavyContacts(root: T.Object3D) {
  let mesh: T.SkinnedMesh | undefined;
  root.traverse(node => {
    if (!mesh && node instanceof T.SkinnedMesh && node.name.includes('base')) mesh = node;
  });
  if (!mesh) return;
  const skin = mesh;
  const point = new T.Vector3(), target = new T.Vector3(), hinge = new T.Vector3();
  const direction = new T.Vector3(), rotation = new T.Quaternion(), identity = new T.Quaternion();
  const pads = [-1, 1].flatMap(side => [true, false].flatMap(hand => {
    const suffix = side < 0 ? 'r' : 'l';
    const name = (hand ? 'shoulder' : 'footback') + suffix;
    const index = skin.skeleton.bones.findIndex(bone => bone.name.replace(/[._]/g, '') === name);
    if (index < 0) return [];
    const pivot = new T.Vector3(0, 0, 0);
    return [{bone: skin.skeleton.bones[index], index, side, hand, pivot, active: false, held: false,
      anchor: new T.Vector3(), offset: new T.Vector3(), original: new T.Quaternion()}];
  }));
  const palms = pads.filter(p => p.hand);
  root.userData.heavyPalmContacts = palms;
  // The Warden's front feet now follow their own baked chains. Keep the
  // surface input neutral rather than adding the old chest-space pad slide.
  const bossOffsets = [new T.Vector3(), new T.Vector3()];
  const correction = new T.Vector3();
  const maxOffset = .10, maxAngle = .18, stance = .61;
  let lastYaw: number | undefined, turnPhase = 0;
  return {
    turn(yaw: number) {
      const delta = yaw - (lastYaw ?? yaw);
      lastYaw = yaw;
      const angle = Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta)));
      if (angle < .001) return -1;
      turnPhase = (turnPhase + angle / 1.8) % 1;
      return turnPhase;
    },
    release() {
      // Restore the clip transform before the mixer evaluates the next pose.
      for (const p of pads) {
        if (!p.active) continue;
        p.bone.position.sub(p.offset);
        p.bone.quaternion.copy(p.original);
        p.bone.updateMatrix();
        p.active = false;
      }
    },
    reset() {
      lastYaw = undefined;
      turnPhase = 0;
      for (const p of pads) p.held = false;
    },
    bossOffsets,
    apply(phase: number, warden: boolean) {
      if (warden) {
        for (const p of pads) p.held = false;
        return;
      }
      for (const p of pads) {
        const pad = originalPalmSole(root,p.index)?.[0];
        if (!pad) { p.held = false; continue; }
        const u = (phase + (p.side > 0 ? .5 : 0) + (p.hand ? 0 : .32)) % 1;
        if (phase < 0 || (u >= stance && u < .87)) { p.held = false; continue; }
        const parent = p.bone.parent!;
        p.bone.updateWorldMatrix(true, false);
        point.copy(pad).applyMatrix4(p.bone.matrixWorld);
        if (u >= .87) {
          // Lower the incoming pad toward the deck before its anchor is taken.
          p.held = false;
          target.copy(point);
          target.y = T.MathUtils.lerp(point.y, root.position.y + .06, T.MathUtils.smoothstep(u, .87, 1));
        } else {
          if (!p.held) {
            if (u >= .47) continue;
            p.anchor.copy(point);
            p.anchor.y = root.position.y + .06;
            p.held = true;
          }
          if (Math.hypot(point.x - p.anchor.x, point.z - p.anchor.z) > 1.45) {
            p.anchor.x = point.x;
            p.anchor.z = point.z;
          }
          // Roll off the same planted point before returning to the swing arc.
          target.copy(p.anchor).lerp(point, T.MathUtils.smoothstep(u, .47, stance));
        }
        parent.worldToLocal(target);
        parent.worldToLocal(point);
        hinge.copy(p.pivot).applyMatrix4(p.bone.matrix);
        direction.subVectors(target, hinge).normalize();
        rotation.setFromUnitVectors(point.sub(hinge).normalize(), direction);
        const angle = rotation.angleTo(identity);
        if (angle > maxAngle) rotation.slerp(identity,1-maxAngle/angle);
        p.original.copy(p.bone.quaternion);
        p.bone.quaternion.premultiply(rotation);
        p.bone.updateMatrix();
        point.copy(pad).applyMatrix4(p.bone.matrix);
        p.offset.subVectors(target, point).clampLength(0,maxOffset);
        p.bone.position.add(p.offset);
        p.bone.updateMatrix();
        p.active = true;
      }
      if (phase < 0) return;
      // During swing the M10 shoulder can carry a long remodelled knuckle
      // through the floor even while the other pads support the chest.
      for (const p of palms) {
        const sole = originalPalmSole(root,p.index);
        if (!sole) continue;
        p.bone.updateWorldMatrix(true,false);
        let lowest = Infinity;
        for (const vertex of sole) lowest = Math.min(lowest,point.copy(vertex).applyMatrix4(p.bone.matrixWorld).y);
        const lift = root.position.y - lowest;
        if (lift <= 0) continue;
        const parent = p.bone.parent!;
        point.setFromMatrixPosition(parent.matrixWorld);
        target.copy(point); target.y += lift;
        parent.worldToLocal(target);
        if (!p.active) { p.offset.set(0,0,0); p.original.copy(p.bone.quaternion); }
        correction.copy(p.offset).add(target).clampLength(0,maxOffset);
        p.bone.position.sub(p.offset).add(correction);
        p.offset.copy(correction);
        p.bone.updateMatrix(); p.active = true;
      }
    }
  };
}
