import * as T from 'three';
import { AnimGraph, MIN_BLEND, type AnimLayer, type PlayOptions } from './AnimGraph';
import type { DeathCue } from '../DeathRagdolls';
/** Hit/death sides in the order `directionIndex` returns. */
export const DIRECTIONS = ['front', 'right', 'back', 'left'];
/** Terminal take per death cue, shared by marine and brood families. */
export const DEATHS: Record<DeathCue, string> = { none: 'm10-death-none', frost: 'm10-death-frost', burn: 'm10-death-burn', arc: 'm10-death-arc', acid: 'm10-death-acid' };
/** Quadrant (0 front, 1 right, 2 back, 3 left) of an impact direction relative to the facing. */
export const directionIndex = (direction: number, aim: number) => ((Math.round((direction - aim + Math.PI) / (Math.PI / 2)) % 4) + 4) % 4;
// All pooled copies of a caste bind the same immutable reaction tracks.
const reactionLayers = new WeakMap<T.AnimationClip,T.AnimationClip>();
function reactionLayer(clip: T.AnimationClip): T.AnimationClip {
    let layer = reactionLayers.get(clip);
    if (!layer) {
        layer = clip.clone();
        layer.name += '-reaction';
        const rifle = clip.name.startsWith('m10-hit-rifle-');
        const extras = (clip as T.AnimationClip & { userData?: { m10Additive?: boolean } }).userData;
        // Only the brood facade calls this helper. The marine graph binds its
        // own masked layers. Keep the paired pivot and compensation channels
        // on opted-in brood hits, leaving the legacy filter for older takes.
        const movingHit = clip.name.endsWith('-moving');
        const keepContactDeltas = clip.name.startsWith('m10-hit-') && extras?.m10Additive === true;
        layer.tracks = layer.tracks.filter(track =>
            (track.name.endsWith('.quaternion') && (!/^(?:ik|eye|antenna|finger|tongue)/i.test(track.name) || (movingHit && /^antenna/i.test(track.name))))
            || (keepContactDeltas && /\.(?:position|scale)$/.test(track.name))
            || (rifle && /^(?:chest|torso|body|bum|head|leg[0-5]_upper|arm_up[RL]|hand[RL]|upper_arm[RL])\.position$/.test(track.name)));
        T.AnimationUtils.makeClipAdditive(layer, 0, clip, 60);
        reactionLayers.set(clip, layer);
    }
    return layer;
}
// Upper-body action overlays (fire/reload/switch) as cached additive deltas.
const upperLayers = new WeakMap<T.AnimationClip, T.AnimationClip>();
function upperLayer(clip: T.AnimationClip, upperNames: ReadonlySet<string>): T.AnimationClip {
    let layer = upperLayers.get(clip);
    if (!layer) {
        layer = clip.clone();
        layer.name = clip.name + '-upper';
        // Blender optimizes constant channels independently per clip. An absent
        // reference translation would stay absolute in makeClipAdditive,
        // adding the rest offset again and separating the limb armor.
        // Moving fire also loads the pelvis and stock. The travel clip
        // retains both ankle controls throughout the shot.
        const firing = clip.name.startsWith('m10-fire-');
        layer.tracks = layer.tracks.filter(track =>
            (upperNames.has(T.PropertyBinding.parseTrackName(track.name).nodeName) && track.name.endsWith('.quaternion'))
            || ((firing || clip.name === 'm10-reload' || clip.name === 'm10-switch') && track.name === 'spine.quaternion')
            || (firing && (track.name === 'shoulderR.position' || track.name === 'hips.position')));
        T.AnimationUtils.makeClipAdditive(layer, 0, clip, 60);
        const hipTravel = layer.tracks.find(track => track.name === 'hips.position');
        if (hipTravel) {
            // A running leg already carries the gait's weight transfer.
            for (let i = 0; i < hipTravel.values.length; i++) hipTravel.values[i] *= .35;
        }
        upperLayers.set(clip, layer);
    }
    return layer;
}
// Weapon grips as additive deltas against the shotgun ready pose.
const gripLayers = new WeakMap<T.AnimationClip, T.AnimationClip>();
function gripLayer(clip: T.AnimationClip, ready: T.AnimationClip, upperNames: ReadonlySet<string>): T.AnimationClip {
    let layer = gripLayers.get(clip);
    if (!layer) {
        layer = clip.clone();
        layer.name = clip.name + '-grip';
        layer.tracks = layer.tracks.filter(track => upperNames.has(T.PropertyBinding.parseTrackName(track.name).nodeName) && track.name.endsWith('.quaternion'));
        T.AnimationUtils.makeClipAdditive(layer, 0, ready, 60);
        gripLayers.set(clip, layer);
    }
    return layer;
}
/**
 * Source-compatible facade over {@link AnimGraph} for the existing callers
 * (marine, brood families, Matron, brood pod).
 *
 * Every `sample`/`grip`/`overlay` request is sticky until replaced or
 * cleared, and each evaluation (one per `endBatch`, or per call outside a
 * batch) is a single {@link AnimGraph.resolve}. Clip changes, re-triggers
 * and layer on/off steps are inertialized from the displayed pose (with its
 * velocity) over max({@link MIN_BLEND}, 2 × fade) seconds, capped at .20 s,
 * so the old 9–35 ms linear cuts and frozen outgoing poses are gone.
 * `snapNext()` is the only hard cut.
 *
 * New runtimes can use {@link AuthoredMotionPlayer.graph} directly: add
 * layers with `graph.addLayer` and request them between `beginBatch()` and
 * `endBatch()` so they share the facade's single resolve.
 */
export class AuthoredMotionPlayer {
    /** The per-actor graph that owns evaluation. Layers: base, neutral, grip, upper (+ any added). */
    readonly graph: AnimGraph;
    readonly available: boolean;
    private readonly markers = new Map<string, number>();
    /** Source clip name → prepared additive overlay clip name. */
    private readonly overlays = new Map<string, string>();
    /** Weapon id → prepared additive grip clip name. */
    private readonly grips = new Map<string, string>();
    private readonly neutralLayer: AnimLayer;
    private readonly gripLayer: AnimLayer;
    private readonly upperLayer: AnimLayer;
    private readonly hasNeutral: boolean;
    private readonly options: PlayOptions = {};
    private baseName = '';
    private baseProgress = 0;
    private baseBlend = MIN_BLEND;
    private amplitude = 1;
    private upperName = '';
    private upperProgress = 0;
    private upperAmplitude = 1;
    private gripName = '';
    private pendingDt = 0;
    private batching = false;
    private pendingEvaluation = false;
    private deferredUpperClear = false;
    private upperRequested = false;
    private gripRequested = false;
    private immediate = false;
    private started = false;
    private restCaptured = false;
    constructor(private readonly mixer: T.AnimationMixer, clips: readonly T.AnimationClip[], root?: T.Object3D, localMatrixRoot?: T.Object3D, embeddedClips = false) {
        const upperNames = new Set<string>();
        root?.getObjectByName('ribs')?.traverse(node => upperNames.add(node.name));
        const ready = clips.find(clip => clip.name === 'm10-ready-shotgun');
        const registered: T.AnimationClip[] = [];
        const prepared: T.AnimationClip[] = [];
        for (const clip of clips)
            if (embeddedClips || clip.name.startsWith('m10-')) {
                registered.push(clip);
                const extras = (clip as T.AnimationClip & { userData?: { m10ImpactSeconds?: number } }).userData;
                if (extras?.m10ImpactSeconds !== undefined)
                    this.markers.set(clip.name, extras.m10ImpactSeconds / clip.duration);
                if (localMatrixRoot && (clip.name.startsWith('m10-hit-') || clip.name.startsWith('m10-overdrive-') || clip.name === 'm10-stagger')) {
                    const layer = reactionLayer(clip);
                    prepared.push(layer);
                    this.overlays.set(clip.name, layer.name);
                }
                if (upperNames.size && (clip.name === 'm10-reload' || clip.name === 'm10-switch' || clip.name.startsWith('m10-fire-'))) {
                    const layer = upperLayer(clip, upperNames);
                    prepared.push(layer);
                    this.overlays.set(clip.name, layer.name);
                }
            }
        if (ready)
            for (const clip of clips)
                if (clip.name.startsWith('m10-ready-') && clip !== ready) {
                    const layer = gripLayer(clip, ready, upperNames);
                    prepared.push(layer);
                    this.grips.set(clip.name.slice(10), layer.name);
                }
        this.graph = new AnimGraph(mixer.getRoot() as T.Object3D, registered, { localMatrixRoot });
        for (const clip of prepared) this.graph.addClip(clip);
        this.hasNeutral = this.graph.has('m10-idle');
        // Facade layers step their weights; the graph inertializes every step.
        this.neutralLayer = this.graph.addLayer('neutral', { mode: 'override', fadeIn: 0, fadeOut: 0 });
        this.gripLayer = this.graph.addLayer('grip', { mode: 'additive', reference: null, fadeIn: 0, fadeOut: 0, blend: .12 });
        this.upperLayer = this.graph.addLayer('upper', { mode: 'additive', reference: null, fadeIn: 0, fadeOut: 0, blend: .12 });
        for (const clip of registered) this.graph.base.prepare(clip.name);
        if (this.hasNeutral) this.neutralLayer.prepare('m10-idle');
        for (const name of this.grips.values()) this.gripLayer.prepare(name);
        for (const name of this.overlays.values()) this.upperLayer.prepare(name);
        this.available = registered.length > 0;
    }
    has(name: string): boolean {
        return this.graph.has(name);
    }
    impact(name: string): number {
        return this.markers.get(name) ?? .32 / .88;
    }
    isCurrent(name: string): boolean {
        return this.baseName === name;
    }
    duration(name: string): number {
        return this.graph.duration(name);
    }
    /** A base pose and its grip/action layers share one final binding pass. */
    beginBatch(): void {
        this.batching = true;
        this.deferredUpperClear = false;
    }
    endBatch(): void {
        if (this.deferredUpperClear) {
            if (!this.upperRequested && this.upperName) {
                this.upperName = '';
                this.pendingEvaluation = true;
            }
            if (!this.gripRequested && this.gripName) {
                this.gripName = '';
                this.pendingEvaluation = true;
            }
            this.deferredUpperClear = false;
        }
        this.batching = false;
        if (this.pendingEvaluation) {
            this.pendingEvaluation = false;
            this.evaluateNow();
        }
    }
    /** Resume a hidden actor at its current native phase, without a stale-pose fade. */
    snapNext(): void { this.immediate = true; }
    private evaluate(): void {
        if (this.batching) this.pendingEvaluation = true;
        else this.evaluateNow();
    }
    private evaluateNow(): void {
        if (!this.baseName) return;
        const graph = this.graph, options = this.options;
        if (this.immediate) {
            graph.snap();
            this.immediate = false;
        }
        options.blend = this.baseBlend;
        options.weight = 1;
        graph.base.play(this.baseName, this.baseProgress, options);
        options.blend = MIN_BLEND;
        if (this.hasNeutral && this.amplitude < 1) {
            options.weight = 1 - this.amplitude;
            this.neutralLayer.play('m10-idle', 0, options);
        }
        options.blend = .12;
        if (this.gripName) {
            options.weight = 1;
            this.gripLayer.play(this.gripName, 0, options);
        }
        if (this.upperName) {
            options.weight = this.upperAmplitude;
            this.upperLayer.play(this.upperName, this.upperProgress, options);
        }
        graph.resolve(this.pendingDt);
        this.pendingDt = 0;
        // Legacy readers (HeavyContacts) read the mixer action's clock.
        const clip = graph.clip(this.baseName);
        const action = clip && this.mixer.existingAction(clip);
        if (action) action.time = this.baseProgress * clip.duration;
    }
    sample(name: string, progress: number, dt: number, fade = .06, amplitude = 1): boolean {
        if (!this.graph.has(name))
            return false;
        if (!this.started) {
            // Retire any legacy mixer pose before the graph owns the bones.
            this.mixer.stopAllAction();
            if (!this.restCaptured) this.graph.captureRest();
            this.restCaptured = this.started = true;
        }
        this.baseName = name;
        this.baseProgress = T.MathUtils.clamp(progress, 0, 1);
        this.baseBlend = T.MathUtils.clamp(fade * 2, MIN_BLEND, .2);
        this.amplitude = amplitude;
        this.pendingDt = Math.max(this.pendingDt, dt);
        this.evaluate();
        return true;
    }
    clearUpper(): void {
        // The marine reselects its layers inside the existing pose batch.
        // Keep unchanged layers bound; retire only unrequested layers at flush.
        if (this.batching) {
            this.deferredUpperClear = true;
            this.upperRequested = this.gripRequested = false;
            return;
        }
        this.upperName = this.gripName = '';
    }
    grip(weapon: string): void {
        const name = this.grips.get(weapon);
        if (!name)
            return;
        this.gripRequested = true;
        this.gripName = name;
        this.evaluate();
    }
    overlay(name: string, progress: number, amplitude = 1): void {
        const prepared = this.overlays.get(name);
        if (!prepared)
            return;
        this.upperRequested = true;
        this.upperName = prepared;
        this.upperProgress = T.MathUtils.clamp(progress, 0, 1);
        this.upperAmplitude = amplitude;
        this.evaluate();
    }
    reset(): void {
        this.graph.reset();
        // Stopping the old mixer actions restored the bind pose; keep that.
        if (this.started) this.graph.restoreRest();
        this.baseName = this.upperName = this.gripName = '';
        this.baseProgress = this.upperProgress = this.pendingDt = 0;
        this.amplitude = this.upperAmplitude = 1;
        this.batching = this.pendingEvaluation = this.immediate = this.started = false;
        this.deferredUpperClear = this.upperRequested = this.gripRequested = false;
    }
}
