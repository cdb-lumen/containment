import {placeLooseInstance} from './Room14Mounts';
import {extractStaticLODs,tagStaticLOD,mergeStaticLOD} from '../StaticGeometryLOD';
import * as T from 'three';
import type {RoomTemplate} from '../../game/roguelike/types';
import {clearPolygonTopology} from '../../game/world/polygonGeometry';
import {environmentClock} from '../lighting/HotFixtureSurface';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoomModelCache, fetchRoomModel, type ModelPhase, type RoomModelSpec} from '../RoomModelCache';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {KTX2Loader} from 'three/addons/loaders/KTX2Loader.js';
import {applyInteriorCutaway,registerOriginalInteriorCutaways,type InteriorCutaway} from './OriginalInteriorCutaways';
import {applySurfacePolygonOffset,type SurfacePolygonOffsetTier} from './surfaceDepthLayers';

export type OriginalKitPack = 'p11-room41-containment-annulus' | 'p11-room41-diagnostic-gallery' | 'p11-room41-infested-workshop' | 'p11-room41-overload-floor' | 'p11-room41-relay-racks' | 'p11-room41-safety-interlock-station' | 'p11-room41-service-shaft-landing' | 'p11-room41-transmission-chamber' | 'p11-room41-awakening-bay' | 'p11-room41-passenger-vault' | 'p11-room41-residential-gallery' | 'p11-room41-communal-atrium' | 'p11-room41-crew-checkpoint' | 'p11-room41-armory' | 'p11-room41-freight-hold' | 'p11-room41-breached-loading-bay' | 'p11-room40-manual' | 'p11-room40-coolant' | 'p11-room40-swarm' | 'p11-room40-shielding' | 'p11-room14' | 'clinical' | 'security' | 'industrial' | 'structure' | 'p11-comms' | 'p11-habitation' | 'p11-infested' | 'p11-reactor' | 'p11-control' | 'p11-clinical-security' | 'p11-cargo' | 'p11-service' | 'p11-maintenance' | 'p11-incidents' | 'p11-brood' | 'p11-inc13-awakening' | 'p11-inc13-residential' | 'p11-inc13-coolant' | 'p11-inc13-workshop' | 'p11-inc13-manual';

const base = import.meta.env.BASE_URL + 'assets/e9-ship-kit/';
const URLs: Record<OriginalKitPack, string> = {
  'p11-room41-awakening-bay': import.meta.env.BASE_URL + 'assets/rooms41/awakening-bay.glb',
  'p11-room41-passenger-vault': import.meta.env.BASE_URL + 'assets/rooms41/passenger-vault.glb',
  'p11-room41-residential-gallery': import.meta.env.BASE_URL + 'assets/rooms41/residential-gallery.glb',
  'p11-room41-communal-atrium': import.meta.env.BASE_URL + 'assets/rooms41/communal-atrium.glb',
  'p11-room41-crew-checkpoint': import.meta.env.BASE_URL + 'assets/rooms41/crew-checkpoint.glb',
  'p11-room41-armory': import.meta.env.BASE_URL + 'assets/rooms41/armory.glb',
  'p11-room41-freight-hold': import.meta.env.BASE_URL + 'assets/rooms41/freight-hold.glb',
  'p11-room41-breached-loading-bay': import.meta.env.BASE_URL + 'assets/rooms41/breached-loading-bay.glb',
  'p11-room41-containment-annulus': import.meta.env.BASE_URL + 'assets/rooms41/containment-annulus.glb',
  'p11-room41-diagnostic-gallery': import.meta.env.BASE_URL + 'assets/rooms41/diagnostic-gallery.glb',
  'p11-room41-infested-workshop': import.meta.env.BASE_URL + 'assets/rooms41/infested-workshop.glb',
  'p11-room41-overload-floor': import.meta.env.BASE_URL + 'assets/rooms41/overload-floor.glb',
  'p11-room41-relay-racks': import.meta.env.BASE_URL + 'assets/rooms41/relay-racks.glb',
  'p11-room41-safety-interlock-station': import.meta.env.BASE_URL + 'assets/rooms41/safety-interlock-station.glb',
  'p11-room41-service-shaft-landing': import.meta.env.BASE_URL + 'assets/rooms41/service-shaft-landing.glb',
  'p11-room41-transmission-chamber': import.meta.env.BASE_URL + 'assets/rooms41/transmission-chamber.glb',
  'p11-room40-manual': import.meta.env.BASE_URL + 'assets/rooms40/manual-control-chamber.glb',
  'p11-room40-coolant': import.meta.env.BASE_URL + 'assets/rooms40/coolant-plant.glb',
  'p11-room40-swarm': import.meta.env.BASE_URL + 'assets/rooms40/swarm-junction.glb',
  'p11-room40-shielding': import.meta.env.BASE_URL + 'assets/rooms40/shielding-gate.glb',
  'p11-room14': import.meta.env.BASE_URL + 'assets/room14/plain/incidents.glb',
  'p11-inc13-manual': import.meta.env.BASE_URL + 'assets/inc13/manual/dais.glb',
  'p11-inc13-workshop': import.meta.env.BASE_URL + 'assets/inc13/workshop/duct.glb',
  'p11-inc13-coolant': import.meta.env.BASE_URL + 'assets/inc13/coolant/header.glb',
  'p11-inc13-residential': import.meta.env.BASE_URL + 'assets/inc13/residential/cabin.glb',
  'p11-inc13-awakening': import.meta.env.BASE_URL + 'assets/inc13/awakening/bank.glb',
  'p11-incidents': import.meta.env.BASE_URL + 'assets/p11/incidents/incidents.glb',
  // GROW13 Brood growth kit (tools/assets/k11-creatures/growth).
  'p11-brood': import.meta.env.BASE_URL + 'assets/brood-growth/brood-growth.glb',
  'p11-comms': import.meta.env.BASE_URL + 'assets/p11/comms-engineering/comms-engineering.glb',
  'p11-habitation': import.meta.env.BASE_URL + 'assets/p11/habitation/habitation.glb',
  'p11-infested': import.meta.env.BASE_URL + 'assets/p11/infested/infested.glb',
  'p11-reactor': import.meta.env.BASE_URL + 'assets/p11/reactor/reactor.glb',
  'p11-control': import.meta.env.BASE_URL + 'assets/p11/control/control.glb',
  'p11-clinical-security': import.meta.env.BASE_URL + 'assets/p11/clinical-security/clinical-security.glb',
  'p11-cargo': import.meta.env.BASE_URL + 'assets/p11/cargo/cargo.glb',
  'p11-service': import.meta.env.BASE_URL + 'assets/p11/service-kit/service-kit.glb',
  'p11-maintenance': import.meta.env.BASE_URL + 'assets/p11/maintenance-containment/maintenance-containment.glb',
  clinical: base + 'clinical/clinical.glb',
  security: base + 'security/security.glb',
  industrial: base + 'industrial/kit.glb',
  structure: base + 'structure/structure.glb',
};
const functionPacks = new RoomModelCache(
  (['clinical', 'security', 'industrial'] as const).map(pack => ({
    url: URLs[pack], maxBytes: 2_000_000, label: 'Original ' + pack + ' ship kit',
  })),
);
const structurePack = new RoomModelCache([
  {url: URLs.structure, maxBytes: 2_000_000, label: 'Original ship structure kit'},
]);

const p11Packs = new Map<string,RoomModelCache>();
const compressedFormats = ['WEBGL_compressed_texture_astc', 'WEBGL_compressed_texture_etc', 'WEBGL_compressed_texture_s3tc', 'EXT_texture_compression_bptc'];
/** The cache owns decoded textures; a short-lived transcoder owns only workers.
 * Cancelled room borrowers retire independently through RoomModelCache. */
async function decodeCompressedRoomKit(spec: RoomModelSpec, renderer: T.WebGLRenderer, record?:ModelPhase) {
  const bytes=await fetchRoomModel(spec,record);
  const transcoder = new KTX2Loader().setTranscoderPath(import.meta.env.BASE_URL + 'assets/basis/').setWorkerLimit(1).detectSupport(renderer);
  const load=transcoder.load.bind(transcoder);
  transcoder.load=(url,onLoad,onProgress,onError)=>{
    const started=performance.now();
    return load(url,texture=>{record?.('modelTranscode',performance.now()-started);onLoad?.(texture);},onProgress,onError);
  };
  const started=performance.now();
  try {
    const asset = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(transcoder).parseAsync(bytes, spec.url.slice(0, spec.url.lastIndexOf('/') + 1));
    await asset.parser.getDependencies('texture');
    return asset;
  } finally { record?.('modelParse',performance.now()-started);transcoder.dispose(); }
}

function originalPackCache(pack: OriginalKitPack, renderer?:T.WebGLRenderer) {
  const paletteKit = pack !== 'p11-room40-manual' && /^p11-room4[01]-/.test(pack);
  const formats = (pack === 'p11-brood' || pack === 'p11-room14' || paletteKit) && renderer ? compressedFormats.filter(name => renderer.extensions.has(name)).join(',') : '';
  const compressed = Boolean(formats);
  const url = compressed && !paletteKit ? (pack === 'p11-room14' ? URLs[pack].replace('/plain/', '/') : import.meta.env.BASE_URL + 'assets/brood-growth/brood-growth-ktx.glb') : URLs[pack];
  if (!url) throw Error('Unknown original ship kit pack: ' + pack);
  if(pack.startsWith('p11-')) {
    const cacheKey = url + '/' + formats;
    let cache=p11Packs.get(cacheKey);
    if(!cache){cache=new RoomModelCache([{url,maxBytes:pack==='p11-brood'?4_000_000:2_000_000,label:'Original '+pack+' set pieces'}], compressed ? (spec, phase) => decodeCompressedRoomKit(spec, renderer!, phase) : pack==='p11-room14' ? async(spec,phase)=>new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await fetchRoomModel(spec,phase),spec.url.slice(0,spec.url.lastIndexOf('/')+1)) : undefined);p11Packs.set(cacheKey,cache);}
    return {cache,url};
  }
  return {cache:pack==='structure'?structurePack:functionPacks,url};
}

/** Fixed, lazy session templates. The caller retires each returned borrow. */
export async function acquireOriginalShipKit(pack:OriginalKitPack, signal?:AbortSignal, renderer?:T.WebGLRenderer, record?:ModelPhase):Promise<T.Group> {
  const {cache,url}=originalPackCache(pack,renderer);
  const root=await cache.acquire(url,signal,record);
  if(pack==='p11-brood'||pack==='p11-room14')extractStaticLODs(root);
  return root;
}

export function prefetchOriginalShipKit(pack:OriginalKitPack, renderer:T.WebGLRenderer):Promise<void> {
  const {cache,url}=originalPackCache(pack,renderer);
  return cache.prefetch(url);
}

export type OriginalKitInstance = {
  pack: OriginalKitPack;
  asset: string;
  matrix: T.Matrix4;
  purpose: string;
  castShadow?: boolean;
  cutaway?: boolean;
  /** Secondary fittings are omitted from the existing batches on Low. */
  highDetail?: boolean;
  /** Baked presentation gain for heat-killed growth; no new texture or shader family. */
  surfaceGain?: number;
  emissionGain?: number;
};

type Bucket = {material: T.MeshStandardMaterial; geometries: T.BufferGeometry[]; castShadow: boolean; vertices:number; lowVertices:number; cutaway:boolean};
type QualityRange = {geometry:T.BufferGeometry; high:number; low:number;highIndex?:T.BufferAttribute;lowIndex?:T.BufferAttribute};
const qualityRanges = new WeakMap<T.Object3D, {ranges: QualityRange[]; high?: boolean}>();

/** Reuse warmed geometry/materials when switching tiers; no rebakes or batches. */
export function setOriginalShipKitQuality(world:T.Object3D, high:boolean):void {
  world.traverse(owner=>{
    const quality=qualityRanges.get(owner);
    if(!quality||quality.high===high)return;
    quality.high=high;
    const {ranges}=quality;
    for(const range of ranges){if(range.highIndex&&range.lowIndex){const index=range.geometry.index!;index.array.set((high?range.highIndex:range.lowIndex).array);index.needsUpdate=true;}range.geometry.setDrawRange(0,high?range.high:range.low);}
    owner.userData.submittedTriangles=ranges.reduce((sum,r)=>sum+(high?r.high:r.low)/3,0);
  });
}

type Emitter = {position: T.Vector3; area: number};
const emitterCache = new WeakMap<T.BufferGeometry, Emitter[]>();
type Fixture = {
  x: number; y: number; z: number; color: number;
  nativeColor: true; poolStyle: 1; gain: number;
  poolWidth: number; poolDepth: number; poolAngle: number;
};

/** Split a source's joined emissive finish into real connected lamps. A scanner
 * gate's two sensor panels must never create a light floating in its aperture. */
function sourceEmitters(geometry: T.BufferGeometry): Emitter[] {
  const position = geometry.getAttribute('position'), index = geometry.index;
  const weld = new Map<string, number>(), parent: number[] = [];
  const vertexNodes = new Map<number, number>(), triangles: number[][] = [];
  const root = (node: number): number => {
    while (parent[node] !== node) {parent[node] = parent[parent[node]]; node = parent[node];}
    return node;
  };
  const vertex = (i: number): number => {
    let node = vertexNodes.get(i);
    if (node !== undefined) return node;
    const key = [position.getX(i), position.getY(i), position.getZ(i)]
      .map(value => Math.round(value * 100_000)).join('/');
    node = weld.get(key);
    if (node === undefined) {node = parent.length; parent.push(node); weld.set(key, node);}
    vertexNodes.set(i, node);
    return node;
  };
  const count = index?.count ?? position.count;
  for (let i = 0; i < count; i += 3) {
    const points = [0, 1, 2].map(offset => index ? index.getX(i + offset) : i + offset);
    const nodes = points.map(vertex), head = root(nodes[0]);
    parent[root(nodes[1])] = head; parent[root(nodes[2])] = head;
    triangles.push(points);
  }
  const components = new Map<number, {bounds: T.Box3; triangles: number[][]; area: number}>();
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), triangle = new T.Triangle();
  for (const points of triangles) {
    const key = root(vertex(points[0]));
    let component = components.get(key);
    if (!component) {component = {bounds: new T.Box3(), triangles: [], area: 0}; components.set(key, component);}
    a.fromBufferAttribute(position, points[0]); b.fromBufferAttribute(position, points[1]); c.fromBufferAttribute(position, points[2]);
    component.bounds.expandByPoint(a).expandByPoint(b).expandByPoint(c);
    component.area += triangle.set(a, b, c).getArea(); component.triangles.push(points);
  }
  const emitters: Emitter[] = [], nearest = new T.Vector3();
  for (const component of components.values()) {
    if (component.area <= 0) continue;
    const center = component.bounds.getCenter(new T.Vector3()), point = center.clone();
    let distance = Infinity;
    // A ring's bounds center is empty space. Anchor to the nearest actual
    // emissive triangle instead, including for narrow cyan service pipes.
    for (const points of component.triangles) {
      a.fromBufferAttribute(position, points[0]); b.fromBufferAttribute(position, points[1]); c.fromBufferAttribute(position, points[2]);
      triangle.set(a, b, c).closestPointToPoint(center, nearest);
      const next = center.distanceToSquared(nearest);
      if (next < distance) {distance = next; point.copy(nearest);}
    }
    emitters.push({position: point, area: component.area});
  }
  return emitters;
}

/** The forward port corner of the lowest Freight container folded under load.
 * Both shipping LODs and their captive bands use the same asset-space crease. */
function crushFreightCorner(geometry: T.BufferGeometry): void {
  const positions = geometry.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    if (y > 1.02 || x >= -.18 || z <= .12) continue;
    const crease = Math.min(1, (-.18 - x) / .40) * Math.min(1, (z - .12) / .32);
    positions.setXYZ(i, x + .23 * crease, y * (1 - .53 * crease), z - .15 * crease);
  }
  // Retain the baked bevel normals. Recomputing them into the shipping
  // normalized-byte attribute quantizes small bevel face areas to zero.
}

/** Build room-owned stock-PBR batches, preserving native origins and baked AO.
 * Source graphs, immutable source buffers and source materials remain untouched.
 * Dispose the returned group with disposeModel; retire borrowed sources separately. */
export function buildOriginalShipKit(
  sources: ReadonlyMap<OriginalKitPack, T.Group>,
  instances: readonly OriginalKitInstance[],
  template?: RoomTemplate,
): T.Group {
  const result = new T.Group();
  result.name = 'e9-original-ship-kit'; result.userData.visualOnly = true;
  const buckets = new Map<string, Bucket>();
  const ownedGeometry = new Set<T.BufferGeometry>(), ownedMaterials = new Set<T.Material>();
  const placements: {pack: OriginalKitPack; asset: string; purpose: string; matrix: number[]; bounds: number[][]; triangles: number}[] = [];
  const fixtures: Fixture[] = [];
  const cutaways: InteriorCutaway[] = [];
  let totalTriangles = 0;
  const ranges:QualityRange[]=[];
  try {
    const heroBounds=instances.filter(i=>i.pack.startsWith('p11-') && i.pack!=='p11-service' && i.pack!=='p11-brood').map(i=>{
      const asset=sources.get(i.pack)?.getObjectByName(i.asset);
      return asset ? new T.Box3().setFromObject(asset).applyMatrix4(i.matrix) : null;
    }).filter((b):b is T.Box3=>b!==null);
    // Tail geometry can be omitted with drawRange without another material pass.
    const ordered=[...instances.filter(i=>!i.highDetail),...instances.filter(i=>i.highDetail)];
    for (const instance of ordered) {
      // Retire a stock furnishing only when its origin lies inside a new hero.
      // Hulls and portal structure retain their independent ownership.
      if(!instance.pack.startsWith('p11-') && instance.pack!=='structure' && !instance.purpose.startsWith('DRESS13 /') &&
         heroBounds.some(b=>b.containsPoint(new T.Vector3().setFromMatrixPosition(instance.matrix)))) continue;

      // Roof fittings follow their stock support when a hero replaces it.
      if(instance.pack==='p11-service' && !instance.purpose.startsWith('DRESS13 /')){
        const support=new T.Vector3().setFromMatrixPosition(instance.matrix);support.y=0;
        if(heroBounds.some(b=>b.containsPoint(support)))continue;
      }
      const atlasKit = instance.pack !== 'p11-room40-manual' && /^p11-room4[01]-/.test(instance.pack);
      const source = sources.get(instance.pack), asset = source?.getObjectByName(instance.asset);
      if (!source || !asset) throw Error(`Original ${instance.pack} ship kit asset missing: ${instance.asset}`);
      if (!instance.matrix.elements.every(Number.isFinite) || Math.abs(instance.matrix.determinant()) < 1e-12)
        throw Error('Invalid original ship kit instance transform: ' + instance.asset);
      const floorCreep = instance.pack === 'p11-brood' && /^brood-creep-[abc]$/.test(instance.asset);
      if(template&&(instance.purpose.startsWith('DRESS13 /')||instance.pack==='p11-incidents'||instance.pack==='p11-service')){
        const footprint=new T.Box3().setFromObject(asset).applyMatrix4(instance.matrix);
        if(!placeLooseInstance(template,instance,footprint))continue;
      }
      const bounds = new T.Box3(), lamps: {position: T.Vector3; area: number; color: number}[] = [];
      const instanceGeometries: {geometry: T.BufferGeometry; bucket: Bucket}[] = [];
      let instanceTriangles = 0, meshCount = 0;
      const visit = (object: T.Object3D, relative: T.Matrix4): void => {
        if (object instanceof T.SkinnedMesh || object instanceof T.InstancedMesh)
          throw Error('Original ship kit requires static primitives: ' + instance.asset);
        if (object instanceof T.Mesh) {
          meshCount++;
          const sourceMaterial = object.material, original = object.geometry;
          if (!(sourceMaterial instanceof T.MeshStandardMaterial) || !sourceMaterial.name)
            throw Error('Original ship kit requires named stock-PBR finishes: ' + instance.asset);
          if (Object.entries(sourceMaterial).some(([key,value]) => value instanceof T.Texture && key !== 'normalMap' && !(atlasKit && (key === 'map' || key === 'emissiveMap'))))
            throw Error('Original ship kit has an unexpected texture: ' + instance.asset);
          const position = original.getAttribute('position'), normal = original.getAttribute('normal'), color = original.getAttribute('color');
          const vertexCount = original.index?.count ?? position?.count ?? 0;
          if (!position || !normal || !color || color.itemSize < 3 || vertexCount === 0 || vertexCount % 3 !== 0)
            throw Error('Original ship kit lacks triangle positions, normals or AO: ' + instance.asset);
          const combined = new T.Matrix4().multiplyMatrices(instance.matrix, relative);
          const geometry = original.index ? original.toNonIndexed() : original.clone();
          geometry.userData = {}; ownedGeometry.add(geometry);
          const sourceColor = geometry.getAttribute('color'), rgb = new Float32Array(geometry.getAttribute('position').count * 4);
          for (let i = 0; i < sourceColor.count; i++) {
            rgb[i * 4] = sourceColor.getX(i) * (instance.surfaceGain ?? 1); rgb[i * 4 + 1] = sourceColor.getY(i) * (instance.surfaceGain ?? 1); rgb[i * 4 + 2] = sourceColor.getZ(i) * (instance.surfaceGain ?? 1);rgb[i*4+3]=1;
          }
          for (const name of Object.keys(geometry.attributes)) if (name !== 'position' && name !== 'normal' && !(name === 'uv' && (sourceMaterial.normalMap || atlasKit))) geometry.deleteAttribute(name);
          geometry.setAttribute('color', new T.BufferAttribute(rgb, 4));
          if (instance.asset === 'shifted-load') {
            geometry.applyMatrix4(relative);
            crushFreightCorner(geometry);
            geometry.applyMatrix4(instance.matrix);
          } else geometry.applyMatrix4(combined);
          if (floorCreep && template) {
            // Only owned output triangles are trimmed. Source buffers and native
            // floor/collision geometry remain untouched; no query mesh is created.
            const p = geometry.getAttribute('position'), kept: number[] = [];
            for (let i = 0; i < p.count; i += 3) {
              const a = {x:p.getX(i)*32,y:p.getZ(i)*32}, b = {x:p.getX(i+1)*32,y:p.getZ(i+1)*32}, c = {x:p.getX(i+2)*32,y:p.getZ(i+2)*32};
              const center = {x:(a.x+b.x+c.x)/3,y:(a.y+b.y+c.y)/3};
              if (clearPolygonTopology(template,a,b) && clearPolygonTopology(template,b,c) && clearPolygonTopology(template,c,a) && clearPolygonTopology(template,center,center)) kept.push(i,i+1,i+2);
            }
            if (!kept.length) {geometry.dispose();ownedGeometry.delete(geometry);return;}
            for (const [name, attribute] of Object.entries(geometry.attributes) as [string, T.BufferAttribute | T.InterleavedBufferAttribute][]) {
              const values = new Float32Array(kept.length * attribute.itemSize);
              for (let i = 0; i < kept.length; i++) for (let c = 0; c < attribute.itemSize; c++) values[i*attribute.itemSize+c] = c === 0 ? attribute.getX(kept[i]) : c === 1 ? attribute.getY(kept[i]) : c === 2 ? attribute.getZ(kept[i]) : attribute.getW(kept[i]);
              geometry.setAttribute(name,new T.BufferAttribute(values,attribute.itemSize));
            }
          }
          // PERF13: only baked non-floor geometry receives alternate indices; topology trimming stays exact.
          if(!floorCreep)tagStaticLOD(original,geometry);
          geometry.computeBoundingBox(); bounds.union(geometry.boundingBox!);
          const count = geometry.getAttribute('position').count / 3;
          totalTriangles += count; instanceTriangles += count;
          const finish = sourceMaterial.name;
          // Each pack owns a distinct UV atlas; equal finish names cannot merge across it.
          const rooted = instance.asset === 'split-plenum' && finish === 'p11-rubber';
          const bucketKey = (rooted ? 'torn-root/' : '') + (sourceMaterial.normalMap || atlasKit || instance.pack==='p11-room14' ? instance.pack + '/' + finish : finish) + (instance.emissionGain === undefined ? '' : '/emission-' + instance.emissionGain);
          let bucket = buckets.get(bucketKey);
          if (!bucket) {
            const material = sourceMaterial.clone();
            if(rooted){
              material.color.setHex(0x97788e);material.roughness=.23;
              material.emissive.setHex(0x493244);material.emissiveIntensity=.21;
            }
            ownedMaterials.add(material); material.emissiveIntensity *= instance.emissionGain ?? 1; material.name = finish; material.vertexColors = true;
            material.userData.actorMaterial = true; material.userData.originalShipKitFinish = finish;
            const offsetTier: SurfacePolygonOffsetTier = finish === 'p11-screen' ? 'recessedDisplay'
              : finish === 'e9-yellow' ? 'interiorDeckSkin'
              : finish === 'p11-tint' ? 'flushOverlay'
              : 'defaultSurface';
            material.userData.renderLocalSurface = true;
            applySurfacePolygonOffset(material, offsetTier);
            if (finish === 'brood-lantern' || finish === 'brood-pod-glow') {
              const previous = material.onBeforeCompile, key = material.customProgramCacheKey();
              const pod = finish === 'brood-pod-glow';
              material.onBeforeCompile = (shader, renderer) => {
                previous.call(material, shader, renderer);
                shader.uniforms.broodTime = environmentClock;
                shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float broodTime;');
                shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
                  '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 1.0 + 0.4 * sin(broodTime * ' + (pod ? '.47 + 2.1' : '.79') + ');');
              };
              material.customProgramCacheKey = () => key + ':dress13-brood-' + (pod ? 'pod' : 'lantern');
            }
            if (finish.startsWith('e9-floor-')) material.userData.floorDressing = true;
            if (!atlasKit && material.emissive.getHex() !== 0 && material.emissiveIntensity > 0) material.userData.motivatedEmitter = true;
            if (material.transparent || material.opacity < 1) material.depthWrite = false;
            bucket = {material, geometries: [], castShadow: false,vertices:0,lowVertices:0,cutaway:false}; buckets.set(bucketKey, bucket);
          }
          const vertices=geometry.getAttribute('position').count;
          instanceGeometries.push({geometry,bucket});
          bucket.vertices+=vertices;
          if(!instance.highDetail)bucket.lowVertices+=vertices;
          bucket.geometries.push(geometry);
          bucket.castShadow ||= instance.castShadow !== false;
          if (!atlasKit && sourceMaterial.emissive.getHex() !== 0 && sourceMaterial.emissiveIntensity > 0 && !sourceMaterial.transparent) {
            let emitters = emitterCache.get(original);
            if (!emitters) {emitters = sourceEmitters(original); emitterCache.set(original, emitters);}
            for (const emitter of emitters) lamps.push({
              position: emitter.position.clone().applyMatrix4(combined), area: emitter.area,
              color: sourceMaterial.emissive.getHex(),
            });
          }
        }
        for (const child of object.children) {
          const local = child.matrixAutoUpdate
            ? new T.Matrix4().compose(child.position, child.quaternion, child.scale)
            : child.matrix;
          visit(child, new T.Matrix4().multiplyMatrices(relative, local));
        }
      };
      // The instance matrix replaces the named asset group's placement. Child
      // transforms remain relative to that native bottom-centred group.
      visit(asset, new T.Matrix4());
      if (floorCreep && template && bounds.isEmpty()) continue;
      if (meshCount === 0 || bounds.isEmpty()) throw Error('Original ship kit asset has no geometry: ' + instance.asset);
      placements.push({pack: instance.pack, asset: instance.asset, purpose: instance.purpose,
        matrix: instance.matrix.toArray(), bounds: [bounds.min.toArray(), bounds.max.toArray()], triangles: instanceTriangles});
      if(instance.cutaway&&!(bounds.min.y<.20&&bounds.max.y<=.78)){
        const basePlinth=bounds.min.y<.20?.32:.05;
        for(const {geometry,bucket} of instanceGeometries){
          bucket.cutaway=true;
          const color=geometry.getAttribute('color') as T.BufferAttribute;
          if(instance.asset==='armory-weapon-carousel'){
            // The rotary bearing and bolted base stay seated when the rifle rack cuts away.
            const pos=geometry.getAttribute('position');
            for(let i=0;i<pos.count;i+=3){
              const raised=Math.max(pos.getY(i),pos.getY(i+1),pos.getY(i+2))>.63;
              const plinth=raised?.63:1.0;
              color.setW(i,plinth);color.setW(i+1,plinth);color.setW(i+2,plinth);
            }
          }else{
            for(let i=0;i<color.count;i++)color.setW(i,basePlinth);
          }
        }
        const spanX=bounds.max.x-bounds.min.x,spanZ=bounds.max.z-bounds.min.z;
        if(Math.max(spanX,spanZ)<=1.8){
          cutaways.push({bounds:bounds.clone()});
        }else{
          const nx=Math.min(8,Math.max(1,Math.ceil(spanX/1.5))),nz=Math.min(8,Math.max(1,Math.ceil(spanZ/1.5)));
          const cells=Array.from({length:nx*nz},()=>new T.Box3());
          const invX=spanX>1e-4?nx/spanX:0,invZ=spanZ>1e-4?nz/spanZ:0;
          const p0=new T.Vector3(),p1=new T.Vector3(),p2=new T.Vector3();
          for(const {geometry} of instanceGeometries){
            const pos=geometry.getAttribute('position');
            for(let i=0;i<pos.count;i+=3){
              p0.fromBufferAttribute(pos,i);p1.fromBufferAttribute(pos,i+1);p2.fromBufferAttribute(pos,i+2);
              const cx=(p0.x+p1.x+p2.x)/3,cz=(p0.z+p1.z+p2.z)/3;
              const ix=Math.min(nx-1,Math.max(0,Math.floor((cx-bounds.min.x)*invX)));
              const iz=Math.min(nz-1,Math.max(0,Math.floor((cz-bounds.min.z)*invZ)));
              cells[iz*nx+ix].expandByPoint(p0).expandByPoint(p1).expandByPoint(p2);
            }
          }
          for(const cell of cells)if(!cell.isEmpty()&&cell.max.y>.35)cutaways.push({bounds:cell});
        }
      }
      const angle = Math.atan2(-instance.matrix.elements[2], instance.matrix.elements[0]);
      for (const lamp of (instance.highDetail?[]:lamps).sort((a, b) => b.area - a.area).slice(0, 2)) fixtures.push({
        x: lamp.position.x, y: lamp.position.y, z: lamp.position.z, color: lamp.color,
        nativeColor: true, poolStyle: 1, poolAngle: angle, gain: .18, poolWidth: .35, poolDepth: 1.4,
      });
    }
    for (const [finish, bucket] of buckets) {
      const geometry = mergeGeometries(bucket.geometries, false);
      if (!geometry) throw Error('Original ship kit finish merge failed: ' + finish);
      ownedGeometry.add(geometry);
      const lod=mergeStaticLOD(bucket.geometries,bucket.lowVertices);
      if(lod)geometry.setIndex(lod.highIndex.clone());
      ranges.push({geometry,high:bucket.vertices,low:lod?.lowIndex.count??bucket.lowVertices,...lod});
      for (const part of bucket.geometries) {part.dispose(); ownedGeometry.delete(part);}
      geometry.computeBoundingBox(); geometry.computeBoundingSphere();
      if(bucket.cutaway)applyInteriorCutaway(bucket.material,{vertexPlinthAlpha:true});
      const mesh = new T.Mesh(geometry, bucket.material);
      mesh.name = finish; mesh.userData.bakedEnvironment = true; mesh.userData.visualOnly = true;
      const glass = bucket.material.transparent || bucket.material.opacity < 1;
      mesh.castShadow = !glass && bucket.castShadow; mesh.receiveShadow = !glass;
      result.add(mesh);
    }
    result.userData.instancePlacements = placements; result.userData.placements = placements;
    result.userData.triangles = totalTriangles; result.userData.lightFixtures = fixtures;
    registerOriginalInteriorCutaways(result,cutaways);
    qualityRanges.set(result,{ranges});
    setOriginalShipKitQuality(result,true);
    return result;
  } catch (error) {
    ownedGeometry.forEach(geometry => geometry.dispose()); ownedMaterials.forEach(material => material.dispose());
    result.clear();
    throw error;
  }
}
