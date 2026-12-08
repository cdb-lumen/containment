import {isKitFallback} from './surfaceDepthLayers';
import {room41KeepInstanceA, room41KitA} from './Room41DressA';
import {ROOM40_IDS} from './Room40Doors';
import {room40Kit} from './Room40Kit';
import {addRoom41Kit, room41ReplacesFurnishing} from './Room41Kit';
import {alignIncidentInstance} from './Room14Mounts';
import {BESPOKE_SHIP_ROOMS} from './ShipArchitectureRoom';
import {addRoom14Fittings} from './Room14Fittings';
import {addBakedRoomPracticals} from '../lighting/BakedRoomPracticals';
import {registerInteriorPartCutaways} from './OriginalInteriorCutaways';
import {p11ServicePlacements} from './P11ServicePlacements';
import {p11MaintenancePlacements} from './P11MaintenancePlacements';
import {p11CargoPlacements} from './P11CargoPlacements';
import {p11ClinicalSecurityPlacements} from './P11ClinicalSecurityPlacements';
import {p11ControlPlacements} from './P11ControlPlacements';
import {p11HabitationPlacements} from './P11HabitationPlacements';
import {p11InfestedPlacements} from './P11InfestedPlacements';
import * as T from 'three';
import type { RoomTemplate } from '../../game/roguelike/types';
import { SHIP_ARCHITECTURE_PLANS } from '../../game/roguelike/shipArchitectureLayouts';
import { shipInteriorFurnishings } from '../../game/roguelike/shipInteriorFurnishings';
import { disposeModel } from '../meshParts';
import { retireRoomModels } from '../RoomModelCache';
import { acquireOriginalShipKit, prefetchOriginalShipKit, buildOriginalShipKit, setOriginalShipKitQuality, type OriginalKitInstance, type OriginalKitPack } from './OriginalShipKitAssets';
import { loadDeckSurfaces } from './E10DeckSurfaces';
import { addCeilingServices } from './E10CeilingServices';
import { INTERIOR_PROFILES, INTERIOR_WALL_FINISHES } from './RoomInteriorProfiles';
function instancesFor(t: RoomTemplate): OriginalKitInstance[] {
    const instances: OriginalKitInstance[] = [], id = t.id, plan = SHIP_ARCHITECTURE_PLANS[id as keyof typeof SHIP_ARCHITECTURE_PLANS];
    const matrix = (x: number, y: number, z: number, angle: number, sx = 1, sy = 1, sz = 1) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), angle), new T.Vector3(sx, sy, sz));
    for (const furnishing of shipInteriorFurnishings(t)) {
        if (room41ReplacesFurnishing(t, furnishing.x, furnishing.z)) continue;
        // The north common-nook solid owns bespoke furniture. Its split low
        // mesh starts above deck height, so generic 3D hero bounds cannot
        // reliably remove the legacy cabinet mounted on this collider.
        if (id === 'shielding-gate' && furnishing.source === 'solid' && furnishing.x === 460 && furnishing.z === 210) continue;
        if (id === 'transmission-chamber' && furnishing.source === 'solid' && furnishing.x === 816 && furnishing.z === 380) continue;
        if (id === 'residential-gallery' && furnishing.source === 'solid'
            && furnishing.x >= 572 && furnishing.x <= 768
            && furnishing.z >= 241 && furnishing.z <= 279) continue;
        if (id === 'awakening-bay' && furnishing.source === 'solid'
            && furnishing.x >= 440 && furnishing.x <= 840
            && furnishing.z >= 240 && furnishing.z <= 350) continue;
        if (id === 'passenger-vault' && furnishing.source === 'solid'
            && furnishing.x >= 320 && furnishing.x <= 520
            && furnishing.z >= 260 && furnishing.z <= 360) continue;
        if (furnishing.source === 'solid' && ((id === 'diagnostic-gallery' && furnishing.x === 790 && furnishing.z === 340)
            || (id === 'safety-interlock-station' && furnishing.x === 650 && furnishing.z === 365)
            || (id === 'manual-control-chamber' && furnishing.x === 640 && furnishing.z === 380))) continue;
        // The low plenum preserves the full blocker footprint and leaves the
        // Matron's crown and legs in view just south of the brood banks.
        if (furnishing.asset === 'swarm-plenum-tall') continue;
        if (ROOM40_IDS.has(id) && furnishing.colliders.some(rect =>
            rect.y <= t.spawn.y && rect.y + rect.height >= t.spawn.y
            && (rect.x < 2 || rect.x + rect.width > t.width - 2))) continue;
        const asset = furnishing.asset;
        instances.push({ pack: furnishing.pack, asset, matrix: matrix(furnishing.x / 32, 0, furnishing.z / 32, furnishing.angle, ...furnishing.scale), purpose: furnishing.space + ' / ' + asset,cutaway:furnishing.source==='portal' });
    }
    if(id==='relay-racks') {
        // Exactly inside the existing 100 × 400-unit central solid.
        for(let i=instances.length-1;i>=0;i--) {
            const p=instances[i].matrix.elements;
            if(p[12]>606/32 && p[12]<706/32 && p[14]>300/32 && p[14]<700/32) instances.splice(i,1);
        }
        instances.push({pack:'p11-comms',asset:'relay-monolith-spine',matrix:matrix(656/32,0,500/32,0),purpose:'P11 central fibre spine',cutaway:true});
        instances.push({pack:'p11-comms',asset:'relay-crosspatch',matrix:matrix(640/32,0,24/32,0),purpose:'P11 north cross-aisle patch wall',cutaway:true});
    }
    // P11 landmarks replace the repeated overhead utility rafts.
    const hull = t.boundary ?? [{ x: 0, y: 0 }, { x: t.width, y: 0 }, { x: t.width, y: t.height }, { x: 0, y: t.height }];
    const addWall = (x: number, z: number, length: number, depth: number, angle: number, near: boolean, purpose: string) => {
        const count = Math.max(1, Math.ceil(length / 4.1));
        for (let n = 0; n < count; n++) {
            const along = -length / 2 + (n + .5) * length / count;
            instances.push({ pack: 'structure', asset: near ? 'wall-bulkhead-low' : 'wall-bulkhead', matrix: matrix(x + Math.cos(angle) * along, 0, z - Math.sin(angle) * along, angle, length / count / 4, 1, depth / .75), purpose, cutaway: false });
        }
    };
    for (let i = 0; !BESPOKE_SHIP_ROOMS.has(id) && i < hull.length; i++) {
        const p = hull[i], q = hull[(i + 1) % hull.length], dx = (q.x - p.x) / 32, dz = (q.y - p.y) / 32, length = Math.hypot(dx, dz);
        if (length < .25)
            continue;
        const nx = dz / length, nz = -dx / length, angle = -Math.atan2(dz, dx), x = (p.x + q.x) / 64, z = (p.y + q.y) / 64;
        addWall(x + nx * .375, z + nz * .375, length, .75, angle, dx < 0, 'Hull / manufactured cap, baseboard and source strip');
    }
    const solids = [hull, ...t.voids ?? [], ...t.obstacles.map(r => [{ x: r.x, y: r.y }, { x: r.x + r.width, y: r.y }, { x: r.x + r.width, y: r.y + r.height }, { x: r.x, y: r.y + r.height }])];
    const touchesConstruction = (p: {
        x: number;
        y: number;
    }) => solids.some(polygon => polygon.some((a, i) => {
        const b = polygon[(i + 1) % polygon.length], dx = b.x - a.x, dz = b.y - a.y, length = dx * dx + dz * dz;
        const f = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dz) / length)) : 0;
        return Math.hypot(p.x - a.x - dx * f, p.y - a.y - dz * f) < 4;
    }));
    const openings = plan?.apertures ?? plan?.openings.filter(o => touchesConstruction(o.from) || touchesConstruction(o.to)) ?? [];
    for (const opening of openings) {
        const p = opening.from, q = opening.to, dx = (q.x - p.x) / 32, dz = (q.y - p.y) / 32, length = Math.hypot(dx, dz);
        instances.push({ pack: 'structure', asset: 'door-threshold', matrix: matrix((p.x + q.x) / 64, -.025, (p.y + q.y) / 64, -Math.atan2(dz, dx), length / 4.5, 1, 1), purpose: 'Flush manufactured doorway threshold', castShadow: false });
    }
    instances.push(...p11InfestedPlacements(id), ...p11HabitationPlacements(id), ...p11ControlPlacements(id),
        ...p11CargoPlacements(id), ...p11MaintenancePlacements(id), ...p11ServicePlacements(t));
    // The cryogenic owners and the Armory carousel already provide these complete solids.
    if (id === 'crew-checkpoint') instances.push(...p11ClinicalSecurityPlacements(id));
    instances.push(...room40Kit(t), ...room41KitA(id));
    addRoom41Kit(t, instances);
    for(const piece of instances)alignIncidentInstance(id,piece);
    return instances.filter(piece => room41KeepInstanceA(id, piece));
}
/** Prepare only compressed or raw GLB bytes. Geometry work stays in the hold. */
export function prefetchOriginalRoomInteriors(t:RoomTemplate, renderer:T.WebGLRenderer):()=>Promise<void> {
    if(typeof requestIdleCallback!=='function')return async()=>{};
    let cancelled=false,handle:number;
    let packs: Iterator<OriginalKitPack>|undefined;
    let transfer=Promise.resolve();
    const schedule=()=>{
        handle=requestIdleCallback(deadline=>{
            if(cancelled)return;
            if(deadline.timeRemaining()<4){schedule();return;}
            if(!packs){
                packs=new Set(instancesFor(t).map(instance=>instance.pack)).values();
                schedule();
                return;
            }
            const next=packs.next();
            if(!next.done)transfer=prefetchOriginalShipKit(next.value,renderer).finally(()=>{if(!cancelled)schedule();});
        });
    };
    schedule();
    return ()=>{cancelled=true;cancelIdleCallback(handle);return transfer;};
}

/** Original model owner settles before combat warmup. Session transfers survive
 * a room cancellation; partial/late borrows retire independently and quietly. */
export function attachOriginalRoomInteriors(world: T.Group, t: RoomTemplate, onChanged: () => void, prerequisite: Promise<unknown> = Promise.resolve(), highQuality: () => boolean = () => true, renderer?: T.WebGLRenderer, record?: (phase:string, ms:number)=>void) {
    const controller = new AbortController(), borrowed = new Set<T.Group>(), sources = new Map<OriginalKitPack, T.Group>();
    const restores: (() => void)[] = [];
    let active = true, root: T.Group | undefined, timer: ReturnType<typeof setTimeout>;
    const retire = () => { for (const source of borrowed)
        retireRoomModels(source); borrowed.clear(); sources.clear(); };
    const restore = () => { for (const undo of restores.reverse())
        undo(); restores.length = 0; };
    const owner = { state: 'loading', error: undefined as unknown, ready: Promise.resolve(), readyPromise: Promise.resolve(), dispose() { if (owner.state === 'disposed')
            return; active = false; controller.abort(); clearTimeout(timer); retire(); if (root) {
            disposeModel(root);
            root = undefined;
        } restore(); owner.state = 'disposed'; } };
    const work = async () => {
        try {
            await prerequisite;
            if (!active)
                return;
            const instances = instancesFor(t), packs = [...new Set(instances.map(i => i.pack))];
            const results = await Promise.allSettled([loadDeckSurfaces(world, t, () => active, dispose => restores.push(dispose),record), ...packs.map(async (pack) => {
                const source = await acquireOriginalShipKit(pack, controller.signal, renderer, record);
                if (!active) {
                    retireRoomModels(source);
                    return;
                }
                borrowed.add(source);
                sources.set(pack, source);
            })]);
            if (!active)
                return;
            const failed = results.find(r => r.status === 'rejected');
            if (failed?.status === 'rejected')
                throw failed.reason;
            const mergeStarted=performance.now();
            root = buildOriginalShipKit(sources, instances, t);
            record?.('kitMerge',performance.now()-mergeStarted);
            const dressingStarted=performance.now();
            addRoom14Fittings(root, t);
            addBakedRoomPracticals(root,t,world);
            const practicals=root.getObjectByName('inc13-baked-room-practicals');
            if(practicals instanceof T.Mesh)registerInteriorPartCutaways(root,practicals);
            addCeilingServices(root, t);
            // The generic bulkhead panels are whole fallback pieces. Bespoke walls,
            // floor slabs and machinery retain their original meshes and materials.
            const hidden = new Set<T.Object3D>();
            const hide = (object: T.Object3D) => {
                if (hidden.has(object)) return;
                hidden.add(object);
                const visible = object.visible;
                object.visible = false;
                restores.push(() => { object.visible = visible; });
            };
            const hiddenFallbacks = new Set([
                'l8-equipment', 'residential-gallery-equipment-fallback',
                'act1-obstacle-fallbacks', 'act3-obstacle-fallbacks',
                'act4-obstacle-fallbacks', 'breached-bay-obstacle-fallbacks',
                'inc13-return-expansion-vessel',
            ]);
            world.traverse(object => {
                if (object instanceof T.Mesh && !Array.isArray(object.material)
                    && ['ship-bulkhead', 'ship-bulkhead-ribs', 'ship-bulkhead-recess', 'ship-warm-practical', 'ship-cold-practical'].includes(object.material.name)) hide(object);
                if (!BESPOKE_SHIP_ROOMS.has(t.id) && object.name === 'outboard-bulkhead-seams') hide(object);
                if (hiddenFallbacks.has(object.name) || isKitFallback(object)) hide(object);
                if (t.id === 'communal-atrium' && object.userData.communalLegacyGarden) hide(object);
                if (t.id === 'armory' && object.userData.armoryCounterUpper) hide(object);
            });
            if (t.id === 'shielding-gate') {
                const oldGate = world.getObjectByName('shielding-gate-west');
                if (oldGate) hide(oldGate);
            }
            if (t.id === 'relay-racks') {
                const oldSpine = world.getObjectByName('relay-fixture-4');
                if (oldSpine) hide(oldSpine);
            }
            record?.('kitDressing',performance.now()-dressingStarted);
            const profile = INTERIOR_PROFILES[t.id], finishes = INTERIOR_WALL_FINISHES[t.id];
            root.traverse(o => {
                if (!(o instanceof T.Mesh) || Array.isArray(o.material) || !(o.material instanceof T.MeshStandardMaterial))
                    return;
                const m = o.material;
                if (finishes && m.name === 'e9-body')
                    m.color.setHex(finishes[0]);
                if (finishes && m.name === 'e9-ceramic')
                    m.color.setHex(finishes[1]);
                if (profile && m.name === 'e9-yellow' && !['crew-checkpoint', 'armory', 'freight-hold', 'breached-loading-bay', 'service-shaft-landing', 'infested-workshop', 'swarm-junction'].includes(t.id))
                    m.color.setHex(profile.trim);
                if (profile && m.name === 'e9-cyan') {
                    m.color.setHex(profile.key);
                    m.emissive.setHex(profile.key);
                    m.emissiveIntensity = 6;
                }
            });
            if (profile)
                for (const fixture of root.userData.lightFixtures as {
                    color: number;
                }[])
                    if (fixture.color === 0x65d8e6)
                        fixture.color = profile.key;
            setOriginalShipKitQuality(root,highQuality());
            world.add(root);
            owner.state = 'ready';
            onChanged();

        }
        finally {
            retire();
        }
    };
    // Transcoding and static batching can take several seconds on a busy host.
    // Only abandon the kit after a sustained stall or an explicit asset error.
    const deadline = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(Error('Original ship kit preparation timed out after 30 s')), 30_000); });
    const cancelled = new Promise<void>(resolve => controller.signal.addEventListener('abort', () => resolve(), { once: true }));
    owner.ready = Promise.race([work(), deadline, cancelled]).catch(error => {
        if (!active)
            return;
        owner.error = error;
        active = false;
        controller.abort();
        retire();
        if (root) {
            disposeModel(root);
            root = undefined;
        }
        restore();
        owner.state = 'fallback';
        console.error('Original ship interiors failed', error);
    }).finally(() => clearTimeout(timer));
    owner.readyPromise = owner.ready;
    return owner;
}
