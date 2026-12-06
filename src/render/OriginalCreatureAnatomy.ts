import * as T from 'three';
import {wardenMawSpill} from './WardenMawSpill';
import {AnatomicalFrost} from './motion/AnatomicalFrost';

export type Rank = 'base' | 'elite' | 'boss';
type CreatureSkin = {
  mesh: T.SkinnedMesh;
  variants: Partial<Record<Rank, T.BufferGeometry>>;
  rank: Rank;
  height: number;
  root: T.Object3D;
};
const skins = new WeakMap<T.Object3D, CreatureSkin>();
const frostGeometry = new WeakMap<T.BufferGeometry, T.BufferGeometry>();

function rankOf(name: string): Rank | undefined {
  return name.match(/^k11-[a-z]+-(base|elite|boss)(?:_\d+)?$/)?.[1] as Rank | undefined;
}

export type CreatureEmissionRegion = 'warden-ram' | 'matron-vents';

/** Source-space masks follow the skin. No atlas copies, extra draws or pose queries. */
function prepareEmissionRegions(mesh: T.SkinnedMesh, rank: Rank, authoredShape: boolean): void {
  const geometry = mesh.geometry;
  if (geometry.hasAttribute('k11EmissionRegion')) return;
  // Third pass: masks are authored in the sculpture and exported as _K11REGION (x warden-ram, y matron-vents).
  const authored = geometry.getAttribute('_k11region');
  if (authored) {
    const values = new Uint8Array(authored.count * 2);
    for (let i = 0; i < authored.count; i++) {
      values[i * 2] = Math.round(255 * T.MathUtils.clamp(authored.getX(i), 0, 1));
      values[i * 2 + 1] = Math.round(255 * T.MathUtils.clamp(authored.getY(i), 0, 1));
    }
    geometry.setAttribute('k11EmissionRegion', new T.Uint8BufferAttribute(values, 2, true));
    return;
  }
  const positions = geometry.getAttribute('position');
  const values = new Uint8Array(positions.count * 2);
  if (authoredShape) {
    geometry.setAttribute('k11EmissionRegion', new T.Uint8BufferAttribute(values, 2, true));
    return;
  }
  const family = mesh.userData.k11Family;
  const aspect = Number(mesh.userData.k11Aspect) || 1;
  const point = new T.Vector3();
  // These are the second-pass carrier.py ellipsoid_surface vent centres,
  // evaluated in design space; the exporter removes aspect from source Z.
  const vents: T.Vector3[] = [];
  if (family === 'carrier' && rank === 'boss') {
    const forward = new T.Vector3(1, 0, .3).normalize();
    const side = new T.Vector3(0, 1, 0), up = new T.Vector3().crossVectors(forward, side);
    for (const phi of [-1.2, .4, 1.2]) {
      const u = -.55, radius = Math.sqrt(1 - u * u);
      const q = new T.Vector3(u * 4.6, -Math.sin(phi) * radius * 4.2, Math.cos(phi) * radius * 2.9 * aspect);
      const normal = new T.Vector3(q.x / (4.6 ** 2), q.y / (4.2 ** 2), q.z / ((2.9 * aspect) ** 2)).normalize();
      const worldNormal = forward.clone().multiplyScalar(normal.x).addScaledVector(side, normal.y).addScaledVector(up, normal.z);
      vents.push(new T.Vector3(-5.4, 0, 8.2 * aspect).addScaledVector(forward, q.x).addScaledVector(side, q.y).addScaledVector(up, q.z).addScaledVector(worldNormal, -.35));
    }
  }
  for (let i = 0; i < positions.count; i++) {
    point.fromBufferAttribute(positions, i);point.z *= aspect;
    if (rank === 'boss' && family === 'brute') {
      // Brow ram is forward of the ordinary prow; retain its pale bone finish.
      const forward = T.MathUtils.smoothstep(point.x, 1.8, 2.35);
      const width = 1 - T.MathUtils.smoothstep(Math.abs(point.y), .6, 1.0);
      const height = 1 - T.MathUtils.smoothstep(Math.abs(point.z / aspect - 4.12), .45, .8);
      values[i * 2] = Math.round(255 * forward * width * height);
    }
    if (vents.length) {
      const distance = Math.min(...vents.map(centre => point.distanceTo(centre)));
      values[i * 2 + 1] = Math.round(255 * (1 - T.MathUtils.smoothstep(distance, .7, 1.3)));
    }
  }
  geometry.setAttribute('k11EmissionRegion', new T.Uint8BufferAttribute(values, 2, true));
}

/** Named presentation controls; encounter code can drive these without changing the atlas. */
export function originalCreatureEmission(materials: readonly T.MeshStandardMaterial[]) {
  const strength = {value: new T.Vector2()};
  for (const material of materials) {
    if (!material.userData.k11Original) continue;
    const previous = material.onBeforeCompile, key = material.customProgramCacheKey();
    material.onBeforeCompile = (shader, renderer) => {
      previous.call(material, shader, renderer);
      shader.uniforms.k11EmissionStrength = strength;
      shader.vertexShader = 'attribute vec2 k11EmissionRegion; varying vec2 vK11EmissionRegion;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvK11EmissionRegion=k11EmissionRegion;');
      shader.fragmentShader = 'uniform vec2 k11EmissionStrength; varying vec2 vK11EmissionRegion;\n' +
        shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance *= 1.0 + vK11EmissionRegion.y * k11EmissionStrength.y;
          totalEmissiveRadiance += vec3(1.0,.36,.0) * vK11EmissionRegion.x * k11EmissionStrength.x;
          #ifdef AUTHORED_ACTOR_REGIONS
            #define HAS_CREATURE_LANTERN
            vec3 lanternEmission = totalEmissiveRadiance;
            float lanternPeak = max(lanternEmission.r, max(lanternEmission.g, lanternEmission.b));
          #endif`);
    };
    material.customProgramCacheKey = () => key + ':k11-named-emission-v1';
    // Installed on fresh instance materials before their first warmup draw.
  }
  return {
    set(region: CreatureEmissionRegion, value: number) {
      const channel = region === 'warden-ram' ? 'x' : 'y';
      strength.value[channel] = Number.isFinite(value) ? T.MathUtils.clamp(value, 0, 4) : 0;
    },
    reset() {strength.value.set(0, 0);},
  };
}

/** UV-island vertices coincide at the modelled boundary between two K11 atlas cells. */
function prepareBroodInk(geometry:T.BufferGeometry){
  if(geometry.hasAttribute('broodInterior'))return;
  const position=geometry.getAttribute('position'),uv=geometry.getAttribute('uv');
  if(!uv)return;
  const firstCell=new Map<string,number>(),keys:string[]=[];
  for(let i=0;i<position.count;i++){
    const key=position.getX(i)+','+position.getY(i)+','+position.getZ(i);
    keys.push(key);
    const cell=Math.floor(uv.getX(i)*4)+4*Math.floor(uv.getY(i)*4);
    const previous=firstCell.get(key);
    firstCell.set(key,previous===undefined||previous===cell?cell:-1);
  }
  geometry.setAttribute('broodInterior',new T.Uint8BufferAttribute(keys.map(key=>firstCell.get(key)===-1?0:1),1));
}

/** Keep alternate ranks resident but out of template metrics and skin batching. */
export function prepareOriginalCreature(root: T.Object3D): boolean {
  let found = false;
  root.traverse(object => {
    if (!(object instanceof T.SkinnedMesh)) return;
    const rank = rankOf(object.name);
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    const authoredShape = materials.some(material => material.userData.authoredActorFinish);
    if (!rank || (!authoredShape && !materials.some(material => material.userData.k11Original))) return;
    found = true;
    prepareEmissionRegions(object, rank, authoredShape);
    if(!authoredShape && object.userData.k11Family!=='brute')prepareBroodInk(object.geometry);
    object.visible = rank === 'base';
    for (const material of materials) {
      material.userData.k11Original = true;
      // Existing authored-atlas capability also keeps GraphicSurface's family
      // remap off. Reuse that capability without changing E10 lighting code.
      material.userData.k10Original = true;
    }
  });
  if (found) root.userData.k11Original = true;
  return found;
}

const rankBoneMatrices: T.Matrix4[] = [];
const rankBindVertex = new T.Vector4();
const rankPoint = new T.Vector3();

function fitRankBounds(mesh: T.SkinnedMesh, bounds: T.Box3, sphere: T.Sphere): void {
  const point = rankPoint;
  const positions = mesh.geometry.getAttribute('position');
  const joints = mesh.geometry.getAttribute('skinIndex');
  const weights = mesh.geometry.getAttribute('skinWeight');
  const standardSkin = mesh.getVertexPosition === T.SkinnedMesh.prototype.getVertexPosition
    && mesh.applyBoneTransform === T.SkinnedMesh.prototype.applyBoneTransform
    && !mesh.morphTargetInfluences?.length && joints?.itemSize === 4 && weights?.itemSize === 4;
  if (standardSkin) {
    const {bones, boneInverses} = mesh.skeleton;
    for (let i = 0; i < bones.length; i++) {
      (rankBoneMatrices[i] ??= new T.Matrix4()).multiplyMatrices(bones[i].matrixWorld, boneInverses[i]);
    }
  }
  for (let index = 0; index < positions.count; index++) {
    if (standardSkin) {
      rankBindVertex.set(positions.getX(index), positions.getY(index), positions.getZ(index), 1).applyMatrix4(mesh.bindMatrix);
      point.set(0, 0, 0);
      for (let i = 0; i < 4; i++) {
        const weight = weights.getComponent(index, i);
        if (weight === 0) continue;
        const e = rankBoneMatrices[joints.getComponent(index, i)].elements;
        const {x, y, z, w} = rankBindVertex;
        point.x += (e[0]*x + e[4]*y + e[8]*z + e[12]*w) * weight;
        point.y += (e[1]*x + e[5]*y + e[9]*z + e[13]*w) * weight;
        point.z += (e[2]*x + e[6]*y + e[10]*z + e[14]*w) * weight;
      }
      point.applyMatrix4(mesh.bindMatrixInverse);
    } else {
      mesh.getVertexPosition(index, point);
    }
    bounds.expandByPoint(point);
    sphere.expandByPoint(point);
  }
}

function select(skin: CreatureSkin, rank: Rank, force = false): void {
  const resolved = skin.variants[rank] ? rank : rank === 'boss' && skin.variants.elite ? 'elite' : 'base';
  if (!force && resolved === skin.rank) return;
  skin.rank = resolved;
  skin.mesh.geometry = skin.variants[resolved]!;
  skin.root.updateMatrixWorld(true);
  // Use the same deformed vertices and accumulation as Three. Rank changes
  // and pool resets reuse each bone transform across the full skin.
  const mesh = skin.mesh;
  const bounds = (mesh.boundingBox ??= new T.Box3()).makeEmpty();
  const sphere = (mesh.boundingSphere ??= new T.Sphere()).makeEmpty();
  fitRankBounds(mesh, bounds, sphere);
  skin.mesh.updateWorldMatrix(true, false);
  const root = skin.root;
  const toRoot = root.matrixWorld.clone().invert().multiply(skin.mesh.matrixWorld);
  // The first rank sample may be a compressed spawn/wind-up pose. Keep the
  // fixed-idle reference, including authored uniform boss scale, as a floor.
  const reference = rankHeights.get(String(skin.mesh.userData.k11Family))?.[resolved] ?? 0;
  skin.height = Math.max(reference, skin.mesh.boundingBox!.clone().applyMatrix4(toRoot).max.y);

}

/**
 * Consolidate only after SkeletonUtils has cloned the template. Every rank is a
 * complete surface using the same bones, bind transforms, material and atlas.
 * A rank change swaps one shared buffer; spare skins never enter corpse fitting.
 */
function consolidate(root: T.Object3D, elite: boolean): CreatureSkin | undefined {
  const meshes: T.SkinnedMesh[] = [];
  root.traverse(object => {
    if (object instanceof T.SkinnedMesh && rankOf(object.name)) meshes.push(object);
  });
  const mesh = meshes.find(object => rankOf(object.name) === 'base');
  if (!mesh) return;
  const variants: Partial<Record<Rank, T.BufferGeometry>> = {};
  for (const candidate of meshes) {
    variants[rankOf(candidate.name)!] = candidate.geometry;
    if (candidate !== mesh) candidate.removeFromParent();
  }
  mesh.visible = true;
  mesh.userData.geometryVariants = Object.values(variants);
  const skin: CreatureSkin = {mesh, variants, rank: 'base', height: 0, root};
  skins.set(root, skin);
  select(skin, elite ? 'elite' : 'base', true);
  return skin;
}

/** Original meshes replace K7's extra anatomy draw while preserving its API. */
export function originalCreatureIdentity(root: T.Group, kind: string, elite: boolean, span: number, height: number) {
  if (!root.getObjectByProperty('type', 'SkinnedMesh')) return;
  let original = false;
  root.traverse(object => { if (object.userData.k11Original) original = true; });
  if (!original) return;
  const skin = consolidate(root, elite);
  if (!skin || kind === 'queen') return;
  let spill: ReturnType<typeof wardenMawSpill> | undefined;
  const uniforms: Record<string, T.IUniform> = {};
  for (const name of ['Study', 'Charge', 'StageLight', 'Pulse', 'Time', 'Shimmer', 'Elite', 'Champion', 'Exposed', 'Opening', 'Windup', 'OrganMotion', 'Dissolve', 'Status', 'Alpha', 'Death']) {
    uniforms['identity' + name] = {value: ['StageLight', 'Pulse', 'Alpha'].includes(name) ? 1 : 0};
  }
  uniforms.identityColor = {value: new T.Color(0xffffff)};
  uniforms.identitySpan = {value: span};
  uniforms.identityHeight = {value: height};
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute([], 3));
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: 'void main(){gl_FragColor=vec4(0.0);}',
  });
  material.userData.actorMaterial = true;
  const mesh = new T.Mesh(geometry, material);
  mesh.name = `${kind}-identity`;
  mesh.visible = false;
  root.add(mesh);
  return {
    mesh,
    update(time: number, windup: number, champion: string | undefined, exposed: boolean, alpha: number, dead: boolean) {
      if (!dead) select(skin, champion ? 'boss' : elite ? 'elite' : 'base');
      if(champion==='warden' && !dead && !spill && skin.variants.boss) {
        spill=wardenMawSpill(root,skin.mesh,skin.variants.boss);
      }
      spill?.(champion==='warden' && windup>0 && !dead);
      uniforms.identityTime.value = time;
      uniforms.identityWindup.value = windup;
      uniforms.identityChampion.value = champion === 'warden' ? 1 : champion === 'matron' ? 2 : 0;
      uniforms.identityElite.value = elite || champion ? 1 : 0;
      uniforms.identityExposed.value = exposed ? 1 : 0;
      uniforms.identityAlpha.value = alpha;
      uniforms.identityDeath.value = dead ? 1 : 0;
    },
    reset() {
      select(skin, elite ? 'elite' : 'base', true);
      spill?.(false);
      mesh.visible = false;
      for (const name of ['Dissolve', 'Status', 'Opening', 'Windup', 'Champion', 'Exposed', 'Death']) uniforms['identity' + name].value = 0;
      uniforms.identityStageLight.value = uniforms.identityPulse.value = uniforms.identityAlpha.value = 1;
      uniforms.identityElite.value = elite ? 1 : 0;
    },
  };
}

/** Share prepared rigid frost buffers across the pool, including every rank. */
export function originalCreatureFrost(root: T.Group, family: string) {
  const skin = skins.get(root);
  if (!skin) return;
  for (const original of Object.values(skin.variants)) {
    if (frostGeometry.has(original)) continue;
    skin.mesh.geometry = original;
    const frost = new AnatomicalFrost(root, family);
    frost.use();
    const geometry = skin.mesh.geometry;
    geometry.userData.sharedAsset = true;
    frostGeometry.set(original, geometry);
  }
  skin.mesh.userData.geometryVariants = [...new Set([
    ...Object.values(skin.variants),
    ...Object.values(skin.variants).map(geometry => frostGeometry.get(geometry)!),
  ])];
  skin.mesh.geometry = skin.variants[skin.rank]!;
  return {
    use() { skin.mesh.geometry = frostGeometry.get(skin.variants[skin.rank]!)!; },
    reset() { skin.mesh.geometry = skin.variants[skin.rank]!; },
  };
}

/** Cached on rank selection, after that rank's deformed skin bounds are known. */
export function originalCreatureHeight(root: T.Object3D): number {
  return skins.get(root)?.height ?? 0;
}

const footprintFits = new Map<string, Partial<Record<Rank, number>>>();
const rankScales = new Map<string, Partial<Record<Rank, number>>>();
const rankHeights = new Map<string, Partial<Record<Rank, number>>>();
type StandingBounds = { floor: number; top: number };
const authoredStandingBounds = new Map<string, Partial<Record<Rank, StandingBounds>>>();
const soleDirections = [[0,1,0], ...[-.5,0,.5,1.5].flatMap(rise =>
  Array.from({length: 8}, (_, i) => [Math.cos(i * Math.PI / 4), rise, Math.sin(i * Math.PI / 4)]))];
const palmSoles = new WeakMap<T.BufferGeometry, Map<number,T.Vector3[]>>();
export function originalPalmSole(root: T.Object3D, joint: number) {
  const skin = skins.get(root), full = skin?.variants[skin.rank];
  return full && palmSoles.get(full)?.get(joint);
}
const wardenSoles = new WeakMap<T.BufferGeometry, number[]>();
const solePoint = new T.Vector3(), wardenBindPoint = new T.Vector3(), wardenInfluence = new T.Vector3();
const footPads = new WeakMap<T.BufferGeometry, {joint: number; point: T.Vector3}[]>();

/** World-space clearance of the rigid foot pads after the native pose and body pitch. */
export function posedFootLift(root: T.Object3D): number {
  const skin = skins.get(root);
  const pads = skin && footPads.get(skin.variants[skin.rank]!);
  if (!skin || !pads?.length) return 0;
  root.updateMatrixWorld(true);
  let lowest = Infinity;
  for (const {joint, point} of pads) {
    const m = skin.mesh.skeleton.bones[joint].matrixWorld.elements;
    lowest = Math.min(lowest, m[1]*point.x + m[5]*point.y + m[9]*point.z + m[13]);
  }
  return Math.max(0, root.matrixWorld.elements[13] - lowest);
}

/** Sample the heel and toe extremes of the posed limbs as their pads roll. */
export function wardenDeckOffset(root: T.Object3D): number {
  const skin = skins.get(root);
  if (!skin) return 0;
  const full = skin.variants[skin.rank];
  if (!full) return 0;
  const samples = wardenSoles.get(full);
  if (!samples?.length) return 0;
  const positions = full.getAttribute('position'), joints = full.getAttribute('skinIndex');
  const weights = full.getAttribute('skinWeight'), skeleton = skin.mesh.skeleton;
  root.updateMatrixWorld(true);
  let lowest = Infinity;
  for (const index of samples) {
    // Indices belong to the full fit, even while the distance mesh is active.
    wardenBindPoint.fromBufferAttribute(positions, index).applyMatrix4(skin.mesh.bindMatrix);
    solePoint.set(0,0,0);
    for (let c=0;c<4;c++) {
      const weight=weights.getComponent(index,c);
      if (!weight) continue;
      const bone=joints.getComponent(index,c);
      wardenInfluence.copy(wardenBindPoint).applyMatrix4(skeleton.boneInverses[bone]).applyMatrix4(skeleton.bones[bone].matrixWorld);
      solePoint.addScaledVector(wardenInfluence,weight);
    }
    solePoint.applyMatrix4(skin.mesh.bindMatrixInverse).applyMatrix4(skin.mesh.matrixWorld);
    lowest = Math.min(lowest, solePoint.y);
  }
  return root.matrixWorld.elements[13] - lowest;
}
export function originalCreatureStandingBounds(family: string, rank: Rank): StandingBounds | undefined {
  return authoredStandingBounds.get(family)?.[rank];
}
/** Boss-tier uniform scale authored per rank skin (mesh extras k11RankScale); 1 when absent. */
export function originalCreatureRankScale(family: string, rank: Rank): number {
  return rankScales.get(family)?.[rank] ?? 1;
}
export function originalCreatureRankHeight(family: string, rank: Rank): number {
  return rankHeights.get(family)?.[rank] ?? 0;
}
// The 5.597 radial and 9.199 top sculpture references, measured in the
// centered and grounded game rig before jitter, in exported asset units.
const BRUTE_IDLE_FIT = { radius: 4.9607, top: 5.3362, eliteTop: 5.4715 } as const;

/** Construction-only fixed M10 idle sample; never depends on the first combat pose. */
export function originalCreatureFootprints(root: T.Group, asset: T.Object3D, clips: readonly T.AnimationClip[], family: string, radius: number) {
  const key = family + ':' + radius;
  const cached = footprintFits.get(key);if (cached) return cached;
  const idle = clips.find(clip => clip.name === 'm10-idle');
  const fits: Partial<Record<Rank, number>> = {};
  if (!idle) return fits;
  const poses: Array<{bone:T.Bone;position:T.Vector3;quaternion:T.Quaternion;scale:T.Vector3}> = [];
  asset.traverse(object => {if(object instanceof T.Bone)poses.push({bone:object,position:object.position.clone(),quaternion:object.quaternion.clone(),scale:object.scale.clone()});});
  const mixer = new T.AnimationMixer(asset);
  mixer.clipAction(idle).play();mixer.setTime(Math.min(.5, idle.duration));
  for(const pose of poses)pose.bone.updateMatrix();
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert(), point = new T.Vector3();
  asset.traverse(object => {
    if (!(object instanceof T.SkinnedMesh)) return;
    const rank = rankOf(object.name);if(!rank)return;
    let radial = 0, top = -Infinity, floor = Infinity;
    const material = Array.isArray(object.material) ? object.material[0] : object.material;
    if (family === 'brute' && rank !== 'boss' && !material.userData.authoredActorFinish) {
      radial = BRUTE_IDLE_FIT.radius * asset.scale.x;
      top = (rank === 'elite' ? BRUTE_IDLE_FIT.eliteTop : BRUTE_IDLE_FIT.top) * asset.scale.y;
    } else {
      const positions = object.geometry.getAttribute('position');
      // Select support vertices once in the same fixed idle as the footprint.
      // Sloped directions cover the heel and toes through charge recoil.
      const soles = material.userData.authoredActorFinish && (family === 'brute' || family === 'spitter')
        ? new Map<number, {score: number; index: number}[]>() : undefined;
      const talons = family === 'stalker' && material.userData.authoredActorFinish
        ? new Map<number, number[]>() : undefined;
      const directions = family === 'spitter' ? [soleDirections[0]] : soleDirections;
      const joints = object.geometry.getAttribute('skinIndex'), weights = object.geometry.getAttribute('skinWeight');
      for(let i=0;i<positions.count;i++) {
        object.getVertexPosition(i,point).applyMatrix4(object.matrixWorld).applyMatrix4(inverse);
        radial = Math.max(radial,Math.hypot(point.x,point.z));
        top = Math.max(top, point.y);
        floor = Math.min(floor, point.y);
        if (talons && weights.getX(i) > .9999) {
          const joint = joints.getX(i);
          if (/^leg_(back|front)_lo/.test(object.skeleton.bones[joint].name)) {
            let vertices = talons.get(joint);
            if (!vertices) { vertices = []; talons.set(joint, vertices); }
            vertices.push(i);
          }
        }
        if (soles) {
          let channel = 0;
          for (let c = 1; c < 4; c++) if (weights.getComponent(i,c) > weights.getComponent(i,channel)) channel = c;
          const joint = joints.getComponent(i,channel);
          const bone = object.skeleton.bones[joint].name;
          if (!(family === 'spitter' ? /^(leg|hand)/i : /^(foot|shoulder|hand|wrist)/i).test(bone)) continue;
          let samples = soles.get(joint);
          if (!samples) { samples = directions.map(() => ({score: Infinity, index: -1})); soles.set(joint, samples); }
          for (let corner = 0; corner < directions.length; corner++) {
            const [x,y,z] = directions[corner];
            const sample = samples[corner], score = x * point.x + y * point.y + z * point.z;
            if (score < sample.score) { sample.score = score; sample.index = i; }
          }
        }
      }
      if (talons) {
        const pads = [];
        for (const [joint, vertices] of talons) {
          const local = object.skeleton.boneInverses[joint].clone().multiply(object.bindMatrix);
          const unique = new Set<string>();
          for (const i of vertices) {
            const point = new T.Vector3().fromBufferAttribute(positions, i).applyMatrix4(local);
            const key = point.toArray().join(',');
            if (!unique.has(key)) { unique.add(key); pads.push({joint, point}); }
          }
        }
        footPads.set(object.geometry, pads);
      } else if (soles && family === 'spitter') {
        const pads = [];
        for (const [joint, samples] of soles) {
          const local = object.skeleton.boneInverses[joint].clone().multiply(object.bindMatrix);
          const index = samples[0].index;
          pads.push({joint, point: new T.Vector3().fromBufferAttribute(positions, index).applyMatrix4(local)});
        }
        footPads.set(object.geometry, pads);
      } else if (soles && rank === 'boss') {
        wardenSoles.set(object.geometry, [...new Set([...soles.values()].flatMap(samples => samples.map(p => p.index)))]);
      } else if (soles) {
        const pads = new Map<number,T.Vector3[]>();
        for (const [joint,samples] of soles) {
          const local = object.skeleton.boneInverses[joint].clone().multiply(object.bindMatrix);
          const indices = new Set(samples.map(p => p.index));
          pads.set(joint, [...indices].map(i => new T.Vector3().fromBufferAttribute(positions,i).applyMatrix4(local)));
        }
        palmSoles.set(object.geometry,pads);
      }
    }
    const scale = Number(object.userData.k11RankScale) || 1;
    if (material.userData.authoredActorFinish && Number.isFinite(floor)) {
      const bounds = authoredStandingBounds.get(family) ?? {};
      bounds[rank] = {floor, top};
      authoredStandingBounds.set(family, bounds);
    }
    const scales = rankScales.get(family) ?? {};scales[rank] = scale;rankScales.set(family, scales);
    // fitFootprint scales from the grounded actor origin, preserving floor contact.
    const heights = rankHeights.get(family) ?? {};heights[rank] = Math.max(0,top)*scale;rankHeights.set(family,heights);
    // A scaled boss rank owns a proportionally larger collider (integration scales the native radius by the same factor).
    if(radial>0&&rank!=='elite')fits[rank]=scale*radius*.94/radial;
  });
  // Elite skins share the base anatomy. Added blades and armour must not rescale it.
  if(fits.base!==undefined)fits.elite=fits.base*originalCreatureRankScale(family,'elite');
  mixer.stopAllAction();mixer.uncacheRoot(asset);
  for(const pose of poses){pose.bone.position.copy(pose.position);pose.bone.quaternion.copy(pose.quaternion);pose.bone.scale.copy(pose.scale);pose.bone.updateMatrix();}
  root.updateMatrixWorld(true);
  footprintFits.set(key,fits);return fits;
}
