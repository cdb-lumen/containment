import {unweldPrimitive, weldPrimitive} from '@gltf-transform/functions';

// IDs are the GeometryBuffer's eight anatomical ink regions. Choose once per
// triangle in bind space. Welding afterwards preserves the split at a boundary.
//
// Legacy actors are painted from a tiny 1D colour strip, so a UV band is a
// paint channel (the spitter's sac band at u > 8/9, Lacuna's ceramic finish at
// u < .24). A real 2D atlas (V5 PBR bakes) packs islands anywhere, so a UV
// band there would cut vertical ink seams through the mesh: atlas primitives
// take their region strictly from bone names.
function region(bone, mesh, u, atlas) {
 const marine = mesh.startsWith('k10-');
 const equipment = mesh.startsWith('k10-rig-');
 if (marine) {
  if (/head|neck/.test(bone)) return 2;
  if (/shoulder/.test(bone) || (equipment && /upper_arm/.test(bone))) return 6;
  if (equipment) return 8;
 }
 if (!atlas && mesh.includes('spitter') && u > 8/9) return 7;
 if (/claw|mandible|antenna|sting/.test(bone)) return 8;
 if (/head|skull|jaw|eye|lip|tooth|neck|mask/.test(bone)) return 2;
 if (/sac|valve|tail|butt|bum|tip/.test(bone)) return 7;
 if (/leg|foot|shin|thigh|ankle|toe|knee|tars|coxa|femur|tibia/.test(bone)) return 5;
 if (/arm|hand|shoulder|finger|palm|wrist|elbow/.test(bone))
  return /\.l|left/i.test(bone) ? 3 : 4;
 if (!atlas && !marine && u < .24) return 6; // Lacuna's ceramic finish strip
 return 1;
}

// Image dimensions from PNG/JPEG headers; KTX2/WebP and unknown formats return
// null (treated as an atlas only via the normal-map test below).
function imageSize(texture) {
 const data = texture?.getImage();
 if (!data || data.length < 24) return null;
 if (data[0] === 0x89 && data[1] === 0x50) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return [view.getUint32(16), view.getUint32(20)];
 }
 if (data[0] === 0xff && data[1] === 0xd8) {
  for (let i = 2; i + 9 < data.length;) {
   if (data[i] !== 0xff) { i++; continue; }
   const marker = data[i+1], length = (data[i+2] << 8) | data[i+3];
   if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
    return [(data[i+7] << 8) | data[i+8], (data[i+5] << 8) | data[i+6]];
   i += 2 + length;
  }
 }
 const size = texture.getSize?.();
 return size ?? null;
}

// A primitive is on a 2D atlas when its material carries a normal map, or its
// colour / metallic-roughness image is square or taller than a 64px strip.
export function usesAtlas(material) {
 if (!material) return false;
 if (material.getNormalTexture()) return true;
 for (const texture of [material.getBaseColorTexture(), material.getMetallicRoughnessTexture()]) {
  const size = imageSize(texture);
  if (size && (size[1] > 64 || size[0] === size[1])) return true;
 }
 return false;
}

export function bakeActorRegions(doc) {
 for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh(), skin = node.getSkin();
  if (!mesh || !skin) continue;
  const bones = skin.listJoints().map(joint => joint.getName().toLowerCase());
  for (const prim of mesh.listPrimitives()) {
   unweldPrimitive(prim);
   const joints = prim.getAttribute('JOINTS_0'), weights = prim.getAttribute('WEIGHTS_0');
   const atlas = usesAtlas(prim.getMaterial());
   const uv = atlas ? null : prim.getAttribute('TEXCOORD_0');
   const values = new Uint8Array(joints.getCount()), scores = new Float32Array(9);
   const ids = [], w = [], tex = [0, 0];
   for (let first = 0; first < values.length; first += 3) {
    scores.fill(0);
    for (let i = first; i < first+3; i++) {
     joints.getElement(i, ids); weights.getElement(i, w); uv?.getElement(i, tex);
     for (let c = 0; c < 4; c++)
      scores[region(bones[ids[c]], node.getName(), tex[0], atlas)] += w[c];
    }
    const best = scores.indexOf(Math.max(...scores));
    values.fill(best, first, first+3);
   }
   prim.setAttribute('_ACTORREGION', doc.createAccessor().setType('SCALAR').setArray(values).setBuffer(joints.getBuffer()));
   weldPrimitive(prim);
  }
 }
}
