import { ABILITY_CATALOG } from '../../../src/game/abilities/catalog';
import {RETURN_PAD} from '../../../src/game/roguelike/stations';
import { observeWallBank } from './station-aim';
import { isStationCardId, stationCard, STATION_LINK_TUNING, STATION_CATALOG_EDITION } from '../../../src/game/roguelike/stations';
import { readyStationLinks, stationStock } from '../../../src/game/roguelike/divisions';
import { ICE_STITCH } from '../../../src/game/roguelike/stations';
import { iceStitchChecklist } from '../../../src/game/roguelike/divisions';
import {chooseHandlingForm,chooseModuleDecision} from './handlingTactics.mjs';
import type {HandlingId,HandlingForm,ModuleDecision} from '../../../src/game/roguelike/handlingVariants';
import {draftGroup, summarizeDrafts} from './draft-summary.mjs';
import { WEAPONS as weaponCatalog } from '../../../src/game/combat/catalog';
import {combatPresentationHoldSeconds} from '../../../src/game/observation/combatPresentationClock';
import {PresentationHold} from '../../../src/render/motion/PresentationHold';
import {ENEMIES} from '../../../src/game/enemies/catalog';
import {HudCombatFraming} from '../../../src/render/camera/HudCombatFraming';
import {RoomCombatFraming, type CameraPlan} from '../../../src/render/camera/RoomCombatFraming';
import {combatPointVisible} from '../../../src/game/observation/combatVisibility';
import * as economy from '../../../src/game/roguelike/economy';
import * as T from 'three';
import { DepthGame, type GameEffect, type GameInput } from '../../../src/DepthGame';
import { GameFeel } from '../../../src/ui/feel';
import { enemyShotRadius } from '../../../src/game/combat/enemyContact';
import { createBreacherPresentation } from '../../../src/render/abilities/breacher';
import { createCryoPresentation } from '../../../src/render/abilities/cryo';
import { createPyroPresentation } from '../../../src/render/abilities/pyro';
import { createArcPresentation } from '../../../src/render/abilities/arc';
import { createSystemPresentation } from '../../../src/render/abilities/system';
import { CameraRig } from '../../../src/render/camera/CameraRig';
import {COMBAT_VIEW_HEIGHT, aimLeadOffset, bossFocusOffset} from '../../../src/render/camera/CombatFraming';
import { canOccupyExpedition, canTraverseExpedition, hasClearExpeditionShot } from '../../../src/game/world/expeditionGeometry';
import { describeDraftBuild,modulePickOutcome } from './draft-build';
import {rankOf} from '../../../src/game/roguelike/divisions';
import type { RewardSourceId } from '../../../src/game/roguelike/divisions';
import { addMutation } from '../../../src/game/roguelike/builds';
import { handlingOf, isHandlingId, isSupportFormId, isHandlingForm, withHandling } from '../../../src/game/roguelike/handlingVariants';
import type { BuildState, MutationId } from '../../../src/game/roguelike/types';
import { applyOffer, changesPlay, grantsInstallBonus, isNewHandling } from '../../../src/game/roguelike/cacheDraft';
import { generateRun } from '../../../src/game/roguelike/run';
import type { RigId } from '../../../src/game/abilities/contract';
import {observeAbilityAims} from './ability-aim';
import { BOT_POLICY_VERSION, COVERED_RELAY_HEALTH_FRACTION, createDraftPolicy, draftReceipt, takeHazard, chooseRoute, chooseServicePurchase, chooseDetour, createHumanPolicy, distance } from './policy.mjs';
import {botFiringWaypoint,botPursuitLookAhead,botWaypoint, BOT_NAVIGATION_VERSION} from './bot-navigation';
import {applyNativeImmediateKey, recordNativeObservedEvent, nativeWarningHazards, nativeDiagnosticBurst} from './sim-native-emulation';
export const SIM_ACTOR_RADII=Object.fromEntries(Object.entries(ENEMIES).map(([id,enemy])=>[id,id==='queen'?92:enemy.radius]));
const TICK = 1000 / 60;
const {SERVICE_IDS, serviceCost,detourOffers} = economy;
const augmentUpgrades = Reflect.get(economy, 'availableAugmentUpgrades') as typeof economy.availableAugmentUpgrades | undefined;

const WIDTH = 1920, HEIGHT = 1080, VIEW = COMBAT_VIEW_HEIGHT;
const WEAPONS = ['pistol', 'rifle', 'shotgun', 'plasma', 'rocket'] as const;
/** CPU-only observer using the same framing, perspective projection and follow spring. */
export class CameraObserver {
    readonly camera = new T.PerspectiveCamera(28, WIDTH / HEIGHT, .1, 160);
    readonly rig = new CameraRig();
    readonly hud = new HudCombatFraming();
    readonly roomFraming = new RoomCombatFraming();
    private revision = -1;
    private presentationHold = new PresentationHold();
    private raycaster = new T.Raycaster();
    private point = new T.Vector3();
    private desired = new T.Vector3();
    private aimOffsetTarget = new T.Vector2();
    private bossOffsetTarget = new T.Vector2();
    private impulseOffset = new T.Vector2();
    private plan: CameraPlan = { x: 0, z: 0, zoom: 1, zoomFloor: 0, fresh: true, smallX: false, smallZ: false };
    private reconcile = (dx: number, dz: number) => this.rig.reconcileFocus(dx, dz);
    constructor(private readonly metrics:Record<string,{height:number}> = {}) {
        // Calibrated shipping HUD reservations at the runner's1920x1080 desktop viewport.
        this.hud.resize(WIDTH,HEIGHT);this.hud.setInsets({top:182,right:292,bottom:120,left:0});
        // Native title establishes this focus before the first room plan.
        this.rig.reset(22,14);
    }
    observeEffect(effect:GameEffect) {const seconds=combatPresentationHoldSeconds(effect);if(seconds)this.presentationHold.request(seconds,1,false);}
    private get queenHeight(){return this.metrics.queen?.height??4.5;}
    update(game: DepthGame, dt: number) {
        const bounds = game.geometry.bounds;
        if (this.revision !== game.roomRevision) {
            this.revision = game.roomRevision;
            this.presentationHold.reset();
            this.roomFraming.reset();
        }
        const rawDelta = game.status === 'paused' || game.status === 'reward' || game.status === 'route' ? 0 : Math.min(dt,.05);
        const delta = this.presentationHold.advance(rawDelta,1,false);
        const b = game.boss.snapshot, bossActive = b.active && !b.defeated;
        const p = game.player;
        const aimPoint = game.currentAimPoint;
        const aimDistance = aimPoint ? Math.hypot(aimPoint.x - p.x, aimPoint.y - p.y) / 32 : undefined;
        aimLeadOffset(p.angle, false, this.aimOffsetTarget, aimDistance);
        this.rig.updateAimOffset(delta, this.aimOffsetTarget.x, this.aimOffsetTarget.y, false);
        bossFocusOffset(p.x / 32, p.y / 32, b.x / 32, b.y / 32, bossActive, this.bossOffsetTarget);
        const aimWeight = bossActive ? .4 : 1;
        this.desired.set(p.x / 32 + this.rig.currentAimOffset.x * aimWeight + this.bossOffsetTarget.x, 0,
            p.y / 32 + this.rig.currentAimOffset.y * aimWeight + this.bossOffsetTarget.y);
        this.hud.selectContacts(p.x / 32, p.y / 32, p.angle, game.enemies.snapshot.enemies, 32, id => {
            const e = game.enemies.getSnapshot(id);
            return e ? (this.metrics[e.type]?.height ?? 3.2) * (e.elite ? 1.12 : 1) : 3.2;
        });
        if (bossActive) this.hud.selectPrimaryContact(-1, b.x / 32, b.y / 32, 3.4, this.queenHeight);
        this.roomFraming.plan(this.camera, VIEW, this.desired.x, this.desired.z, p.x / 32, p.y / 32, 2.05,
            bounds.width / 32, bounds.height / 32, game.geometry.boundary, this.hud.viewport, HEIGHT,
            bossActive, delta === 0, delta === 0 && game.elapsed === 0, this.plan);
        if (this.plan.fresh) this.rig.reset(this.plan.x, this.plan.z, this.plan.zoom);
        else this.rig.update(delta, this.plan.x, this.plan.z, 1, false, this.plan.zoom, this.plan.smallX, this.plan.smallZ);
        this.rig.applyClean(this.camera, this.rig.currentZoom, VIEW);
        this.rig.getImpulseOffset(1, this.impulseOffset);
        const punchScale = this.rig.getPunchScale(1);
        this.roomFraming.apply(this.camera, this.rig.focus, p.x / 32, p.y / 32, p.radius / 32, 2.05,
            bounds.width / 32, bounds.height / 32, this.hud.viewport, HEIGHT, delta, false, game.geometry.boundary,
            this.hud, 2.05, p.angle, undefined, this.reconcile, this.impulseOffset.x, this.impulseOffset.y,
            punchScale, this.plan.zoomFloor);
        this.hud.refreshFit(this.camera, this.point);
        return delta;
    }
    project(x: number, y: number, height = .65) { const p = this.point.set(x / 32, height, y / 32).project(this.camera); return { x: (p.x + 1) * WIDTH / 2, y: (1 - p.y) * HEIGHT / 2 }; }
    pointer(screen: {
        x: number;
        y: number;
    }, game: DepthGame, metrics: Record<string, {
        height: number;
    }>) {
        this.raycaster.setFromCamera(new T.Vector2(screen.x / WIDTH * 2 - 1, 1 - screen.y / HEIGHT * 2), this.camera);
        let nearest = Infinity, selected: {
            x: number;
            y: number;
        } | null = null;
        for (const t of game.targets()) {
            if (!hasClearExpeditionShot(game.geometry, game.player, t))
                continue;
            const enemy = t.id > 0 ? game.enemies.getSnapshot(t.id) : null;
            if (!enemy && t.id !== -1)
                continue;
            const family = enemy?.type ?? 'queen', radius = (enemy ? enemyShotRadius(enemy.type, enemy.elite) : t.radius) / 32;
            const height = (metrics[family]?.height ?? 1) * (enemy?.elite ? 1.12 : 1), center = new T.Vector3(t.x / 32, height * .5, t.y / 32), scale = new T.Vector3(radius, Math.max(.15, height * .48), radius);
            const ray = this.raycaster.ray.clone();
            ray.origin.sub(center).divide(scale);
            ray.direction.divide(scale).normalize();
            const contact = ray.intersectSphere(new T.Sphere(new T.Vector3(), 1), new T.Vector3());
            if (!contact)
                continue;
            const d = contact.multiply(scale).add(center).distanceToSquared(this.raycaster.ray.origin);
            if (d < nearest) {
                nearest = d;
                selected = { x: t.x, y: t.y };
            }
        }
        if (selected)
            return selected;
        const result = new T.Vector3();
        return this.raycaster.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), result) ? { x: result.x * 32, y: result.z * 32 } : null;
    }
    visible(x: number, y: number) {
        const p = this.point.set(x / 32, .6, y / 32).project(this.camera);
        return combatPointVisible(p,this.hud.viewport);
    }
}
export type SimOptions = {
    hazard?: 'never' | 'healthy' | 'always';
    rig: RigId | 'mixed';
    liaison?:'none'|'match';
    policy?: 'focused' | 'random' | 'ice-stitch' | 'flight-deck';
    seed: number;
    difficulty?: "story" | "standard" | "veteran";
    profile?: string;
    roomOrder?: 'direct'|'salvage'|'policy';
    rooms?: number;
    assisted?: boolean;
    legacy?: boolean;
    preset?: boolean;
    /** Diagnostic: `<boon>[:a|b]@<sector>[,…]` adds a card the run has not drafted, to measure it in isolation; an Amplifier
     *  may name its handling form (`ice-lance:b@3`), and naming a form for an owned Amplifier switches it to that form. */
    grant?: string;
    /** Diagnostic: every Amplifier the bot claims takes this handling form, for paired A against B cohorts. */
    forms?: 'a' | 'b';
    maxRoomSeconds?: number;
    trace?: boolean;
    readExchange?: boolean;
    recoveryGrilles?: ConstructorParameters<typeof DepthGame>[2];
    metrics?: Record<string, {
        height: number;
    }>;
};
export type SimReport = ReturnType<typeof runSimulation>;
/** Fight a complete earned campaign with the browser player's pure decision helpers. */
export function runSimulation(options: SimOptions) {
    const started = performance.now(), feel = new GameFeel(), camera = new CameraObserver(options.metrics??{});
    const human = createHumanPolicy(options.seed, options.profile ?? 'competent', options.readExchange);
    let game: DepthGame;
    const events: Array<GameEffect & {
        at: number;
    }> = [];
    const kit = new Proxy({ fx: { spawn: () => ({ seed: 0, live: true }) }, time: 0, low: false, reducedMotion: false, camera(weight = .12, angle?: number) { camera.rig.addTrauma(weight); if (weight > .2)
            camera.rig.punch(Math.min(.035, weight * .06), 220); if (angle !== undefined)
            camera.rig.kick(angle, weight * .1); }, anticipate(ms: number, amount = .012) { camera.rig.punch(amount, ms); } }, { get: (target, key) => key in target ? Reflect.get(target, key) : () => { } }) as any;
    const presentations = { breacher: createBreacherPresentation(kit), cryo: createCryoPresentation(kit), pyro: createPyroPresentation(kit), arc: createArcPresentation(kit) };
    const systemPresentation = createSystemPresentation(kit);
    const context = () => ({ dashing: game.abilities.dashing, critical: game.combat.snapshot.health <= 25, remaining: game.encounterRemaining });
    // Observers only: these counters never enter policy snapshots or game decisions.
    type FamilyPressure = {windups:number;strikes:number;contacts:number;hits:number;meleeHits:number;damage:number};
    const pressure = new Map<string, {hitsTaken:number;firstHitElapsed:number|null;hitTimes:number[];byFamily:Record<string,FamilyPressure>}>();
    let observedDamage = 0, lastFullHealthElapsed: number | null = null;
    const roomPressure = () => {
        let row = pressure.get(game.node.id);
        if (!row) {row = {hitsTaken:0,firstHitElapsed:null,hitTimes:[],byFamily:{}};pressure.set(game.node.id,row);}
        return row;
    };
    const familyPressure = (family:string) => {
        const row = roomPressure();
        return row.byFamily[family] ??= {windups:0,strikes:0,contacts:0,hits:0,meleeHits:0,damage:0};
    };
    const weaponUsage = Object.fromEntries(['pistol', 'rifle', 'shotgun', 'plasma', 'rocket'].map(id => [id, {
        shots: 0, equippedMs: 0, damage: 0, kills: 0, families: {} as Record<string, {damage: number; kills: number}>,
    }]));
    const weaponHits = {total:0, exposed:0};
    const featuredGuardians = new Set<number>();
    type OpeningShot = {id:string; target:number; markAtRelease?:number; recipients:number[]; readyAtRelease:boolean;
        targetDied?:true; flightOutcome?:'selected-hit'|'target-died-in-flight'|'intercepted'|'missed'; contacts:{id:number; mark:number|undefined; witness:boolean; ready:boolean; lethal:boolean; reason?:string}[]};
    const firingLinks = new Map<string,{target:number; recipients:number[]}>();
    const trackedShots = new Map<string, {link:string; shot:OpeningShot}[]>();
    let tapOpening = false;
    const trackedOpenings = ['ice-stitch', 'pilot-light', 'switchyard'] as const;
    const openingStats = (link:string) => (room.gunneryOpenings ??= {})[link] ??= {
        geometricSamples:0, availableSamples:0, windows:0, discharges:0, shotIds:[], paidDischarges:0, readyDischarges:0, readyPaidDischarges:0, selectedHits:0,
        selectedHitPaidDischarges:0, indicatedPaidDischarges:0, shots:[] as OpeningShot[],
    };
    const onEffect = (e: GameEffect) => {
        if(e.type==='sync-corpse') return;
        if(e.type==='corpse' && e.id!==undefined) for (const [id, observed] of trackedShots) {
            if (!game.bullets.some(bullet => bullet.request.mutationShotId === id)) continue;
            for (const {shot} of observed) if (shot.target===e.id &&
                !shot.contacts.some(contact=>contact.id===e.id)) shot.targetDied=true;
        }
        if(room&&e.flightDeckPayment)(room.flightDeckPayments??=[]).push(e.flightDeckPayment);
        if(room&&e.stationReceipt)(room.iceStitchReceipts??=[]).push(e.stationReceipt);
        if(room&&e.type==='corpse'&&e.id!==undefined&&featuredGuardians.has(e.id)){
            room.featuredKill={elapsed:game.elapsed,suit:game.stats.damageTaken};
        }
        if(room?.id==='transmission-chamber'&&e.ability?.transformation){
            room.transformedHits=(room.transformedHits??0)+1;
        }
        if(room&&e.type==='spitter-escort-arrived')room.spitterEscort={id:e.id,fired:false,intercepted:false};
        if(room?.spitterEscort&&e.id===room.spitterEscort.id){
            if(e.type==='enemy-attack')room.spitterEscort.fired=true;
            if(e.type==='corpse')room.spitterEscort.intercepted=!room.spitterEscort.fired;
        }
        if(room&&e.type==='recovery-grille-closed'){
            room.grilleClosures++;
            room.grilleEscortsCancelled+=e.grilleEscorts??0;
        }
        if(room&&room.depth>=2&&room.depth<=3&&e.type==='enemy-warning'){
            const opening=room.openingPressure??={fanWarnings:0,followUpWarnings:0};
            if(e.family===undefined&&e.radius===128)opening.fanWarnings++;
            if(e.family===undefined&&e.durationMs===80&&e.radius===32)opening.followUpWarnings++;
        }
        if(e.type==='hit'&&e.source==='weapon'&&(e.damage??0)>0){
            weaponHits.total++;
            if(e.exposedHit)weaponHits.exposed++;
        }
        if (e.type === 'shot' && e.weapon) weaponUsage[e.weapon].shots++;
        camera.observeEffect(e);
        recordNativeObservedEvent(events, e, game.elapsed);
        if (e.type === 'ability' && e.ability) {
            presentations[e.ability.rig].event(e.ability, e.x, e.y);
            systemPresentation.event(e.ability, e.x, e.y);
        }
        const before = feel.snapshot;
        feel.effect(e, context());
        const after = feel.snapshot;
        if (after.slowMotionMs > before.slowMotionMs) {
            camera.rig.addTrauma(.08);
            camera.rig.punch(.025, 420);
        }
        else if (after.hitStopMs > before.hitStopMs)
            camera.rig.punch(.008, 90);
        if (e.type === 'hurt') {
            const stats = game.stats, amount = stats.damageTaken - observedDamage;
            observedDamage = stats.damageTaken;
            if (amount > 0) {
                const receipt = stats.lastDamage, row = roomPressure();
                const family = familyPressure(receipt?.enemyFamily ?? receipt?.source ?? 'unknown');
                row.hitsTaken++;row.firstHitElapsed ??= game.elapsed;row.hitTimes.push(game.elapsed);family.hits++;family.damage += amount;
                if (receipt?.source === 'enemy-contact') family.meleeHits++;
                if (room?.id === 'manual-control-chamber') {
                    const grille = game.recoveryGrille;
                    const phase = game.encounter.beat !== 1 ? `beat-${game.encounter.beat}` :
                        grille?.state === 'waiting' ? grille.laneOccupied ? 'notch' : 'approach' : 'exchange-cleanup';
                    const breakdown = room.consoleDamage ??= {};
                    const key = `${phase}/${receipt?.enemyFamily ?? receipt?.source ?? 'unknown'}`;
                    breakdown[key] = (breakdown[key] ?? 0) + amount;
                }
            }
            camera.rig.addTrauma(.34);
            camera.rig.punch(.015, 180);
        }
        if (e.type === 'explosion' || e.type === 'boon' && (e.boon === 'blast' || e.boon === 'overload' && e.radius !== undefined)) {
            camera.rig.addTrauma(.32);
            camera.rig.punch(.035, 240);
        }
        if (e.type === 'shot')
            camera.rig.kick(e.angle ?? 0, e.weapon === 'shotgun' ? .08 : e.weapon === 'rocket' ? .12 : .025);
    };
    game = new DepthGame(onEffect, null, options.recoveryGrilles);
    game.observeWeaponDamage = (weapon, family, damage, lethal) => {
        const usage = weaponUsage[weapon];
        const target = usage.families[family] ??= {damage: 0, kills: 0};
        usage.damage += damage;
        target.damage += damage;
        usage.kills += Number(lethal);
        target.kills += Number(lethal);
    };
    // `--preset` is a comparison baseline: the preferred Division's full four-ability kit from room one, as before Division Protocol.
    game.newRun(options.seed, { difficulty: options.difficulty, liaison:options.liaison==='match'&&options.rig!=='mixed'?options.rig:undefined, shipConditions:!options.conditionsOff, ...(options.preset && options.rig !== 'mixed' ? { rig: options.rig } : {}) });

    if (options.legacy)
        game.newRun(options.seed, { version: 2, rig: options.rig === 'mixed' ? undefined : options.rig, difficulty: options.difficulty });
    const discharge = game.combat.fire.bind(game.combat);
    game.combat.fire = angle => {
        const live = firingLinks.size && game.combat.canDischarge ? game.gunneryView?.cues : undefined;
        const rounds = discharge(angle);
        if (room && rounds.length) for (const [link, selected] of firingLinks) {
            const row = openingStats(link);
            row.discharges++;
            const id = rounds[0].mutationShotId;
            if (!id) continue;
            const shot:OpeningShot = {id, ...selected, markAtRelease:game.spotterMarkId, readyAtRelease:!!live?.some(cue =>
                cue.link===link && cue.firingTarget===selected.target && cue.readiness==='fire-now'), contacts:[]};
            row.shotIds.push(id);
            row.shots.push(shot);
            const observed = trackedShots.get(id) ?? [];
            observed.push({link, shot});
            trackedShots.set(id, observed);
        }
        if (tapOpening && rounds.length) input = {...input, fire:false};
        return rounds;
    };
    // Observe the native contact before any station listener can consume the witness.
    const beforeContact = new WeakMap<object, {burning:boolean; thermal:boolean; liveSource:boolean}>();
    const stationWitness = game['stationWitness'].bind(game);
    game['stationWitness'] = (...args) => {
        const [bullet, target] = args;
        const witness = stationWitness(...args);
        const id = bullet.request.mutationShotId;
        if (id && trackedShots.get(id)?.some(entry => entry.link==='pilot-light')) {
            const mark = witness.mark;
            beforeContact.set(witness, {burning:game.mutations.statuses(target.id).burning,
                thermal:mark!==undefined && game.mutations.thermalWitness(mark),
                liveSource:mark!==undefined && game.targets().some(candidate=>candidate.id===mark && candidate.health>0)});
        }
        return witness;
    };
    const stationContact = game['stationContact'].bind(game);
    game['stationContact'] = (...args) => {
        const [bullet, target, result, , witness, muzzle] = args;
        const id = bullet.request.mutationShotId;
        if (id) for (const {link, shot} of trackedShots.get(id) ?? []) {
            const ready = game['stations']['ready'](link as typeof trackedOpenings[number], game.elapsed*1000);
            if (result.damage<=0) continue;
            const heat = beforeContact.get(witness);
            const native = game['stations'];
            const reason = link==='pilot-light' ?
                witness.mark!==shot.markAtRelease ? 'stale mark' :
                heat?.burning ? 'receiver burning at contact' :
                !heat?.liveSource ? 'source dead at contact' :
                !heat.thermal ? 'source burn lost by contact' :
                !ready ? 'mark or cooldown spent' :
                bullet.hitReceipt?.stationPrimaryId!==target.id || bullet.stationFirst ? 'not primary' :
                result.died ? 'lethal receiver' : 'range or occlusion'
                : link==='ice-stitch' ?
                    witness.mark!==shot.markAtRelease ? 'stale mark' :
                    !witness.chill ? 'chill lost by contact' :
                    !ready ? 'mark or cooldown spent' :
                    !result.died && native['swap']===bullet.hitReceipt?.swap ? 'fresh mark on swap' :
                    !native['iceLane'](target,muzzle,{targets:()=>game.targets(),visible:(a,b)=>hasClearExpeditionShot(game.geometry,a,b)})?.candidates.length ?
                        shot.recipients.some(id=>game.targets().some(candidate=>candidate.id===id && candidate.health>0)) ?
                            'recipient outside lane at contact' : 'recipient dead at contact'
                        : 'lane present at contact'
                : undefined;
            shot.contacts.push({id:target.id, mark:witness.mark, witness:link==='switchyard' ? witness.grid :
                link==='pilot-light' ? witness.burn : witness.chill, ready, lethal:result.died, reason});
        }
        stationContact(...args);
    };
    if (options.assisted) {
        const hurt = game.hurt.bind(game);
        game.hurt = (n, ...context) => hurt(n * .15, ...context);
    }
    const preferredDivision = options.rig === 'mixed' ? null : options.rig;
    const policy = options.policy ?? 'focused', draft = createDraftPolicy(policy, options.seed, preferredDivision);
    const report = { mode: 'sim-human-v1', difficulty: options.difficulty ?? 'standard', policyVersion: BOT_POLICY_VERSION, navigationVersion: BOT_NAVIGATION_VERSION, rig: options.rig, seed: options.seed, profile:human.profile, humanParameters:human.config, assisted: !!options.assisted, legacy: !!options.legacy,
        policy, preferredDivision, liaison:game.expedition.run.liaison??null, startingMode:options.legacy||options.preset&&options.rig!=='mixed'?'preset' as const:'draft' as const, drafts: [] as (ReturnType<typeof draftReceipt>&{form:HandlingForm|null;pickedExistingMove:boolean;offeredSupportHandling:boolean;offeredExistingMove:boolean;offeredHandling:boolean;amplifierHold:boolean;offeredModuleDecision:boolean;moduleDecision:ModuleDecision|null;moduleAmplifier:HandlingId|null;moduleSubjectClass:'support'|'amplifier'|null;moduleOutcome:ReturnType<typeof modulePickOutcome>|null})[], modulePicks:{level:0,keep:0,switch:0,adopt:0,exchange:0}, handlingPicks: [] as {card:HandlingId;form:HandlingForm;depth:number}[], kitFullDepth: null as number | null, finalBuild: null as ReturnType<typeof describeDraftBuild> | null,
        finalFitting: null as string|null, fittingOffered: null as string|null,
        servicePurchases: [] as {depth:number;id:string;augment?:string}[],
        granted: [] as {depth:number;id:string}[],
        fittingUnaffordable: [] as string[],
        combatPolicy: 'Shared seeded human policy; 100ms observations, rate-limited inputs, 60Hz GameFeel, real DepthGame actions; analytic camera observer.',
        limitations: ['No GPU, audio or DOM. Uses shared camera follow/framing/ability-event hooks, exact actor metrics and held-screen ray/torso selection; resource preparation and RAF synchronization are omitted. Matched browser validation remains required before using campaign outcomes as native-policy predictions.'],
        weaponUsage, weaponHits, rooms: [] as any[], outcome: 'running', finalReason: null as string | null, deathRoom: null as number | null, stats: null as any, damageByCard: {} as NonNullable<typeof game.stats.damageByCard>, suitByCard: {} as NonNullable<typeof game.stats.suitByCard>, final: null as any, wallSeconds: 0, trace: options.trace ? [] as any[] : undefined };
    let room: any, input: GameInput = { x: 0, y: 0, fire: false, angle: null, autoAim: false }, decisions = 0, hardest = -1;
    let stopEnemyObserver: (()=>void)|undefined;
    const observeRoomAttacks = () => {
        stopEnemyObserver?.();
        stopEnemyObserver = game.enemies.subscribe(event => {
            if (event.type === 'melee-warning') familyPressure(event.enemyType).windups++;
            else if (event.type === 'melee-strike') familyPressure(event.enemyType).strikes++;
            else if (event.type === 'contact-attack') familyPressure(event.enemyType).contacts++;
        });
    };
    let screen: {
        x: number;
        y: number;
    } | null = null;
    const recentDecisions: Array<Record<string, unknown>> = [];
    let progressSignature = '', lastProgressElapsed = 0;
    let committedToCover=false;
    function snapshot() {
        const clear = (x: number, y: number, from: {x: number; y: number} = game.player) => canTraverseExpedition(game.geometry, from, { x, y }, weaponCatalog[game.combat.snapshot.weaponId].projectileRadius);
        const enemies: any[] = game.enemies.snapshot.enemies.filter(e => e.health > 0).map(e => ({ ...e, reserveLeader:!!game.encounter.reserve&&e.priority,interceptionEscort:game.isCrossingEscort?.(e.id)??false,vulnerable:!game.isGuardianReserveEscort?.(e.id)&&!game.isShutterProtected(e.id), clear: clear(e.x, e.y), plasmaClear:canTraverseExpedition(game.geometry,game.player,e,weaponCatalog.plasma.projectileRadius), visible: camera.visible(e.x, e.y), screen:camera.project(e.x,e.y) }));
        for (const t of game.targets().filter(t => t.id < 0 && t.health > 0))
            enemies.push({ ...t, type: 'queen', clear: clear(t.x, t.y), visible: camera.visible(t.x, t.y), screen:camera.project(t.x,t.y), vulnerable: t.id !== -1 || game.boss.snapshot.vulnerable });
        const nearest = [...enemies].sort((a, b) => distance(a, game.player) - distance(b, game.player))[0];
        // Seek something the marine can hurt: an escort held at its hatch (or a shutter-protected spitter) must not
        // stand in for the guardian it protects when the bot looks for its next fight.
        const hittable = enemies.filter(e => e.vulnerable !== false);
        const nearestHittable = nearest?.vulnerable === false ? hittable.sort((a, b) => distance(a, game.player) - distance(b, game.player))[0] ?? nearest : nearest;
        const objective=game.siege;
    const suit=game.combat.snapshot;
    const suitFraction=(suit.health+suit.armor)/(suit.maxHealth+suit.maxArmor);
    const dashReady=game.abilities.snapshot.slots?.dash?.ready;
    const takeCover=committedToCover||suitFraction<COVERED_RELAY_HEALTH_FRACTION ||
      (!dashReady&&objective?.nearLaneWindup) ||
      (!!objective?.nearMeleePressure&&(suitFraction<.9||!dashReady));
    committedToCover=objective?.choosing===true&&!!takeCover;
    const bank=takeCover?objective?.farBank:objective?.nearBank;
    const siege=bank?{...objective!,...bank,coveredIntent:!!takeCover}:objective;
    const gate=game.floorControls.filter(p=>p.kind==='gate'&&Number.isFinite(p.threats)).sort((a,b)=>b.threats-a.threats)[0];
    const shutterBait=game.shutterBait;
    const objectiveGoal=gate??shutterBait??(siege&&siege.remainingMs>0?siege:null);
    const contact=enemies.length===1&&enemies[0].visible&&!enemies[0].clear?enemies[0]:null;
    const combatRecovery=!!contact&&!objectiveGoal&&game.elapsed-lastProgressElapsed>=2;
    const goal=objectiveGoal??nearestHittable;
    const waypoint=(combatRecovery&&contact?botFiringWaypoint(game,contact,point=>clear(contact.x,contact.y,point),point=>!game.abilities.blocksMovement(game.player,point,game.player.radius)):null)??(goal?botWaypoint(game, goal) ?? goal:null);
        for (const enemy of enemies) {
            const {burning,chilled,frozen,shocked}=game.boonStatuses(enemy.id);
            Object.assign(enemy,{burning,chilled,frozen,shocked});
        }
        const seeking = waypoint && !enemies.some(e => e.visible && e.clear && e.vulnerable !== false);
        const pursuitRecovery=!!seeking&&(combatRecovery||game.node.templateId==='overload-floor'&&game.elapsed-lastProgressElapsed>30||!!siege&&siege.remainingMs>0&&!enemies.length&&!game.encounterRemaining&&Math.hypot(game.player.x-siege.x,game.player.y-siege.y)>siege.radius&&game.elapsed-lastProgressElapsed>6);
        const lookAhead = seeking
            ? botPursuitLookAhead(game,waypoint,90,pursuitRecovery||!!siege?.choosing&&!enemies.length&&!game.encounterRemaining) : 90;
        const candidates = [];
        for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
            const len = Math.hypot(dx, dy) || 1, x = game.player.x + dx / len * lookAhead, y = game.player.y + dy / len * lookAhead;
            let legal = true;
            for (let i = 1; i <= 6; i++)
                if (!canOccupyExpedition(game.geometry, { x: game.player.x + (x - game.player.x) * i / 6, y: game.player.y + (y - game.player.y) * i / 6 }, game.player.radius))
                    legal = false;
            const blockedByFriendlyWall=legal&&game.abilities.blocksMovement(game.player,{x,y},game.player.radius);
            candidates.push({ x, y, dx, dy, legal:legal&&!blockedByFriendlyWall, blockedByFriendlyWall, waypoint, rangedSightlines:enemies.filter(e=>e.type==='spitter'&&e.visible&&clear(e.x,e.y,{x,y})).map(e=>e.id), clear: nearest ? clear(nearest.x, nearest.y, { x, y }) : false });
        }
        const exchange = game.manualExchange;
        const mark = (p: {x:number;y:number}) => {
            const screen = camera.project(p.x,p.y,.08);
            return camera.visible(p.x,p.y) ? {...p,screen,waypoint:canTraverseExpedition(game.geometry,game.player,p,game.player.radius)?p:botWaypoint(game,p)} : undefined;
        };
        const landing = exchange && mark(exchange.landing), endpoint = exchange && mark(exchange.target);
        const drawnExchange = exchange && {bait:mark(exchange.bait),landing,lane:landing&&endpoint?{from:landing,to:endpoint}:undefined};
        const telegraph = game.boss.snapshot.pendingTelegraph;
        const grille = game.recoveryGrille;
        const returnPoint=grille?.returnPosition??(grille?.returnRange===undefined&&!grille?.returnAisleSide?grille:{x:grille.x+Math.cos(grille.angle)*195,y:grille.y+Math.sin(grille.angle)*195});
        const charges=game.handlingCharges;
        const supportSite = game.supportSalvage;
        const seen=(p:{x:number;y:number})=>camera.visible(p.x,p.y);
        const bankAim=observeWallBank(game,enemies);
        return { bankAim:bankAim?{...bankAim,screen:camera.project(bankAim.x,bankAim.y)}:undefined,flightDeckSite:game.flightDeckSite,returnPadTuning:Object.fromEntries(RETURN_PAD.stats.map(({key,value})=>[key,value])),flightDeckDashDistance:(()=>{const id=game.abilities.snapshot.slots?.dash?.id,shape=id&&ABILITY_CATALOG[id].shape;return shape&&shape.kind==='dash'?shape.distance:undefined;})(),spotterMarkId:game.spotterMarkId,gunneryCues:game.gunneryView?.cues,iceStitchSetupCandidates:game.iceStitchSetupCandidates,stationLinkTuning:STATION_LINK_TUNING, iceStitchTuning:Object.fromEntries(ICE_STITCH.stats.map(s=>[s.key,s.value])), storyHoldGrace:game.storyHoldGrace, combatRecovery, pursuitRecovery, recoveryGrille:grille&&(camera.visible(grille.x,grille.y)||!!grille.returnPosition&&camera.visible(grille.returnPosition.x,grille.returnPosition.y))?{...grille,waypoint:options.readExchange&&returnPoint&&(grille.returnPosition||grille.returnRange!==undefined||grille.returnArcCosine!==undefined||grille.returnAisleSide)?(botWaypoint(game,returnPoint)??returnPoint):undefined}:undefined, drawnExchange, supportSites: supportSite && supportSite.remainingMs > 0 && seen(supportSite.at) ? [supportSite] : [], supportBreachEntry: game.supportBreachEntry, supportReturnMark: game.supportReturnMark, supportRiposteMarks: game.supportRiposteMarks, focusBreakMark: game.focusBreakMark, handlingTuning:game.handlingTuning, handlingCharges:{rodId:charges.rodId,orbs:charges.orbs.filter(seen),fuses:charges.fuses.filter(seen)}, build:game.expedition.build, elapsed:game.elapsed, drill:game.awakeningDrill, difficulty:game.difficulty, nodeId:game.node.id, node:game.node, resources:game.combat.getRunResources(), reloadingWeapons: Object.keys(game.combat.getRunResources().ammo).filter(id => game.combat.isWeaponReloading(id as import('../../../src/game/combat/types').WeaponId)), rig: game.abilities.snapshot.rig, plateLessonTarget:game.weaponLessonPrompt?.target?.id, gate,shutterBait,siege, player: { ...game.player, screen:camera.project(game.player.x,game.player.y) }, weaponRange:weaponCatalog[game.combat.snapshot.weaponId].projectileSpeed*2, combat: { ...game.combat.snapshot, weapon: game.combat.snapshot.weaponId }, enemies, candidates,
            clearDashLanding: (point:{x:number;y:number}) => canTraverseExpedition(game.geometry,game.player,point,game.player.radius)&&!game.abilities.blocksMovement(game.player,point,game.player.radius),
            clearWalk: (from:{x:number;y:number},to:{x:number;y:number}) => canTraverseExpedition(game.geometry,from,to,game.player.radius)&&!game.abilities.blocksMovement(from,to,game.player.radius),
            clearSight: (from:{x:number;y:number},to:{x:number;y:number}) => hasClearExpeditionShot(game.geometry,from,to),
            abilityAims: observeAbilityAims(game,enemies,point=>{
                const projected=camera.project(point.x,point.y,0);
                return camera.pointer({x:Math.max(4,Math.min(1916,projected.x)),y:Math.max(4,Math.min(1000,projected.y))},game,options.metrics??{});
            }), abilities: game.usableAbilities, conditionObservation:game.conditionObservation??null, hazards: [...(telegraph ? [{ x: telegraph.targetX, y: telegraph.targetY, radius: telegraph.radius, kind:'warning', visible:camera.visible(telegraph.targetX,telegraph.targetY) }] : []),
                ...game.pools.map(p=>({id:`pool:${p.id}`,x:p.x,y:p.y,radius:p.radius,kind:'pool',visible:camera.visible(p.x,p.y),warningRemainingMs:Math.max(0,p.warning)*1000})),
                ...game.bullets.filter(b => b.kind === 'hazard' && !b.preview).map(b => ({ id:`shot:${b.sourceX}:${b.sourceY}:${b.request.angle}`,x:b.x,y:b.y,radius:35,collisionRadius:b.request.radius,kind:'projectile',visible:camera.visible(b.x,b.y),vx:Math.cos(b.request.angle)*b.request.speed*game.abilities.hostileTimeScale,vy:Math.sin(b.request.angle)*b.request.speed*game.abilities.hostileTimeScale })),
                ...nativeWarningHazards(events.filter(e=>e.id===undefined||enemies.some(enemy=>enemy.id===e.id&&Math.hypot(enemy.x-e.x,enemy.y-e.y)<2)),game.elapsed,game.enemies.snapshot.enemies).map(h=>({...h,visible:camera.visible(h.x,h.y)}))] };
    }
    function advance(ms: number) {
        for (let remaining = ms; remaining > 1e-7;) {
            const dt = Math.min(TICK, remaining);
            feel.advance(dt, context(), step => {
                // A held screen pointer changes its world projection as the camera/player move.
                if (screen) {
                    const point = camera.pointer(screen, game, options.metrics ?? {});
                    if (point)
                        input = { ...input, aimPoint: point, angle: Math.atan2(point.y - game.player.y, point.x - game.player.x) };
                }
                const vitals=game.combat.mutationResources();
                if(vitals.health>=vitals.maxHealth)lastFullHealthElapsed=game.elapsed;
                if (room && game.status === 'playing') {
                    weaponUsage[vitals.weapon].equippedMs += step;
                    const encounter = game.encounter;
                    if (encounter.beat !== undefined && !(encounter.lullRemainingMs ?? 0)) {
                        const enemies = game.enemies.snapshot.enemies.filter(enemy => enemy.beat === encounter.beat);
                        const objectiveSatisfied = game.siege ? game.siege.remainingMs <= 0
                            : encounter.grammar === 'priority' && (encounter.canceledReinforcements ?? 0) > 0;
                        if (objectiveSatisfied || (!encounter.beatRemaining && enemies.length <= 3 && enemies.length > 0)) {
                            room.cleanupByBeat ??= {};
                            room.cleanupByBeat[encounter.beat] = (room.cleanupByBeat[encounter.beat] ?? 0) + step / 1000;
                        }
                    }
                }
                if(room?.id==='coolant-plant'||room?.id==='swarm-junction'){
                    for(const enemy of game.enemies.snapshot.enemies)
                        if(enemy.champion)featuredGuardians.add(enemy.id);
                }
                const before=game.flightDeckSite, paid=room?.flightDeckPayments?.length??0;
                game.update(step, input);
                const after=game.flightDeckSite;
                if(room&&before?.cue?.bright&&after?.serial===before.serial&&after.entries>before.entries){
                    room.brightPadEntries=(room.brightPadEntries??0)+1;
                    if(room.flightDeckPayments?.slice(paid).some((entry:{card:string})=>entry.card==='cold-crossing'))
                        room.brightPadPaid=(room.brightPadPaid??0)+1;
                }
                if (trackedShots.size) {
                    const airborne = new Set(game.bullets.map(bullet => bullet.request.mutationShotId));
                    for (const id of trackedShots.keys()) if (!airborne.has(id)) trackedShots.delete(id);
                }
            });
            kit.time += camera.update(game, dt / 1000);
            remaining -= dt;
        }
        camera.update(game, 0);
    }
    function finish(result: string) {
        if (!room)
            return;
        const stats = game.stats;
        Object.assign(room, { result, heldFlightDeck:game.expedition.build.stationCards?.filter(id=>id==='return-pad'||id==='cold-crossing')??[], meleeLockDelays:game.encounter.meleeLockDelays, cleanupSeconds: Object.values<number>(room.cleanupByBeat ?? {}).reduce((sum, value) => sum + value, 0), topDamageSources:game.roomDamage, seconds: game.elapsed - room.startedElapsed, damageTaken: stats.damageTaken - room.startStats.damageTaken,
            hitsTaken: pressure.get(game.node.id)?.hitsTaken ?? 0, firstHitElapsed:pressure.get(game.node.id)?.firstHitElapsed??null, timeToDeathFromFullHealth:result==='dead'&&lastFullHealthElapsed!==null?game.elapsed-lastFullHealthElapsed:null, timeToDeathFromFirstHit:result==='dead'&&pressure.get(game.node.id)?.firstHitElapsed!=null?game.elapsed-pressure.get(game.node.id)!.firstHitElapsed!:null, hitTimes:pressure.get(game.node.id)?.hitTimes??[], pressure: pressure.get(game.node.id)?.byFamily ?? {},
            protocolTriggers: Object.fromEntries(Object.entries(game.combat.protocolTriggers).map(([id,count])=>[id,count-(room.startProtocols[id]??0)])),
            damageByCard: stats.roomDamageByCard ?? {},
            suitByCard: stats.roomSuitByCard ?? {},
            damageDealt: Object.fromEntries(Object.entries(stats.damageDealt).map(([key, value]) => [key, value - room.startStats.damageDealt[key]])),
            abilityUses: Object.fromEntries(Object.entries(stats.abilityUses).map(([key, value]) => [key, value - room.startStats.abilityUses[key]])),
            overdrives: stats.overdrivesUsed - room.startStats.overdrivesUsed, endCredits: game.combat.snapshot.credits, endHealth: game.combat.snapshot.health, endArmor: game.combat.snapshot.armor });
        for(const [link, row] of Object.entries(room.gunneryOpenings ?? {}) as [string,ReturnType<typeof openingStats>][]) {
            const byId = new Map<string,NonNullable<GameEffect['stationReceipt']>>(
                (room.iceStitchReceipts ?? []).filter((receipt:NonNullable<GameEffect['stationReceipt']>) => receipt.link===link)
                    .map((receipt:NonNullable<GameEffect['stationReceipt']>)=>[receipt.shotId, receipt]));
            for (const shot of row.shots) {
                const payment = byId.get(shot.id);
                const hit = shot.contacts.some(contact=>contact.id===shot.target);
                shot.flightOutcome = hit ? 'selected-hit' : shot.targetDied ? 'target-died-in-flight' :
                    shot.contacts.length ? 'intercepted' : 'missed';
                row.paidDischarges += Number(!!payment);
                row.readyDischarges += Number(shot.readyAtRelease);
                row.readyPaidDischarges += Number(shot.readyAtRelease && !!payment);
                row.selectedHits += Number(hit);
                row.selectedHitPaidDischarges += Number(hit && !!payment);
                row.indicatedPaidDischarges += Number(!!payment?.recipients.some(id=>shot.recipients.includes(id)));
                trackedShots.delete(shot.id);
            }
        }
        if(room.featuredKill){
            room.postGuardianSeconds=game.elapsed-room.featuredKill.elapsed;
            room.postGuardianSuit=stats.damageTaken-room.featuredKill.suit;
        }
        featuredGuardians.clear();
        delete room.startStats;
        room = null;
    }
    // The bound is simulation decisions rather than wall time, preserving deterministic outcomes under load.
    while (decisions++ < 75000) {
        camera.update(game, 0);
        if (game.status === 'dead' || game.status === 'complete') {
            finish(game.status);
            report.outcome = game.status;
            report.deathRoom = game.status === 'dead' ? game.node.depth + 1 : null;
            break;
        }
        if (game.status !== 'playing') {
            if (game.status === 'reward' && ['medical', 'armory'].includes(game.node.kind) && game.expedition.run.completedNodeIds.includes(game.node.id) && !report.rooms.some(r => r.nodeId === game.node.id))
                report.rooms.push({ id: game.node.templateId, nodeId: game.node.id, depth: game.node.depth, nodeKind:game.node.kind, openingGrammar:game.encounter.grammar, holdout:!options.legacy&&[9,19].includes(game.node.depth), guardian:game.encounterGuardian, result: 'clear', autoClear: true, seconds: 0, damageTaken: 0, hitsTaken: 0, pressure: {}, damageByCard: {}, damageDealt: { weapon: 0, ability: 0, status: 0, boon: 0 }, abilityUses: { dash: 0, tactical: 0, power: 0, overdrive: 0 }, overdrives: 0, boons: [...game.expedition.build.mutations,...(game.expedition.build.stationCards??[])] });
            input = { x: 0, y: 0, fire: false, angle: null, autoAim: false };
            screen = null;
            if (game.status === 'reward') {
                for (const entry of (options.grant ?? '').split(',').filter(Boolean)) {
                    const [spec, sector] = entry.split('@') as [string, string];
                    if(isStationCardId(spec)){
                        const build=game.expedition.build;
                        if(game.node.depth+1<Number(sector)||build.stationCards?.includes(spec))continue;
                        try{
                            const next=applyOffer(build,{key:spec,station:spec,kind:'station',class:stationCard(spec)?.kind==='station-link'?'crosslink':'support',division:'logistics',slot:'passive',tier:0});
                            game.expedition=Object.freeze({...game.expedition,build:next});game.combat.setBuild(next);
                            report.granted.push({depth:game.node.depth,id:spec});
                        }catch{/* Retry when the producer is fitted. */}
                        continue;
                    }
                    const [id, form] = spec.split(':') as [MutationId, string | undefined];
                    const shaped = (build: BuildState) => isHandlingId(id) && isHandlingForm(form) ? withHandling(build, id, form) : build;
                    if (game.node.depth + 1 < Number(sector)) continue;
                    if (game.expedition.build.mutations.includes(id)) {
                        if (!isHandlingId(id) || !isHandlingForm(form) || handlingOf(game.expedition.build, id) === form) continue;
                        const switched = shaped(game.expedition.build);
                        game.expedition = Object.freeze({ ...game.expedition, build: switched });
                        game.combat.setBuild(switched);
                        continue;
                    }
                    // A card whose recipe the build does not meet yet is granted at the first later reward where it does.
                    let granted;
                    try { granted = shaped(addMutation(game.expedition.build, id)); } catch { continue; }
                    game.expedition = Object.freeze({ ...game.expedition, build: granted });
                    game.combat.setBuild(granted);
                    report.granted.push({ depth: game.node.depth, id });
                }
                const offers = game.rewardOffers, build = game.expedition.build, depth = game.node.depth;
                const run = game.expedition.run;
                const bonusKeys = run.version===3&&run.phase==='reward'&&!run.bonusDraft?offers.filter(offer=>grantsInstallBonus(build,offer,depth,run.swapped)).map(offer=>offer.key):[];
                const pursuesDeck=policy==='flight-deck'&&!build.stationCards?.includes('cold-crossing');
                const deckDoor=pursuesDeck?offers.filter(card=>!bonusKeys.includes(card.key)&&game.signalOptions(card.key).includes('flight-deck')):[];
                const stationOffer=offers.some(card=>card.key==='return-pad'||card.key==='cold-crossing');
                const step=game.cacheStep, promised=offers.filter(card=>card.key===step?.card);
                const choices=deckDoor.length&&!stationOffer?[...deckDoor,...promised.filter(card=>!deckDoor.includes(card))]:offers;
                const offer = draft.card(choices,bonusKeys,policy==='ice-stitch'||pursuesDeck?describeDraftBuild(build):undefined,step??undefined);
                const serviceAugment = (id: string) => id==='final-fitting'?game.finalFitting?.id:id==='rig-return'?game.returningRigAugments.filter(augment=>game.canPurchaseService('rig-return',augment)).at(-1):id==='upgrade'?augmentUpgrades?.(build).at(-1):undefined;
                const purchase = !offer && chooseServicePurchase(SERVICE_IDS.filter(id=>game.canPurchaseService(id,serviceAugment(id))),game.combat.snapshot,build,game.expedition.run);
                const fitting=game.finalFitting;
                if(fitting&&!fitting.installed)report.fittingOffered=fitting.id;
                const augment=purchase?serviceAugment(purchase):undefined;
                const alternatives=purchase==='final-fitting'?SERVICE_IDS.filter(id=>id!==purchase&&game.canPurchaseService(id,serviceAugment(id))):[];
                if (purchase && game.purchaseService(purchase,augment)) {
                    report.servicePurchases.push({depth,id:purchase,augment});
                    if(purchase==='final-fitting'){
                        report.finalFitting=augment??null;
                        report.fittingUnaffordable=alternatives.filter(id=>game.combat.snapshot.credits<serviceCost(id,depth));
                    }
                    continue;
                }
                const amplifier = offer && isNewHandling(offer, build);
                const form:HandlingForm|undefined = amplifier ? chooseHandlingForm(amplifier, build, options.seed, options.forms) : undefined;
                const handling = offer ? game.moduleHandling?.(offer.key) ?? null : null;
                const moduleDecision:ModuleDecision|undefined = handling && offer
                    ? chooseModuleDecision({...handling,depth,targetLevel:rankOf(build,offer.target!).level},build,options.seed,options.forms)
                    : undefined;
                const moduleOutcome = offer?.kind === 'overclock' ? modulePickOutcome(handling,moduleDecision) : null;
                if (moduleDecision && !game.holdRewardChoice(offer!.key,moduleDecision)) throw Error(`Module hold rejected: ${offer!.key}`);
                if (amplifier==='ricochet-rounds'&&form&&!game.holdRewardChoice(offer!.key,form))
                    throw Error('Wall Bank fit hold rejected');
                const recipe=draft.recipe?.(build);
                if(recipe && recipe!==game.expedition.run.recipePin) game.pinRecipe(recipe);
                const signals = game.signalOptions(offer?.key);
                const followUp = game.followUp(offer?.key);
                const signal = draft.signal(signals, {...describeDraftBuild(offer ? moduleOutcome==='exchange'&&handling
                    ? applyOffer(build,{...offer,key:handling.amplifier,kind:'boon',class:isSupportFormId(handling.amplifier)?'support':'amplifier',mutation:handling.amplifier,tier:0})
                    : amplifier==='ricochet-rounds'&&form?withHandling(applyOffer(build,offer),amplifier,form):applyOffer(build, offer) : build),followUp}) as RewardSourceId | undefined;
                const hazard = takeHazard(options.hazard,signal!==undefined&&game.hazardOptions(offer?.key).includes(signal),game.combat.snapshot);
                const hazardCacheKind = game.activeHazard;
                const hazardCacheReward = game.activeHazardReward;
                const hazardOffers = game.hazardOptions(offer?.key).flatMap(source=>{
                    const wager=game.hazardWager(source,offer?.key);
                    return wager?[{source,...wager}]:[];
                });
                const chosenWager=hazardOffers.find(wager=>wager.source===signal);
                const shop = ['healing','supplies'].includes(game.node.reward);
                const receipt = {followUp:followUp?{link:followUp.link,stage:followUp.stage,source:followUp.source,pinned:followUp.pinned}:null,cacheStep:step?{link:step.link,stage:step.stage,card:step.card??null}:null,returnPadReach:stationStock('flight-deck',build,depth,STATION_CATALOG_EDITION)==='return-pad',stationReach:readyStationLinks(build,depth,STATION_CATALOG_EDITION).map(link=>link.id),iceStitchReach:!build.stationCards?.includes(ICE_STITCH.id)&&iceStitchChecklist(build,depth,build.stationCards??[]).every(row=>row.met),pickedExistingMove:!!offer&&changesPlay(offer),offeredSupportHandling:offers.some(card=>{const id=isNewHandling(card,build);return !!id&&isSupportFormId(id);}),form:form??null,moduleDecision:moduleDecision??null,moduleAmplifier:handling?.amplifier??null,moduleSubjectClass:handling?(isSupportFormId(handling.amplifier)?'support' as const:'amplifier' as const):null,moduleOutcome,offeredModuleDecision:offers.some(card=>!!game.moduleHandling?.(card.key)),offeredExistingMove:offers.some(changesPlay),offeredHandling:offers.some(card=>isNewHandling(card,build)),amplifierHold:offers.some(card=>card.handlingHold),...draftReceipt(depth, shop&&!offer?game.node.reward:game.rewardSource ?? (run.phase==='starting-boon'?'starting':null), offers, offer?.key, signals, signal, !!run.bonusDraft),...(!offer&&!shop?{salvaged:true}:{}),...(hazard||hazardCacheKind?{hazard:true}:{}),...(hazardOffers.length?{hazardOffers}:{}),...(hazardCacheKind?{hazardCacheKind,hazardCacheReward}:{}),...(hazardCacheReward==='swift'?{hazardHealed:run.hazardPayout}:{}),...(hazardCacheReward==='misfire'?{hazardCredits:run.hazardPayout}:{}),...(run.bonusDraftReason?{bonusDraftReason:run.bonusDraftReason}:{}),...(hazard&&signal?{hazardTaken:true,hazardKind:chosenWager?.cost,hazardReward:chosenWager?.reward}:{})};
                if (offer) {
                    if (!game.chooseOffer(offer.key, signal,hazard,moduleDecision??form)) throw Error(`Offer rejected: ${offer.key}`);
                    if(moduleOutcome)report.modulePicks[moduleOutcome]++;
                    if(handling&&moduleOutcome!=='keep'&&(moduleDecision==='a'||moduleDecision==='b'))report.handlingPicks.push({card:handling.amplifier,form:moduleDecision,depth});
                    if (amplifier && form) report.handlingPicks.push({card:amplifier,form,depth});
                } else game.claimResources(null, signal,hazard);
                report.drafts.push(receipt);
                if (describeDraftBuild(game.expedition.build).full) report.kitFullDepth ??= depth;
            }
            else if (game.status === 'route') {
                const graph = generateRun(options.seed, game.expedition.run.version);
                if (game.node.templateId === 'manual-control-chamber')
                    game.authorizeDestruction();
                else {
                    const choices = graph.nodes.filter(n => game.node.next.includes(n.id));
                    const choice = chooseRoute(choices, game.combat.snapshot.health);
                    if (!choice)
                        throw Error('No earned route');
                    const augment=augmentUpgrades?.(game.expedition.build).at(-1);
                    const detour=detourOffers(game.expedition.run).length?chooseDetour(game.combat.snapshot,game.node.depth,['direct','salvage'].map(detour=>({detour,condition:game.conditionFor?.(choice.depth,detour==='salvage'),variant:game.openingName?.(choice.depth,detour==='salvage'),disabled:detour==='salvage'&&(game.node.depth===6&&game.combat.snapshot.credits<70||game.node.depth===10&&(!augment||game.combat.snapshot.credits<180))})),options.profile,game.expedition.run.runStructure?options.seed:undefined):undefined;
                    game.route(choice.id,augmentUpgrades&&game.node.depth===10&&(!augment||game.combat.snapshot.credits<180)?'direct':detour,augment);
                }
                feel.reset();
                for (const presentation of Object.values(presentations))
                    presentation.clear();
                systemPresentation.clear();
                camera.update(game, 0);
            }
            else
                throw Error(`Unexpected simulation screen ${game.status}`);
            continue;
        }
        if (!room) {
            observeRoomAttacks();
            if (report.rooms.filter(r => ['clear', 'complete'].includes(r.result)).length >= (options.rooms ?? 20)) {
                report.outcome = 'room-limit';
                break;
            }
            progressSignature = ''; lastProgressElapsed = game.elapsed;
            room = { hazardKind:game.activeHazard,hazardReward:game.activeHazardReward,id: game.node.templateId, nodeId: game.node.id, depth: game.node.depth, nodeKind:game.node.kind, openingGrammar:game.encounter.grammar, holdout:!options.legacy&&[9,19].includes(game.node.depth), guardian:game.encounterGuardian, variant:game.openingName?.(), condition:game.condition?.name, result: 'playing', grilleClosures:0, grilleEscortsCancelled:0, startedElapsed: game.elapsed, startStats: game.stats, startProtocols:{...game.combat.protocolTriggers},
                startCredits: game.combat.snapshot.credits, startHealth: game.combat.snapshot.health, startArmor: game.combat.snapshot.armor, boons: [...game.expedition.build.mutations,...(game.expedition.build.stationCards??[])] };
            report.rooms.push(room);
        }
        const statsBefore = game.stats, playerBefore = { ...game.player };
        const s = snapshot(), decision = human.decide(s), target = decision.target, move = decision.movement;
        firingLinks.clear();
        tapOpening = !!target?.gunneryOpening && !target.holdFire;
        for(const link of trackedOpenings) {
            if(!room.boons.includes(link)) continue;
            const cues = (s.gunneryCues ?? []).filter(cue=>cue.link===link);
            const baselineReady = !s.combat.reloading && s.combat.fireCooldownRemainingMs<=0 &&
                s.combat.swapRemainingMs<=0 && (s.combat.magazine>0 || game.abilities.overclocked && s.combat.weapon!=='rocket');
            const available = cues.filter(cue=>(cue.readiness ?? (baselineReady ? 'fire-now' : 'line-up'))==='fire-now');
            const row = openingStats(link);
            if(cues.length) row.geometricSamples++;
            if(available.length) {
                row.availableSamples++;
                if(!row.open) row.windows++;
            }
            row.open = !!available.length;
            const selected = available.filter(cue=>cue.firingTarget===target?.id);
            if(target && selected.length && !target.holdFire && decision.weapon===s.combat.weapon)
                firingLinks.set(link,{target:target.id,recipients:[...new Set(selected.flatMap(cue=>cue.recipients))]});
        }
        if (room.boons.includes('ice-stitch')) {
            const legal = s.gunneryCues?.find(c => c.link === 'ice-stitch');
            const stage = legal ? legal.iceLineUp ?? 'legal shot' : game.iceStitchSetupStage;
            (room.iceSetupStages ??= {})[stage] = (room.iceSetupStages[stage] ?? 0) + 1;
            if (legal && target?.id === legal.firingTarget)
                room.iceShotSelections = (room.iceShotSelections ?? 0) + 1;
        }
        const weapon = decision.weapon;
        if (s.combat.weapon !== weapon) game.switchWeapon(weapon);
        if (target) {
            const projected = target.screen ?? camera.project(target.x, target.y);
            screen = { x: Math.max(4, Math.min(1916, projected.x)), y: Math.max(4, Math.min(1000, projected.y)) };
        }
        const weaponScreen: {x:number;y:number}|null = screen;
        const readInput = (): GameInput => {
            const point = screen ? camera.pointer(screen, game, options.metrics ?? {}) : null;
            return {x: move.dx, y: move.dy / .81, fire: !!target && !target.holdFire, angle: point ? Math.atan2(point.y-game.player.y,point.x-game.player.x) : null, aimPoint: point, autoAim: false};
        };
        input = readInput();
        const actions = decision.actions;
        recentDecisions.push({elapsed: game.elapsed, nodeId: game.node.id, player: playerBefore,
            target: target ? {id: target.id, type: target.type, x: target.x, y: target.y, health: target.health, clear: target.clear, visible: target.visible} : null,
            movement: {...move}, input: {...input}, actions: [...actions], abilityAims: s.abilityAims, weapon,
            remaining: game.encounterRemaining, visibleClearTargets: s.enemies.filter(e => e.visible && e.clear && e.vulnerable !== false).length});
        if (recentDecisions.length > 20) recentDecisions.shift();
        // Mouse moves do not immediately change game facing. Only ability keydowns call read().
        for (const key of actions) {
            const slot = ({q: 'tactical', f: 'power', v: 'overdrive'} as const)[key];
            const aim = slot ? s.abilityAims[slot] : null;
            if (aim) {
                const projected = camera.project(aim.x, aim.y, 0);
                screen = {x: Math.max(4,Math.min(1916,projected.x)), y: Math.max(4,Math.min(1000,projected.y))};
            }
            applyNativeImmediateKey(game, key, readInput);
            if (aim && target) screen = weaponScreen;
        }
        if (target) screen = weaponScreen;
        input = readInput();
        report.trace?.push({ elapsed: game.elapsed, depth: game.node.depth, objective: game.encounterObjective, siege: game.siege, encounter: game.encounter, remaining: game.encounterRemaining, input: { ...input }, keys: actions, weapon, stats: statsBefore, player: playerBefore,
            suit: {health:s.combat.health,armor:s.combat.armor,medkits:s.combat.medkits},
            abilitySlots:s.abilities.slots,deployables:s.abilities.deployables,
            legalMoves:s.candidates.filter(candidate=>candidate.legal).map(({dx,dy})=>({dx,dy})),
            movesRejectedByFriendlyWall:s.candidates.filter(candidate=>candidate.blockedByFriendlyWall).map(({dx,dy})=>({dx,dy})),
            enemies: s.enemies.map(e => ({ id: e.id, type: e.type, x: e.x, y: e.y, health: e.health, clear: e.clear, visible: e.visible, meleePhase: e.meleePhase, meleeAngle:e.meleeAngle, meleeShape:e.meleeShape, meleeRemainingMs:e.meleeRemainingMs, pendingAttack: e.pendingAttack, chargeMs: e.chargeMs })), screen: { ...screen } });
        advance(decision.stepMs);
        tapOpening = false;
        firingLinks.clear();
        const progressStats = game.stats;
        const crossing=game.siege;
        if(crossing?.choosing&&!room.relayCrossing)room.relayCrossing={startDamage:progressStats.damageTaken,
          startHealth:game.combat.snapshot.health,startArmor:game.combat.snapshot.armor,
          dashReady:game.abilities.snapshot.slots?.dash?.ready,nearMeleePressure:crossing.nearMeleePressure};
        if(room.relayCrossing&&!room.relayCrossing.bank&&crossing?.selectedBank){
            room.relayCrossing.bank=crossing.selectedBank;
            room.relayCrossing.damageTaken=progressStats.damageTaken-room.relayCrossing.startDamage;
        }
        const signature = `${Math.ceil((game.siege?.remainingMs??0)/1000)}:${progressStats.kills.total}:${game.encounterRemaining}:${Math.round(Object.values(progressStats.damageDealt).reduce((a, b) => a + b, 0))}`;
        if (signature !== progressSignature) {progressSignature = signature; lastProgressElapsed = game.elapsed;}
        const diagnostic = nativeDiagnosticBurst(game,lastProgressElapsed,room.startedElapsed,options.maxRoomSeconds ?? 240,hardest,advance);
        hardest = diagnostic.hardest;
        if (diagnostic.reason) {
            report.finalReason = diagnostic.reason;
            finish('stalled'); report.outcome = 'stalled'; break;
        }
        if (game.status !== 'playing')
            finish(game.status === 'dead' ? 'dead' : game.status === 'complete' ? 'complete' : 'clear');
    }
    if (report.outcome === 'running')
        report.outcome = 'decision-limit';
    report.finalBuild = describeDraftBuild(game.expedition.build);
    // How often each Cross-link and Singular actually fired in combat (diagnostic, not a gate).
    (report as Record<string, unknown>).protocolTriggers = { ...game.combat.protocolTriggers };
    if (options.legacy && report.finalBuild.full) report.kitFullDepth ??= 0;
    report.stats = game.stats;
    report.damageByCard = game.stats.damageByCard ?? {};
    report.suitByCard = game.stats.suitByCard ?? {};
    const finalState = snapshot();
    report.final = {...finalState, node: {...game.node}, status: game.status, phase: game.expedition.run.phase,
        elapsed: game.elapsed, objective: game.encounterObjective, encounter: game.encounter, remaining: game.encounterRemaining, stats: game.stats, resources: game.combat.getRunResources(),
        reason: report.finalReason ?? report.outcome,
        noCombatProgressSeconds: game.elapsed - lastProgressElapsed,
        noCombatProgressOver45s: game.elapsed - lastProgressElapsed > 45,
        recentDecisions};
    report.wallSeconds = (performance.now() - started) / 1000;
    return report;
}
function median(values: number[]) { const a = values.filter(Number.isFinite).sort((a, b) => a - b), i = Math.floor(a.length / 2); return a.length ? a.length % 2 ? a[i] : (a[i - 1] + a[i]) / 2 : null; }
/** Preserve per-run and per-depth distributions for an explicitly selected cohort. */
export function summarizeSimulations(reports: ReturnType<typeof runSimulation>[]) {
    const rigs = [...new Set(reports.map(draftGroup))];
    const describe = (rs: typeof reports) => {
        const rooms = rs.flatMap(r => r.rooms), clears = rooms.filter(r => ['clear', 'complete'].includes(r.result));
        const histogram: Record<string, number> = {};
        for (const r of rs)
            if (r.deathRoom !== null)
                histogram[r.deathRoom] = (histogram[r.deathRoom] ?? 0) + 1;
        return { runs: rs.length, seeds: rs.map(r => r.seed), completed: rs.filter(r => r.outcome === 'complete').length, completionPct: rs.filter(r => r.outcome === 'complete').length / rs.length * 100,
            deaths: histogram, outcomes: Object.fromEntries([...new Set(rs.map(r => r.outcome))].map(outcome => [outcome, rs.filter(r => r.outcome === outcome).length])),
            medianTimeToDeathFromFirstHit:median(rooms.filter(r=>r.result==='dead').map(r=>r.timeToDeathFromFirstHit)),
            fullHealthDeathSeconds:rooms.filter(r=>r.result==='dead'&&Number.isFinite(r.timeToDeathFromFullHealth)).map(r=>r.timeToDeathFromFullHealth),
            medianRoomsPerOverdrive: median(rs.map(r => r.rooms.filter(room => ['clear', 'complete'].includes(room.result)).length / r.stats.overdrivesUsed)),
            medianRoomSeconds: median(clears.filter(r => ![9, 19].includes(r.depth) && !r.autoClear).map(r => r.seconds)),
            sources: Object.fromEntries(['weapon', 'ability', 'status', 'boon'].map(source => [source, rs.reduce((n, r) => n + r.stats.damageDealt[source], 0)])),
            byDepth: Array.from({ length: 20 }, (_, depth) => { const all = rooms.filter(r => r.depth === depth), done = all.filter(r => ['clear', 'complete'].includes(r.result)); return { room: depth + 1, entered: all.length, cleared: done.length, medianSeconds: median(done.map(r => r.seconds)), medianDamageTaken: median(all.map(r => r.damageTaken)), medianHitsTaken: median(all.map(r => r.hitsTaken)), hitHistogram:Object.fromEntries([...new Set(all.map(r=>r.hitsTaken))].sort((a,b)=>a-b).map(hits=>[hits,all.filter(r=>r.hitsTaken===hits).length])), medianOverdrives: median(all.map(r => r.overdrives)), maxOverdrives: Math.max(0, ...all.map(r => r.overdrives)) }; }),
            wallSeconds: rs.reduce((n, r) => n + r.wallSeconds, 0) };
    };
    return { total: {...describe(reports), draftBalance:summarizeDrafts(reports)}, groups: Object.fromEntries(rigs.map(rig => [rig, {...describe(reports.filter(r => draftGroup(r) === rig)), draftBalance:summarizeDrafts(reports.filter(r => draftGroup(r) === rig))}])) };
}
