import {unweldPrimitive, weldPrimitive} from '@gltf-transform/functions';

// IDs are the GeometryBuffer's eight anatomical ink regions. Choose once per
// triangle in bind space. Welding afterwards preserves the split at a boundary.
function region(bone, mesh, u) {
 const marine = mesh.startsWith('k10-');
 const equipment = mesh.startsWith('k10-rig-');
 if (marine) {
  if (/head|neck/.test(bone)) return 2;
  if (/shoulder/.test(bone) || (equipment && /upper_arm/.test(bone))) return 6;
  if (equipment) return 8;
 }
 if (mesh.includes('spitter') && u > 8/9) return 7;
 if (/claw|mandible|antenna|sting/.test(bone)) return 8;
 if (/head|skull|jaw|eye|lip|tooth|neck|mask/.test(bone)) return 2;
 if (/sac|valve|tail|butt|bum|tip/.test(bone)) return 7;
 if (/leg|foot|shin|thigh|ankle|toe|knee|tars|coxa|femur|tibia/.test(bone)) return 5;
 if (/arm|hand|shoulder|finger|palm|wrist|elbow/.test(bone))
  return /\.l|left/i.test(bone) ? 3 : 4;
 if (!marine && u < .24) return 6; // Lacuna's ceramic finish strip
 return 1;
}

export function bakeActorRegions(doc) {
 for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh(), skin = node.getSkin();
  if (!mesh || !skin) continue;
  const bones = skin.listJoints().map(joint => joint.getName().toLowerCase());
  for (const prim of mesh.listPrimitives()) {
   unweldPrimitive(prim);
   const joints = prim.getAttribute('JOINTS_0'), weights = prim.getAttribute('WEIGHTS_0');
   const uv = prim.getAttribute('TEXCOORD_0');
   const values = new Uint8Array(joints.getCount()), scores = new Float32Array(9);
   const ids = [], w = [], tex = [];
   for (let first = 0; first < values.length; first += 3) {
    scores.fill(0);
    for (let i = first; i < first+3; i++) {
     joints.getElement(i, ids); weights.getElement(i, w); uv?.getElement(i, tex);
     for (let c = 0; c < 4; c++)
      scores[region(bones[ids[c]], node.getName(), tex[0])] += w[c];
    }
    const best = scores.indexOf(Math.max(...scores));
    values.fill(best, first, first+3);
   }
   prim.setAttribute('_ACTORREGION', doc.createAccessor().setType('SCALAR').setArray(values).setBuffer(joints.getBuffer()));
   weldPrimitive(prim);
  }
 }
}
