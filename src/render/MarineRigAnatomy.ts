import * as T from 'three';
import type {ActorPart} from './ActorIdentity';

const ORIGINAL_RIGS = ['breacher', 'cryo', 'pyro', 'arc'] as const;

/** Select the authored, skinned rig meshes without constructing presentation geometry. */
export function originalMarineRig(root: T.Object3D): {setRig(rig: string | null): void; prepareRigVariants(): () => void} | undefined {
  let original = false;
  const variants = new Map<string, T.Object3D[]>();
  root.traverse(object => {
    const name = String(object.userData.name ?? object.name);
    if (name === 'k10-body' || name.startsWith('k10-body_')) original = true;
    const match = /^k10-rig-(breacher|cryo|pyro|arc)(?:_|$)/.exec(name);
    if (!match) return;
    const nodes = variants.get(match[1]) ?? [];
    nodes.push(object);
    variants.set(match[1], nodes);
  });
  if (!original) return;
  let selected: string | null | undefined;
  const setRig = (rig: string | null) => {
    const next = ORIGINAL_RIGS.includes(rig as typeof ORIGINAL_RIGS[number]) ? rig : null;
    if (selected === next) return;
    selected = next;
    for (const [name, nodes] of variants) for (const node of nodes) node.visible = name === next;
  };
  setRig(null);
  return {setRig, prepareRigVariants() {
    const saved: { node: T.Object3D; visible: boolean; frustumCulled: boolean }[] = [];
    for (const nodes of variants.values()) for (const node of nodes) {
      saved.push({node, visible: node.visible, frustumCulled: node.frustumCulled});
      node.visible = true; node.frustumCulled = false;
    }
    return () => { for (const {node, visible, frustumCulled} of saved) { node.visible = visible; node.frustumCulled = frustumCulled; } };
  }};
}

/** Four restrained silhouettes fit below the existing helmet and inside the suit span. */
export function marineRigAnatomy(): ActorPart[] {
  const parts: ActorPart[] = [];
  const add=(shape:ActorPart['shape'],role:number,position:ActorPart['position'],scale:ActorPart['scale'],rotation?:ActorPart['rotation'])=>parts.push({shape,role,position,scale,rotation,fitted:false});
  // Breacher: heavy asymmetric ram shoulder and a short forward cheek plate.
  add('shield',13,[-.30,1.49,.015],[.16,.20,.19]);
  add('shield',13,[.30,1.47,.015],[.115,.14,.16]);
  add('plate',13,[-.22,1.34,.19],[.14,.12,.065]);
  // Cryo: two tall cylindrical vessels, bridged by one graphite collar.
  for(const side of [-1,1]) {
    add('segment',14,[side*.32,1.13,-.16],[.11,1,.10]);
    parts[parts.length-1].end=[side*.32,1.88,-.16];
    add('plate',14,[side*.32,1.90,-.16],[.11,.055,.11]);
  }
  add('seam',14,[0,1.34,-.23],[.20,.045,.07]);
  // Pyro: squat fuel tanks and two flat, outward-facing exhaust fins.
  for(const side of [-1,1]) {
    add('plate',15,[side*.26,1.45,-.16],[.145,.25,.125]);
    add('shield',15,[side*.34,1.53,-.11],[.105,.08,.19]);
    add('seam',15,[side*.34,1.57,-.11],[.09,.025,.15]);
  }
  // Arc: open induction hoops, with a visible gap and a solid terminal block.
  for(const side of [-1,1]) {
    add('coil',16,[side*.32,1.64,-.14],[.145,.25,.10],[0,side*.25,side*.10]);
    add('seam',16,[side*.29,1.23,-.14],[.09,.055,.09]);
  }
  return parts;
}
