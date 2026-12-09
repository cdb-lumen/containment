import * as T from 'three';

/**
 * AnimGraph: a small per-actor animation graph that replaces the old
 * "one current + one frozen previous action" player.
 *
 * - Layers are evaluated bottom-up once per {@link AnimGraph.resolve} call:
 *   `base` (always present, full body, override), then any number of named
 *   `override` layers (masked lerp toward the layer pose) and `additive`
 *   layers (masked delta on top, three.js additive conversion).
 * - Every layer owns a small blend stack of live sources. A source is a single
 *   clip or a phase-synced 2-clip blend ({@link AnimLayer.blend2}). Sources
 *   that are fading out keep advancing at their last observed rate.
 * - Source changes blend with `inertial` (default), `crossfade` or `snap`.
 *   Inertialization re-targets instantly and decays the pose offset (with the
 *   outgoing velocity) to zero along a C2 quintic, so A→B→A, re-triggers and
 *   abrupt layer weight steps never pop. Non-snap blends are at least
 *   {@link MIN_BLEND} seconds.
 * - Layer weights follow eased (smootherstep) envelopes. A zero-length weight
 *   step is legal: the graph absorbs it with an inertial blend.
 * - Zero per-frame allocation in steady state. Clip bindings, additive clip
 *   conversions and interpolants are created on first use of a clip only.
 *
 * Usage contract: during a frame, request each layer's pose with
 * {@link AnimLayer.play} / {@link AnimLayer.blend2} (a layer that is not
 * requested in a frame fades out with its `fadeOut`; the base layer holds and
 * keeps advancing), then call {@link AnimGraph.resolve} exactly once with the
 * frame dt. Bones are written after resolve; procedural post-passes (aim,
 * IK, foot lock) run after it and must restore their own offsets before the
 * next resolve only for bones whose clip value does not change (the graph,
 * like THREE.AnimationMixer, writes a property only when its value changes).
 */

/** Shortest non-snap blend in seconds. */
export const MIN_BLEND = .10;
/** Default transition length for source changes. */
export const DEFAULT_BLEND = .15;
/** Blend used to absorb zero-length layer weight steps. */
export const STEP_BLEND = .12;

/**
 * - `inertial`: switch instantly, then decay the displayed-pose offset (keeps
 *   outgoing velocity). Cheapest: only the new source is evaluated.
 * - `crossfade`: the outgoing source stays live (still advancing) under an
 *   eased weight ramp; up to 4 stacked sources per layer.
 * - `snap`: no blend (only for authored-continuous cuts and hidden actors).
 */
export type BlendMode = 'inertial' | 'crossfade' | 'snap';
export type LayerMode = 'override' | 'additive';

/** Per-property weights (0..1), built by {@link AnimGraph.mask}. */
export interface AnimMask {
    readonly weights: Float32Array;
}

export interface MaskSpec {
    /** Bone name(s) whose subtrees (inclusive) are in the mask with weight 1. */
    root?: string | readonly string[];
    /** Bone name(s) whose subtrees (inclusive) are removed again. */
    exclude?: string | readonly string[];
    /** Keep only `.quaternion` tracks of the subtree (positions/scales get 0). */
    rotationsOnly?: boolean;
    /** Explicit per-track weights by full track name, e.g. `{ 'hips.position': .35 }`. Applied last. */
    tracks?: Readonly<Record<string, number>>;
}

export interface LayerOptions {
    /** `override` (default) lerps masked bones toward the layer pose; `additive` adds clip deltas. */
    mode?: LayerMode;
    /** Restrict the layer to these properties. Default: every animated property. */
    mask?: AnimMask;
    /** Seconds for the layer weight to ease up to the requested weight (default .10, 0 = step). */
    fadeIn?: number;
    /** Opt in to a sub-100 ms attack for authored impact accents. */
    fastAttack?: boolean;
    /** Seconds for the layer weight to ease to 0 once it is no longer requested (default .15, 0 = step). */
    fadeOut?: number;
    /** Default transition seconds for source changes on this layer (default {@link DEFAULT_BLEND}). */
    blend?: number;
    /** Default transition mode on this layer (default `inertial`). */
    blendMode?: BlendMode;
    /**
     * Additive layers only. How a played clip becomes a delta:
     * `undefined` = relative to frame {@link LayerOptions.referenceFrame} of the same clip (default),
     * a clip name = relative to that clip's frame, `null` = clip already holds deltas.
     */
    reference?: string | null;
    /** Reference frame (at 60 fps) for the additive conversion. Default 0. */
    referenceFrame?: number;
    /** Insert below this existing layer instead of on top. */
    before?: string;
}

export interface PlayOptions {
    /** Transition seconds when the source changes (clamped to ≥ {@link MIN_BLEND} unless `snap`). */
    blend?: number;
    /** Transition mode when the source changes. Default: the layer's `blendMode`. */
    mode?: BlendMode;
    /** Phase wraps (cyclic clip). Used for wrap-aware rate inference and extrapolation. Default false. */
    loop?: boolean;
    /** Treat this request as a new source even if it is the same clip (re-trigger). */
    restart?: boolean;
    /** Target layer weight this frame (0..1, default 1). Eased by the layer envelope. Ignored on `base`. */
    weight?: number;
    /**
     * Normalized phase per second, used to keep the source advancing once it is
     * no longer requested (fading out / crossfading). Default: inferred from the
     * phases you pass on consecutive frames.
     */
    rate?: number;
}

type Flat = ArrayLike<number>;
/** THREE.PropertyBinding's untyped flat accessors. */
interface FlatBinding {
    getValue(target: Float32Array, offset: number): void;
    setValue(source: Float32Array, offset: number): void;
}
const slerpFlat = T.Quaternion.slerpFlat as unknown as (dst: Float32Array, dstOffset: number, a: Flat, ao: number, b: Flat, bo: number, t: number) => void;
const multiplyFlat = T.Quaternion.multiplyQuaternionsFlat as unknown as (dst: Float32Array, dstOffset: number, a: Flat, ao: number, b: Flat, bo: number) => void;
const enum Kind { Quaternion = 0, Vector = 1, Generic = 2 }
const MAX_ENTRIES = 4;
const EPS = 1e-6;

interface ClipBinding {
    readonly clip: T.AnimationClip;
    readonly duration: number;
    /** First and last keys match: a wrap from the end to the start is continuous. */
    readonly cyclic: boolean;
    readonly interps: readonly T.Interpolant[];
    readonly props: Int32Array;
}

const smoother = (x: number) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (x * 6 - 15) + 10);
const wrap01 = (x: number) => x - Math.floor(x);

// Additive conversions are immutable and shared by every pooled actor.
const additiveCache = new WeakMap<T.AnimationClip, Map<string, T.AnimationClip>>();
function additiveClip(clip: T.AnimationClip, reference: T.AnimationClip, frame: number): T.AnimationClip {
    let byRef = additiveCache.get(clip);
    if (!byRef) additiveCache.set(clip, byRef = new Map());
    const key = reference.uuid + '@' + frame;
    let delta = byRef.get(key);
    if (!delta) {
        delta = clip.clone();
        delta.name = clip.name + '-additive';
        T.AnimationUtils.makeClipAdditive(delta, frame, reference, 60);
        (delta as T.AnimationClip & { userData?: unknown }).userData = (clip as T.AnimationClip & { userData?: unknown }).userData;
        byRef.set(key, delta);
    }
    return delta;
}

/** One live source in a layer stack: a clip, or two clips at a shared normalized phase. */
class Entry {
    name = '';
    a: ClipBinding | null = null;
    b: ClipBinding | null = null;
    wB = 0;
    phase = 0;
    lastPhase = 0;
    rate = 0;
    explicitRate = false;
    loop = false;
    fed = false;
    fresh = true;
    fadeT = 0;
    fadeDur = 0;
    /** Eased fade-in progress of this entry over the ones below it. */
    e = 1;
    /** Effective stack weight, computed at resolve. */
    w = 1;
    set(name: string, a: ClipBinding, b: ClipBinding | null, wB: number, phase: number, loop: boolean, rate: number | undefined): void {
        this.name = name;
        this.a = a; this.b = b; this.wB = b ? wB : 0;
        this.phase = this.lastPhase = phase;
        this.loop = loop;
        this.explicitRate = rate !== undefined;
        this.rate = rate ?? 0;
        this.fed = true;
        this.fresh = true;
        this.fadeT = 0; this.fadeDur = 0; this.e = 1; this.w = 1;
    }
    copy(o: Entry): void {
        this.name = o.name; this.a = o.a; this.b = o.b; this.wB = o.wB; this.phase = o.phase; this.lastPhase = o.lastPhase;
        this.rate = o.rate; this.explicitRate = o.explicitRate; this.loop = o.loop; this.fed = o.fed; this.fresh = o.fresh;
        this.fadeT = o.fadeT; this.fadeDur = o.fadeDur; this.e = o.e; this.w = o.w;
    }
}

/** A named layer. Obtain with {@link AnimGraph.base} / {@link AnimGraph.addLayer} / {@link AnimGraph.layer}. */
export class AnimLayer {
    readonly mode: LayerMode;
    mask: AnimMask | undefined;
    fadeIn: number;
    fadeOut: number;
    defaultBlend: number;
    defaultMode: BlendMode;
    /** @internal */ readonly entries: Entry[] = [];
    /** @internal */ count = 0;
    /** @internal */ requested = false;
    /** @internal */ requestWeight = 1;
    private envFrom = 0;
    private envTo = 0;
    private envT = 0;
    private envDur = 0;
    /** Current eased layer weight (0..1). Base is always 1. */
    weight = 0;
    private readonly resolved = new Map<string, ClipBinding | null>();
    /** @internal */
    constructor(readonly name: string, private readonly graph: AnimGraph, options: LayerOptions, readonly isBase = false,
        private readonly reference: string | null | undefined = undefined, private readonly referenceFrame = 0) {
        this.mode = options.mode ?? 'override';
        this.mask = options.mask;
        this.fadeIn = options.fadeIn === 0 ? 0 : Math.max(options.fastAttack ? 0 : MIN_BLEND, options.fadeIn ?? .10);
        this.fadeOut = options.fadeOut === 0 ? 0 : Math.max(MIN_BLEND, options.fadeOut ?? .15);
        this.defaultBlend = options.blend ?? DEFAULT_BLEND;
        this.defaultMode = options.blendMode ?? 'inertial';
        for (let i = 0; i < MAX_ENTRIES; i++) this.entries.push(new Entry());
        if (isBase) this.weight = this.envFrom = this.envTo = 1;
    }
    /** Name of the top (most recent) source's primary clip, or undefined when the layer is empty. */
    get current(): string | undefined {
        return this.count ? this.entries[this.count - 1].name : undefined;
    }
    /** Normalized phase of the top source (0..1). */
    get phase(): number {
        return this.count ? this.entries[this.count - 1].phase : 0;
    }
    /** True while the layer contributes to the pose. */
    get active(): boolean {
        return this.count > 0 && this.weight > 0;
    }
    /**
     * Request a single clip at a normalized phase for this frame.
     * @returns false when the clip is unknown (the layer request is ignored).
     */
    play(name: string, phase: number, options?: PlayOptions): boolean {
        return this.blend2(name, null, 0, phase, options);
    }
    /**
     * Phase-synced 2-clip blendspace: samples `a` and `b` at the same normalized
     * `phase` (each at phase × its own duration) and mixes them with `weightB`
     * (0 = all `a`). Pass eased weights (e.g. smoothstep of the lane fraction).
     * Changing to a pair that shares a clip with the current pair is continuous
     * and never starts a transition, so lane-to-lane sweeps cost nothing.
     * If `b` is null or unknown, plays `a` alone.
     */
    blend2(a: string, b: string | null, weightB: number, phase: number, options?: PlayOptions): boolean {
        const A = this.bindingFor(a);
        if (!A) return false;
        const B = b === null || b === a ? null : this.bindingFor(b);
        const loop = options?.loop ?? false;
        const p = loop ? wrap01(phase) : T.MathUtils.clamp(phase, 0, 1);
        const wB = B ? T.MathUtils.clamp(weightB, 0, 1) : 0;
        this.requested = true;
        this.requestWeight = this.isBase ? 1 : T.MathUtils.clamp(options?.weight ?? 1, 0, 1);
        const top = this.count ? this.entries[this.count - 1] : undefined;
        if (top && !options?.restart && (top.a === A || top.b === A || (B && (top.a === B || top.b === B))) && !this.jumped(top, p, loop, A)) {
            // Same or overlapping source: continuous update, no transition.
            if (top.a !== A || top.b !== B) { top.name = a; top.a = A; top.b = B; }
            top.wB = wB;
            top.phase = p;
            top.loop = loop;
            if (options?.rate !== undefined) { top.rate = options.rate; top.explicitRate = true; }
            top.fed = true;
            return true;
        }
        const mode = options?.mode ?? this.defaultMode;
        const blend = mode === 'snap' ? 0 : Math.max(MIN_BLEND, options?.blend ?? this.defaultBlend);
        // A layer that is not contributing yet fades in through its own envelope.
        const silent = !this.isBase && (this.count === 0 || this.weight <= 0);
        if (silent || mode !== 'crossfade' || !top) {
            if (!silent && top && mode === 'inertial') this.graph.inertialize(blend);
            this.entries[0].set(a, A, B, wB, p, loop, options?.rate);
            this.count = 1;
            return true;
        }
        // Crossfade: push a live source on top of the stack.
        if (this.count === MAX_ENTRIES) {
            // Fold the oldest source away; the inertializer hides the change.
            for (let i = 1; i < MAX_ENTRIES; i++) this.entries[i - 1].copy(this.entries[i]);
            this.count--;
            this.entries[0].e = 1;
            this.graph.inertialize(MIN_BLEND);
        }
        const entry = this.entries[this.count++];
        entry.set(a, A, B, wB, p, loop, options?.rate);
        entry.fadeDur = blend;
        entry.e = blend > 0 ? 0 : 1;
        return true;
    }
    /**
     * A phase discontinuity on the same source counts as a re-trigger: one-shots
     * never run backwards; cyclic clips may wrap but not skip a quarter cycle.
     */
    private jumped(top: Entry, phase: number, loop: boolean, A: ClipBinding): boolean {
        let d = phase - top.phase;
        if (loop || top.loop || A.cyclic) {
            d -= Math.round(d);
            return Math.abs(d) > .25;
        }
        return d < -.1;
    }
    /** Drop every source immediately (no fade). The base layer then shows the rest pose. */
    clear(): void {
        this.count = 0;
        this.requested = false;
        if (!this.isBase) this.weight = this.envFrom = this.envTo = 0;
        this.envT = this.envDur = 0;
    }
    /** Prepare a source during actor setup so its first request does not allocate. */
    prepare(name: string): boolean { return this.bindingFor(name) !== null; }

    private bindingFor(name: string): ClipBinding | null {
        let binding = this.resolved.get(name);
        if (binding !== undefined) return binding;
        const clip = this.graph.clip(name);
        if (!clip) binding = null;
        else if (this.mode === 'additive' && this.reference !== null) {
            const ref = this.reference === undefined ? clip : this.graph.clip(this.reference);
            binding = ref ? this.graph.bind(additiveClip(clip, ref, this.referenceFrame)) : null;
        }
        else binding = this.graph.bind(clip);
        this.resolved.set(name, binding);
        return binding;
    }
    /** @internal Advance envelope, stack fades and source phases. */
    advance(dt: number, snap: boolean): void {
        // Envelope.
        if (!this.isBase) {
            const target = this.requested && this.count ? this.requestWeight : 0;
            if (target !== this.envTo) {
                const delta = Math.abs(target - this.weight);
                const dur = target > this.weight ? this.fadeIn : this.fadeOut;
                this.envFrom = this.weight;
                this.envTo = target;
                this.envT = 0;
                this.envDur = dur;
                // A stepped weight is absorbed by an inertial blend.
                if (dur <= 0 && !snap && delta > .02) this.graph.inertialize(STEP_BLEND);
            }
            if (snap || this.envDur <= 0) this.weight = this.envTo;
            else {
                this.envT = Math.min(this.envDur, this.envT + dt);
                this.weight = this.envFrom + (this.envTo - this.envFrom) * smoother(this.envT / this.envDur);
            }
            if (this.weight <= 0 && !this.requested) this.count = 0;
        }
        // Sources.
        for (let i = 0; i < this.count; i++) {
            const entry = this.entries[i];
            if (entry.fed) {
                if (!entry.fresh && !entry.explicitRate && dt > 0) {
                    let d = entry.phase - entry.lastPhase;
                    if (entry.loop) d -= Math.round(d);
                    entry.rate = d / dt;
                }
            } else if (dt > 0 && entry.rate !== 0) {
                const next = entry.phase + entry.rate * dt;
                entry.phase = entry.loop ? wrap01(next) : T.MathUtils.clamp(next, 0, 1);
            }
            entry.lastPhase = entry.phase;
            entry.fed = entry.fresh = false;
            if (i > 0) {
                if (snap || entry.fadeDur <= 0) entry.e = 1;
                else {
                    entry.fadeT = Math.min(entry.fadeDur, entry.fadeT + dt);
                    entry.e = smoother(entry.fadeT / entry.fadeDur);
                }
            }
        }
        // Collapse the stack below a fully faded-in source.
        for (let i = this.count - 1; i > 0; i--) {
            if (this.entries[i].e >= 1) {
                for (let j = i; j < this.count; j++) this.entries[j - i].copy(this.entries[j]);
                this.count -= i;
                this.entries[0].e = 1;
                break;
            }
        }
        // Stack weights: w_i = e_i · Π_{j>i}(1 − e_j).
        let above = 1;
        for (let i = this.count - 1; i >= 0; i--) {
            const entry = this.entries[i];
            const e = i === 0 ? 1 : entry.e;
            entry.w = e * above;
            above *= 1 - e;
        }
        this.requested = false;
    }
}

/**
 * Per-actor animation graph. See the module comment for semantics.
 *
 * @example Marine 8-lane run blendspace (phase from distance / stride):
 * ```ts
 * const rel = wrapAngle(travelAngle - aim);           // [0, 2π)
 * const f = rel / (Math.PI / 4), i0 = Math.floor(f) % 8, i1 = (i0 + 1) % 8;
 * const w = T.MathUtils.smoothstep(f - Math.floor(f), 0, 1);
 * gait = (gait + dt * speedMetres / strideMetres) % 1;
 * graph.base.blend2(`m10-run-${i0 * 45}`, `m10-run-${i1 * 45}`, w, gait, { loop: true });
 * ```
 */
export class AnimGraph {
    /** The full-body base layer (override, unmasked, always weight 1). */
    readonly base: AnimLayer;
    private readonly layers: AnimLayer[] = [];
    private readonly clipsByName = new Map<string, T.AnimationClip>();
    private readonly bindings = new Map<T.AnimationClip, ClipBinding>();
    // Property table.
    private readonly propIndex = new Map<string, number>();
    private readonly kind: number[] = [];
    private readonly offset: number[] = [];
    private readonly size: number[] = [];
    private readonly direct: Array<T.Vector3 | T.Quaternion | null> = [];
    private readonly generic: Array<FlatBinding | null> = [];
    private readonly propBone: number[] = [];
    private readonly nodeName: string[] = [];
    private readonly property: string[] = [];
    private readonly localBones: T.Bone[] = [];
    private readonly boneDirty: Uint8Array;
    private readonly propCount: number;
    // Pose buffers (flat, by property offset).
    private readonly rest: Float32Array;
    private readonly pose: Float32Array;
    private readonly out: Float32Array;
    private readonly outPrev: Float32Array;
    private readonly acc: Float32Array;
    private readonly accW: Float32Array;
    private readonly touched: Int32Array;
    private touchedCount = 0;
    // Inertialization state.
    private readonly inX0: Float32Array;
    private readonly inV0: Float32Array;
    private readonly inA0: Float32Array;
    private readonly inT1: Float32Array;
    private readonly inAxis: Float32Array;
    private inElapsed = 0;
    private inDuration = 0;
    private inActive = false;
    private pendingInertial = 0;
    private snapPending = false;
    private hasOut = false;
    private hasOutPrev = false;
    private lastDt = 0;
    private forceWrite = true;
    private readonly q = new Float32Array(8);

    /**
     * @param root Object the clip track names resolve against (the mixer root / asset root / skinned mesh).
     * @param clips Every clip this actor may play. All animated properties must appear here.
     * @param options.localMatrixRoot Bones under this node have `matrixAutoUpdate=false`; the graph
     *   composes their local matrices after writing (as the old player did).
     */
    constructor(readonly root: T.Object3D, clips: readonly T.AnimationClip[], options: { localMatrixRoot?: T.Object3D } = {}) {
        const nodes = new Map<string, T.Object3D>();
        root.traverse(node => { if (node.name && !nodes.has(node.name)) nodes.set(node.name, node); });
        const boneIndex = new Map<T.Object3D, number>();
        options.localMatrixRoot?.traverse(node => {
            if (node instanceof T.Bone) { boneIndex.set(node, this.localBones.length); this.localBones.push(node); }
        });
        this.boneDirty = new Uint8Array(this.localBones.length);
        let total = 0;
        for (const clip of clips) {
            if (!this.clipsByName.has(clip.name)) this.clipsByName.set(clip.name, clip);
            for (const track of clip.tracks) {
                if (this.propIndex.has(track.name)) continue;
                const parsed = T.PropertyBinding.parseTrackName(track.name);
                const node = parsed.objectName ? undefined : (nodes.get(parsed.nodeName) ?? T.PropertyBinding.findNode(root, parsed.nodeName) as T.Object3D | undefined);
                const name = parsed.propertyName;
                let kind: Kind, size: number, direct: T.Vector3 | T.Quaternion | null = null, generic: FlatBinding | null = null;
                if (node && parsed.propertyIndex === undefined && name === 'quaternion') { kind = Kind.Quaternion; size = 4; direct = node.quaternion; }
                else if (node && parsed.propertyIndex === undefined && (name === 'position' || name === 'scale')) { kind = Kind.Vector; size = 3; direct = node[name]; }
                else {
                    if (!parsed.objectName && !node) continue;
                    kind = Kind.Generic; size = track.getValueSize();
                    generic = T.PropertyBinding.create(root, track.name) as unknown as FlatBinding;
                }
                this.propIndex.set(track.name, this.kind.length);
                this.kind.push(kind); this.size.push(size); this.offset.push(total);
                this.direct.push(direct); this.generic.push(generic);
                this.propBone.push(node ? boneIndex.get(node) ?? -1 : -1);
                this.nodeName.push(parsed.nodeName); this.property.push(name);
                total += size;
            }
        }
        this.propCount = this.kind.length;
        this.rest = new Float32Array(total);
        this.pose = new Float32Array(total);
        this.out = new Float32Array(total);
        this.outPrev = new Float32Array(total);
        this.acc = new Float32Array(total);
        this.inAxis = new Float32Array(total);
        this.accW = new Float32Array(this.propCount);
        this.touched = new Int32Array(this.propCount);
        this.inX0 = new Float32Array(this.propCount);
        this.inV0 = new Float32Array(this.propCount);
        this.inA0 = new Float32Array(this.propCount);
        this.inT1 = new Float32Array(this.propCount);
        this.captureRest();
        this.base = new AnimLayer('base', this, {}, true);
        this.layers.push(this.base);
    }

    /** True when the graph knows at least one clip. */
    get available(): boolean { return this.clipsByName.size > 0; }
    /** Look up a clip by name. */
    clip(name: string): T.AnimationClip | undefined { return this.clipsByName.get(name); }
    has(name: string): boolean { return this.clipsByName.has(name); }
    /** Clip duration in seconds, 0 when missing. */
    duration(name: string): number { return this.clipsByName.get(name)?.duration ?? 0; }
    /** glTF extras of a clip (`clip.userData`), or undefined. */
    extras<E = Record<string, unknown>>(name: string): E | undefined {
        return (this.clipsByName.get(name) as (T.AnimationClip & { userData?: E }) | undefined)?.userData;
    }
    /**
     * Register an extra clip (e.g. a runtime-derived variant) under `clip.name`.
     * Tracks that target properties unknown at construction are ignored.
     */
    addClip(clip: T.AnimationClip): void { this.clipsByName.set(clip.name, clip); }

    /** Re-read the rest values (fill for properties no source animates) from the current bone state. */
    captureRest(): void {
        for (let p = 0; p < this.propCount; p++) this.readProp(p, this.rest, this.offset[p]);
        this.out.set(this.rest);
        this.forceWrite = true;
    }

    /**
     * Build a property mask. Example: upper body from the spine, plus a 35% pelvis bob:
     * `graph.mask({ root: 'spine', tracks: { 'hips.position': .35 } })`.
     */
    mask(spec: MaskSpec | string): AnimMask {
        const s: MaskSpec = typeof spec === 'string' ? { root: spec } : spec;
        const weights = new Float32Array(this.propCount);
        const collect = (names: string | readonly string[] | undefined) => {
            const set = new Set<string>();
            for (const name of typeof names === 'string' ? [names] : names ?? []) {
                const node = this.root.getObjectByName(name) ?? T.PropertyBinding.findNode(this.root, name) as T.Object3D | undefined;
                node?.traverse(child => set.add(child.name));
            }
            return set;
        };
        const include = collect(s.root), exclude = collect(s.exclude);
        for (let p = 0; p < this.propCount; p++) {
            const node = this.nodeName[p];
            if (include.has(node) && !exclude.has(node) && (!s.rotationsOnly || this.kind[p] === Kind.Quaternion)) weights[p] = 1;
        }
        if (s.tracks) for (const [track, weight] of Object.entries(s.tracks)) {
            const p = this.propIndex.get(track);
            if (p !== undefined) weights[p] = T.MathUtils.clamp(weight, 0, 1);
        }
        return { weights };
    }

    /** Add a named layer on top (or below `options.before`). Names are unique. */
    addLayer(name: string, options: LayerOptions = {}): AnimLayer {
        if (this.layer(name)) throw new Error(`AnimGraph layer '${name}' exists`);
        const layer = new AnimLayer(name, this, options, false, options.mode === 'additive' ? options.reference : undefined, options.referenceFrame ?? 0);
        const before = options.before === undefined ? -1 : this.layers.findIndex(l => l.name === options.before);
        if (before > 0) this.layers.splice(before, 0, layer);
        else this.layers.push(layer);
        return layer;
    }
    /** Find a layer by name. */
    layer(name: string): AnimLayer | undefined {
        for (let i = 0; i < this.layers.length; i++) if (this.layers[i].name === name) return this.layers[i];
        return undefined;
    }

    /**
     * Start (or restart) an inertial blend of the given length at the next
     * resolve: the displayed pose continues from where it was, with its velocity,
     * and settles onto the new raw pose. Calls in one frame merge (longest wins).
     * Use for runtime discontinuities, e.g. a windup entry or a mesh swap.
     */
    inertialize(seconds = DEFAULT_BLEND): void {
        this.pendingInertial = Math.max(this.pendingInertial, Math.max(MIN_BLEND, seconds));
    }
    /** Make the next resolve a hard cut: no inertia, all fades and stacks complete. */
    snap(): void { this.snapPending = true; }
    /** Seconds of inertial blend left (0 when settled). */
    get blending(): number { return this.inActive ? Math.max(0, this.inDuration - this.inElapsed) : 0; }

    /** Forget all sources, fades and history (pooled actor release). Bones are not touched. */
    reset(): void {
        for (const layer of this.layers) layer.clear();
        this.inActive = false;
        this.pendingInertial = 0;
        this.snapPending = false;
        this.hasOut = this.hasOutPrev = false;
        this.lastDt = 0;
        this.forceWrite = true;
    }

    /**
     * Write the rest values to every animated property now (pooled actor
     * release), and make the next resolve a hard cut.
     */
    restoreRest(): void {
        this.pose.set(this.rest);
        this.forceWrite = true;
        this.write(false);
        this.out.set(this.rest);
        this.hasOut = this.hasOutPrev = false;
    }

    /** @internal */
    bind(clip: T.AnimationClip): ClipBinding {
        let binding = this.bindings.get(clip);
        if (binding) return binding;
        const interps: T.Interpolant[] = [];
        const props: number[] = [];
        for (const track of clip.tracks) {
            const p = this.propIndex.get(track.name);
            if (p === undefined) continue;
            interps.push((track as T.KeyframeTrack & { createInterpolant(): T.Interpolant }).createInterpolant());
            props.push(p);
        }
        binding = { clip, duration: clip.duration, cyclic: isCyclic(clip), interps, props: Int32Array.from(props) };
        this.bindings.set(clip, binding);
        return binding;
    }

    /**
     * Evaluate every layer once, apply inertialization and write the bones.
     * Call exactly once per rendered frame with that frame's dt (0 is allowed
     * for pose queries; blends then do not progress).
     */
    resolve(dt: number): void {
        dt = dt > 0 && Number.isFinite(dt) ? Math.min(dt, .1) : 0;
        const snap = this.snapPending || !this.hasOut;
        const layers = this.layers;
        for (let i = 0; i < layers.length; i++) layers[i].advance(dt, snap);
        // Raw pose.
        this.pose.set(this.rest);
        for (let i = 0; i < layers.length; i++) {
            const layer = layers[i];
            if (layer.count === 0 || layer.weight <= 0) continue;
            if (layer.mode === 'additive') this.applyAdditive(layer);
            else this.applyOverride(layer);
        }
        // Inertialization.
        if (snap) { this.inActive = false; this.pendingInertial = 0; }
        else if (this.pendingInertial > 0) { this.startInertial(this.pendingInertial, dt); this.pendingInertial = 0; }
        else if (this.inActive) this.inElapsed += dt;
        if (this.inActive) {
            if (this.inElapsed >= this.inDuration) this.inActive = false;
            else this.applyInertial();
        }
        this.write();
        this.outPrev.set(this.out);
        this.hasOutPrev = this.hasOut;
        this.out.set(this.pose);
        this.hasOut = true;
        if (dt > 0) this.lastDt = dt;
        this.snapPending = false;
    }

    // ---- evaluation -------------------------------------------------------

    private beginAccumulate(): void {
        for (let i = 0; i < this.touchedCount; i++) this.accW[this.touched[i]] = 0;
        this.touchedCount = 0;
    }

    private accumulate(binding: ClipBinding, phase: number, weight: number, mask: Float32Array | undefined): void {
        if (weight <= EPS) return;
        const time = phase * binding.duration;
        const { interps, props } = binding;
        for (let i = 0; i < props.length; i++) {
            const p = props[i];
            if (mask && mask[p] <= 0) continue;
            const value = interps[i].evaluate(time) as ArrayLike<number>;
            const o = this.offset[p], n = this.size[p];
            const prior = this.accW[p];
            if (prior === 0) {
                this.touched[this.touchedCount++] = p;
                for (let k = 0; k < n; k++) this.acc[o + k] = value[k];
            } else {
                const t = weight / (prior + weight);
                if (this.kind[p] === Kind.Quaternion) slerpFlat(this.acc, o, this.acc, o, value, 0, t);
                else for (let k = 0; k < n; k++) this.acc[o + k] += (value[k] - this.acc[o + k]) * t;
            }
            this.accW[p] = prior + weight;
        }
    }

    private applyOverride(layer: AnimLayer): void {
        const mask = layer.mask?.weights;
        this.beginAccumulate();
        for (let i = 0; i < layer.count; i++) {
            const entry = layer.entries[i];
            if (entry.w <= EPS) continue;
            this.accumulate(entry.a!, entry.phase, entry.w * (1 - entry.wB), mask);
            if (entry.b) this.accumulate(entry.b, entry.phase, entry.w * entry.wB, mask);
        }
        const lw = layer.weight;
        for (let i = 0; i < this.touchedCount; i++) {
            const p = this.touched[i], o = this.offset[p], n = this.size[p];
            // Fill the uncovered remainder with the pose below (rest for base).
            const covered = Math.min(1, this.accW[p]);
            const w = lw * covered * (mask ? mask[p] : 1);
            if (w <= 0) continue;
            if (this.kind[p] === Kind.Quaternion) slerpFlat(this.pose, o, this.pose, o, this.acc, o, w);
            else for (let k = 0; k < n; k++) this.pose[o + k] += (this.acc[o + k] - this.pose[o + k]) * w;
        }
    }

    private applyAdditive(layer: AnimLayer): void {
        const mask = layer.mask?.weights;
        const q = this.q;
        for (let i = 0; i < layer.count; i++) {
            const entry = layer.entries[i];
            const base = entry.w * layer.weight;
            if (base <= EPS) continue;
            for (let c = 0; c < 2; c++) {
                const binding = c === 0 ? entry.a! : entry.b;
                if (!binding) continue;
                const cw = base * (c === 0 ? 1 - entry.wB : entry.wB);
                if (cw <= EPS) continue;
                const time = entry.phase * binding.duration;
                const { interps, props } = binding;
                for (let k = 0; k < props.length; k++) {
                    const p = props[k];
                    const w = mask ? cw * mask[p] : cw;
                    if (w <= 0) continue;
                    const value = interps[k].evaluate(time) as ArrayLike<number>;
                    const o = this.offset[p];
                    if (this.kind[p] === Kind.Quaternion) {
                        // pose = pose · slerp(identity, delta, w), as THREE.PropertyMixer does.
                        q[0] = 0; q[1] = 0; q[2] = 0; q[3] = 1;
                        q[4] = value[0]; q[5] = value[1]; q[6] = value[2]; q[7] = value[3];
                        slerpFlat(q, 0, q, 0, q, 4, w);
                        multiplyFlat(this.pose, o, this.pose, o, q, 0);
                    } else {
                        const n = this.size[p];
                        for (let j = 0; j < n; j++) this.pose[o + j] += value[j] * w;
                    }
                }
            }
        }
    }

    // ---- inertialization ---------------------------------------------------

    private startInertial(duration: number, dt: number): void {
        const out = this.out, prev = this.outPrev, pose = this.pose, axis = this.inAxis;
        const velDt = this.hasOutPrev && this.lastDt > 1e-4 ? this.lastDt : 0;
        let any = false;
        for (let p = 0; p < this.propCount; p++) {
            const o = this.offset[p];
            let x0 = 0, v0 = 0;
            if (this.kind[p] === Kind.Quaternion) {
                // offset = out · raw⁻¹ (pre-multiplied), as axis-angle.
                mulConj(out, o, pose, o);
                const sign = product[3] < 0 ? -1 : 1;
                const x = product[0] * sign, y = product[1] * sign, z = product[2] * sign, w = product[3] * sign;
                const s = Math.sqrt(Math.max(0, 1 - w * w));
                if (s > EPS) {
                    x0 = 2 * Math.atan2(s, w);
                    axis[o] = x / s; axis[o + 1] = y / s; axis[o + 2] = z / s;
                    if (velDt) {
                        mulConj(out, o, prev, o);
                        const vsign = product[3] < 0 ? -1 : 1;
                        const vx = product[0] * vsign, vy = product[1] * vsign, vz = product[2] * vsign, vw = product[3] * vsign;
                        const vs = Math.sqrt(Math.max(0, 1 - vw * vw));
                        if (vs > EPS) {
                            const angle = 2 * Math.atan2(vs, vw) / velDt;
                            v0 = (vx * axis[o] + vy * axis[o + 1] + vz * axis[o + 2]) / vs * angle;
                        }
                    }
                }
            } else {
                const n = this.size[p];
                let len = 0;
                for (let k = 0; k < n; k++) { const d = out[o + k] - pose[o + k]; len += d * d; }
                len = Math.sqrt(len);
                if (len > EPS) {
                    x0 = len;
                    for (let k = 0; k < n; k++) {
                        axis[o + k] = (out[o + k] - pose[o + k]) / len;
                        if (velDt) v0 += (out[o + k] - prev[o + k]) / velDt * axis[o + k];
                    }
                }
            }
            let t1 = duration;
            if (x0 > EPS) {
                any = true;
                // Bollo's clamps: limit drift away from the target; never overshoot it.
                v0 = Math.min(v0, x0 / t1);
                if (v0 < 0) t1 = Math.min(t1, -5 * x0 / v0);
            } else { x0 = 0; v0 = 0; }
            const a0 = t1 > EPS ? Math.max(0, (-8 * v0 * t1 - 20 * x0) / (t1 * t1)) : 0;
            this.inX0[p] = x0; this.inV0[p] = v0; this.inA0[p] = a0; this.inT1[p] = Math.max(t1, EPS);
        }
        this.inActive = any;
        this.inDuration = duration;
        // The displayed pose at this frame already continues by one step.
        this.inElapsed = dt;
    }

    private applyInertial(): void {
        const t = this.inElapsed, pose = this.pose, axis = this.inAxis, q = this.q;
        for (let p = 0; p < this.propCount; p++) {
            const x0 = this.inX0[p];
            if (x0 === 0) continue;
            const t1 = this.inT1[p];
            if (t >= t1) continue;
            const v0 = this.inV0[p], a0 = this.inA0[p];
            const t1_2 = t1 * t1, t1_3 = t1_2 * t1;
            const A = -(a0 * t1_2 + 6 * v0 * t1 + 12 * x0) / (2 * t1_3 * t1_2);
            const B = (3 * a0 * t1_2 + 16 * v0 * t1 + 30 * x0) / (2 * t1_3 * t1);
            const C = -(3 * a0 * t1_2 + 12 * v0 * t1 + 20 * x0) / (2 * t1_3);
            const t2 = t * t, t3 = t2 * t;
            const x = A * t3 * t2 + B * t3 * t + C * t3 + .5 * a0 * t2 + v0 * t + x0;
            const o = this.offset[p];
            if (this.kind[p] === Kind.Quaternion) {
                const h = .5 * x, s = Math.sin(h);
                q[0] = axis[o] * s; q[1] = axis[o + 1] * s; q[2] = axis[o + 2] * s; q[3] = Math.cos(h);
                multiplyFlat(pose, o, q, 0, pose, o);
            } else {
                const n = this.size[p];
                for (let k = 0; k < n; k++) pose[o + k] += axis[o + k] * x;
            }
        }
    }

    // ---- binding I/O --------------------------------------------------------

    private readProp(p: number, buffer: Float32Array, o: number): void {
        const direct = this.direct[p];
        if (direct instanceof T.Quaternion) { buffer[o] = direct.x; buffer[o + 1] = direct.y; buffer[o + 2] = direct.z; buffer[o + 3] = direct.w; }
        else if (direct) { buffer[o] = direct.x; buffer[o + 1] = direct.y; buffer[o + 2] = direct.z; }
        else this.generic[p]!.getValue(buffer, o);
    }

    private write(own = true): void {
        const pose = this.pose, out = this.out, force = this.forceWrite;
        for (let p = 0; p < this.propCount; p++) {
            const o = this.offset[p], n = this.size[p];
            if (!force) {
                let same = true;
                for (let k = 0; k < n; k++) if (pose[o + k] !== out[o + k]) { same = false; break; }
                if (same) continue;
            }
            const direct = this.direct[p];
            if (direct instanceof T.Quaternion) direct.set(pose[o], pose[o + 1], pose[o + 2], pose[o + 3]);
            else if (direct) direct.set(pose[o], pose[o + 1], pose[o + 2]);
            else this.generic[p]!.setValue(pose, o);
            const bone = this.propBone[p];
            if (bone >= 0) this.boneDirty[bone] = 1;
        }
        this.forceWrite = false;
        // Bones with manual local matrices: compose what changed; take ownership on first sight.
        for (let i = 0; i < this.localBones.length; i++) {
            const bone = this.localBones[i];
            if (bone.matrixAutoUpdate ? own : this.boneDirty[i] || bone.matrixWorldNeedsUpdate) {
                bone.matrixAutoUpdate = false;
                bone.updateMatrix();
            }
            this.boneDirty[i] = 0;
        }
    }
}

// a · conj(b) for flat quaternions, written to a shared scratch (no allocation).
const product = new Float64Array(4);
function mulConj(a: Float32Array, ao: number, b: Float32Array, bo: number): void {
    const ax = a[ao], ay = a[ao + 1], az = a[ao + 2], aw = a[ao + 3];
    const bx = -b[bo], by = -b[bo + 1], bz = -b[bo + 2], bw = b[bo + 3];
    product[0] = ax * bw + aw * bx + ay * bz - az * by;
    product[1] = ay * bw + aw * by + az * bx - ax * bz;
    product[2] = az * bw + aw * bz + ax * by - ay * bx;
    product[3] = aw * bw - ax * bx - ay * by - az * bz;
}

/** Every track's first key equals its last key (quaternions sign-insensitive). */
function isCyclic(clip: T.AnimationClip): boolean {
    for (const track of clip.tracks) {
        const n = track.getValueSize(), values = track.values, last = values.length - n;
        if (last <= 0) continue;
        if (n === 4 && track.name.endsWith('.quaternion')) {
            let dot = 0;
            for (let k = 0; k < 4; k++) dot += values[k] * values[last + k];
            if (Math.abs(dot) < 1 - 1e-4) return false;
        } else for (let k = 0; k < n; k++) if (Math.abs(values[k] - values[last + k]) > 2e-3) return false;
    }
    return true;
}
