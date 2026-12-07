import * as T from 'three';

/** Trim the sampled recoil without moving either anatomical joint out of its socket. */
export function wardenRecoil(root: T.Object3D) {
  let skin: T.SkinnedMesh | undefined;
  root.traverse(node => { if (!skin && node instanceof T.SkinnedMesh) skin = node; });
  if (!skin) return;
  const {skeleton, bindMatrix} = skin;
  const head = skeleton.bones.find(b => b.name === 'head');
  const jaw = skeleton.bones.find(b => b.name === 'jaw');
  if (!head?.parent || !jaw?.parent) return;
  const toJoint = (b: T.Bone) => skeleton.boneInverses[skeleton.bones.indexOf(b)].clone().multiply(bindMatrix);
  const headBind = toJoint(head);
  const jawInHead = headBind.clone().multiply(toJoint(jaw).invert());
  // The inverse binds are relative to the V5 mesh, which is X-forward and Z-up.
  const modelUp = new T.Vector3(0,0,1);
  const upInHead = modelUp.clone().transformDirection(headBind);
  const forwardInHead = new T.Vector3(1,0,0).transformDirection(headBind);
  const openInHead = new T.Vector3(0,1,0).transformDirection(headBind);
  const collar = new T.Vector3(0,0,0), hinge = new T.Vector3(0,0,0);
  const forward = new T.Vector3();
  const savedHead = new T.Matrix4(), savedJaw = new T.Matrix4();
  const oldHead = new T.Matrix4(), oldJaw = new T.Matrix4(), target = new T.Matrix4();
  const pivot = new T.Vector3(), position = new T.Vector3(), scale = new T.Vector3();
  const rotation = new T.Quaternion(), open = new T.Quaternion();
  let active = false;
  return {
    release() {
      if (!active) return;
      savedHead.decompose(head.position,head.quaternion,head.scale); head.updateMatrix();
      savedJaw.decompose(jaw.position,jaw.quaternion,jaw.scale); jaw.updateMatrix();
      active = false;
    },
    apply(amount: number, marineBearing: number) {
      const weight = T.MathUtils.clamp(amount,0,1);
      if (weight === 0) return;
      head.updateWorldMatrix(true,false); jaw.updateWorldMatrix(true,false);
      savedHead.copy(head.matrix); savedJaw.copy(jaw.matrix);
      oldHead.copy(head.matrixWorld); oldJaw.copy(jaw.matrixWorld);
      active = true;

      // Steer only the end of the neck. The baked slump carries the weight.
      forward.copy(forwardInHead).transformDirection(oldHead);
      const delta = Math.atan2(forward.z,forward.x)-marineBearing;
      const yaw = T.MathUtils.clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-.12,.12)*weight;
      head.quaternion.multiply(rotation.setFromAxisAngle(upInHead,yaw));
      head.position.copy(collar).applyMatrix4(savedHead);
      head.updateMatrix();
      head.updateWorldMatrix(false,false);

      // Jaw and head are siblings on the V5 clip. Follow the skull around its
      // own joint, then open around the jaw origin, with no hinge translation.
      pivot.copy(hinge).applyMatrix4(oldJaw).applyMatrix4(oldHead.invert()).applyMatrix4(head.matrixWorld);
      open.setFromAxisAngle(openInHead,T.MathUtils.degToRad(6+32*weight));
      target.makeRotationFromQuaternion(open).multiply(jawInHead).premultiply(head.matrixWorld);
      target.setPosition(pivot).premultiply(oldJaw.copy(jaw.parent!.matrixWorld).invert());
      target.decompose(position,rotation,scale);
      jaw.position.copy(position);
      // Fade back to the sampled jaw pose with the rest of the recoil overlay.
      jaw.quaternion.slerp(rotation,weight);
      jaw.updateMatrix();
      jaw.updateWorldMatrix(false,true);
    }
  };
}
