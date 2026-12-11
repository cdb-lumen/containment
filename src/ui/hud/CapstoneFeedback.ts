import {stationMove} from '../stations/gunnery';
import {acknowledgeCombatLesson} from '../gameAdapter';
import { isStationId, stationSource, isStationLinkId, STATION_LINKS, RETURN_PAD, RETURN_ROUND_MOVES } from '../../game/roguelike/stations';
import type {DepthGame, GameEffect} from '../../DepthGame';
import {boonMeta, DIVISIONS, resonant} from '../../game/roguelike/divisions';
import {MUTATION_CATALOG} from '../../game/roguelike/mutationCatalog';
import type {BuildState} from '../../game/roguelike/types';
import type {DepthRenderer} from '../../render/DepthRenderer';
import {getViewportHeight, getViewportWidth, projectWorld, requestCapstoneCue, type ClosingLesson, type ScreenPoint} from '../gameAdapter';
import '../styles/capstone-bursts.css';
import {GLYPH_EXTENT, type CardGlyph} from './cardGlyphs';
import {invalidateHudLayout} from './layout';

type Capstone = NonNullable<GameEffect['protocol']>;
type Note = NonNullable<GameEffect['protocolNote']>;
/** What the player just did, in their words: shown once per capstone per run. */
const CAPSTONE_CAUSES: Partial<Record<Capstone,string>> = {
    'bank-warrant':'Wall Bank struck your sight mark',
    'pilot-light':'A mark burned by Thermal lit the next target',
    switchyard:'Your shot arced beside a mark shocked by Power Grid',
    'ice-stitch':'Your shot through a mark chilled by Cryogenics sent ice back toward you',
    'return-stroke':'You dashed away from a shocked enemy: a bolt ran back down your path',
    'deck-vise':'You placed your Power between two enemies',
    'frost-pocket':'Your dash landed beside a chilled enemy',
    'flash-vent':'You vented a reload through a burning enemy',
    icebreaker:'Your dash shattered a frozen enemy',
    backdraft:'Your dash pulled the fire into a blast',
    'jumper-cable':'Your dash carried the charge',
    'body-check':'Your dash launched an enemy caught off balance',
    'flashover':"A frozen enemy died: the pack caught fire",
    'cold-circuit':"Chilling a shocked enemy set off a cold snap",
    'avalanche':"Your launch sent an ice wave down the line",
    'live-fuse':"Fire jumped between shocked enemies",
    'comet-trail':"A burning launch left a trail of fire",
    'short-circuit':"A body slam shocked the pile",
    'thermal-shock':'Burn met chill: steam blast',
    superconductor:'Shock on a chilled enemy leapt onward',
    'brittle-impact':'A chilled enemy shattered on impact',
    'plasma-arc':'Shock on a burning enemy burst into plasma',
    'meteor-slam':'A burning enemy erupted on impact',
    'ground-fault':'A wall slam sent out lightning',
    'demolition-protocol':'Your wall slam planted a charge',
    'zero-kelvin':'A frozen enemy died or shattered: a freeze wave went out',
    firestorm:'Sustained burning called a fire pillar',
    'storm-network':'Your shock chained through the pack',
};
/** A capstone with two outcomes names the one that happened: the simulation says which. */
const NOTED: Partial<Record<Capstone,Partial<Record<Note,readonly [tag: string, cause: string]>>>> = {
    icebreaker:{frozen:['Frozen','Your dash froze a chilled enemy'],shattered:['Shattered','Your dash shattered a frozen enemy'],resisted:['Staggered','Your dash staggered an enemy too heavy to freeze']},
    'body-check':{resisted:['Staggered','Your dash staggered an enemy too heavy to launch']},
};
/** Each capstone pairs a short combat tag with a silhouette drawn at every trigger. */
type MarkShape = 'return-bolt'|'vise-jaws'| 'ice-teeth'|'vent-strokes'|'steam'|'bolt'|'shards'|'orb'|'fan'|'echo'|'in'|'out'|'pillar'|'network'|'flare'|'crystal'|'wave'|'sparks'|'streak'|'cross'|'split'|'crescent'|'clamp'|'ram';
const CAPSTONE_MARKS: Partial<Record<Capstone,readonly [tag: string, shape: MarkShape]>> = {
    'bank-warrant':['Banked target','wave'],
    'pilot-light':['Lit next target','flare'],
    switchyard:['Branched','split'],
    'return-round':['Returned','return-bolt'],
    'ice-stitch':['Iced behind shot','return-bolt'],
    'return-stroke':['Return bolt','return-bolt'],
    'deck-vise':['Vise closed','vise-jaws'],
    'frost-pocket':['Cold landing','ice-teeth'],
    'flash-vent':['Vented','vent-strokes'],
    icebreaker:['Shattered','split'],
    backdraft:['Backdraft','crescent'],
    'jumper-cable':['Charge carried','clamp'],
    'body-check':['Launched','ram'],
    'flashover':['Flashover','flare'],
    'cold-circuit':['Cold snap','crystal'],
    'avalanche':['Avalanche','wave'],
    'live-fuse':['Fire spread','sparks'],
    'comet-trail':['Comet trail','streak'],
    'short-circuit':['Short circuit','cross'],
    'thermal-shock':['Steam blast','steam'],
    superconductor:['Arc leap','bolt'],
    'brittle-impact':['Shatter','shards'],
    'plasma-arc':['Plasma burst','orb'],
    'meteor-slam':['Eruption','fan'],
    'ground-fault':['Ground fault','echo'],
    'demolition-protocol':['Charge planted','in'],
    'zero-kelvin':['Freeze wave','out'],
    firestorm:['Fire pillar','pillar'],
    'storm-network':['Chain','network'],
};
/** The first-use lesson can also live on Sector Clear when there is no combat HUD. */
export function closingProtocolLesson(event: GameEffect, build: BuildState): ClosingLesson | undefined {
    const id = event.protocol;
    if (!id) return;
    const station = id==='return-pad'?RETURN_PAD:STATION_LINKS.find(link => link.id === id);
    const name = station?.name ?? MUTATION_CATALOG[id as keyof typeof MUTATION_CATALOG]?.name;
    if (!name) return;
    const noted = event.protocolNote && NOTED[id]?.[event.protocolNote];
    const outcome = event.outcome ?? noted?.[0] ?? CAPSTONE_MARKS[id]?.[0];
    const action = id === 'return-round' ? RETURN_ROUND_MOVES[build.handlingVariants?.['piercing-rounds'] ?? 'original']
        : id === 'thermal-shock' ? 'Combine burn and chill on the same enemy'
        : station ? stationMove(station.id, build) : noted?.[1] ?? CAPSTONE_CAUSES[id];
    return {id, text: [name, outcome, action].filter(Boolean).join(' · ')};
}

/** Pool size, lifetime and the shortest gap between two marks of the same capstone, so a chain reads as one beat rather than a strobe. */
const BURSTS = 6, BURST_SECONDS = 1.1, BURST_GAP = .3;
/** A capstone's first mark of a run appears at full size and holds this long before the usual fade, so shape, tag and enemy are seen together. */
const FIRST_HOLD = .35, FULL_AT = .45;
/** The mark for the first payoff of a card picked this run holds long enough to read the card's name. */
const CARD_HOLD = .9;
/** First-payoff marks have a pool of their own, so no run of capstone triggers can take one before it is drawn. */
const CARD_MARKS = 6, TAG_ROW = 24;
/** A card the player already knows is named again, smaller and briefly, where it paid or did its job: a pool of three, one new name
 *  at most every half second, so repeats read as a beat each rather than a stream. */
const ECHOES = 3, ECHO_SECONDS = 1, ECHO_GAP = .5;
/** A name already on screen stays drawn until its point is this far past the edge, so a sub-pixel camera drift cannot flicker it. */
const EDGE_SLACK = 12;
/** Two first-payoff marks closer than this share one set of brackets and one silhouette, the older card's; each name row carries
 *  its own small silhouette, so every card in the stack keeps its shape. A stack holds until the points are a little further apart. */
const STACK = 36, UNSTACK = 44;
/** A stack's brackets belong to a mark still at least this opaque; the big silhouette moves over its first .4 s on screen. */
const OWNER_ALPHA = .5, GLYPH_SECONDS = .4;
/** A repeat's shape (its measured footprint, `GLYPH_EXTENT`) stays out of a first-payoff mark's bracket square (31 px from the point
 *  once settled, half as much again while it closes in), out of other repeats' shapes and off every name row, with a few pixels
 *  to spare; a capstone's point keeps it at least 40 px away, more for a shape wider than 14 px. */
const BRACKET_HALF = 31, CLEAR_MARGIN = 3, BURST_CLEAR = 40;
/** Room a pad receipt keeps above its name for its silhouette, and between itself and the bodies. */
const BESIDE_GLYPH = 48, BESIDE_GAP = 12;
const smooth = (from: number, to: number, value: number) => {const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t);};
/** `order` lays names out oldest first; `shift` is the row a name took relative to its own place, kept while it still fits.
 *  `span` is the life the eased progress is measured against; `optional` names (repeats) give way to the others. */
type Burst = {node: HTMLElement; tag: HTMLElement; half: number; life: number; hold: number; x: number; y: number; point: ScreenPoint;
    order: number; shift?: number; tagHeight?: number; tagX: number; tagY: number; below: number; span: number; optional?: boolean; shown?: boolean;
    /** A pad receipt names the bodies it acted on and is laid out beside them; `side` keeps the place it took while that stays clear. */
    bodies?: readonly number[]; side?: number;
    /** Opacity and eased progress drawn this frame, so a fading name can hand over what it owns and a repeat can keep clear of
     *  brackets at their current size. */
    alpha?: number; p?: number};
/** A first-payoff mark: the card it names, the room its point belongs to, whether the player has been shown it yet, and whether
 *  it has already moved to the marine because its own point left the view during the hold. */
type CardMark = Burst & {key: string; name: string; room: string; drawn: boolean; moved: boolean; glyph: HTMLElement; mini: HTMLElement; label: HTMLElement;
    /** Named at the marine: the mark stays on the live marine for the rest of its hold. `age` times the big silhouette's own motion. */
    follow: boolean; age: number};
/** `order` is taken when the payment arrives, so a name waiting for a free mark still lays out ahead of anything newer. */
type CardRequest = {key: string; name: string; outcome?: string; tint: string; x: number; y: number; room: string; order: number; shape: CardGlyph};
/** A repeat keeps what its admission took (the shared turn and its card's turn) so it can give both back if it is dropped before
 *  it ever paints at a visible opacity. */
type Echo = Burst & {key: string; glyph: HTMLElement; shape: CardGlyph; painted?: boolean; admittedAt?: number; lastBefore?: number; namedBefore?: number};
function color(node: HTMLElement, id: Capstone) {
    if(id==='return-pad'){
        const {color}=stationSource('flight-deck');
        for(const name of ['--division-a','--division-b','--mark-fill','--mark-accent'])node.style.setProperty(name,color);
        return;
    }
    if(isStationLinkId(id)){
        const [a,b] = STATION_LINKS.find(link=>link.id===id)!.sources.map(source =>
            isStationId(source) ? stationSource(source) : DIVISIONS[source]);
        node.style.setProperty('--division-a', a.color);
        node.style.setProperty('--division-b', b.color);
        // Shared glyphs (the return bolt) fill with the partner source and keep the station as the accent.
        node.style.setProperty('--mark-fill', b.color);
        node.style.setProperty('--mark-accent', a.color);
        return;
    }
    const {division, partner} = boonMeta(id);
    node.style.setProperty('--division-a', DIVISIONS[division].color);
    node.style.setProperty('--division-b', DIVISIONS[partner ?? division].color);
    node.style.setProperty('--mark-fill', DIVISIONS[division].color);
    node.style.setProperty('--mark-accent', DIVISIONS[partner ?? division].color);
}
function marker(name: string, text: string) {
    const node = document.createElement('span');
    node.tabIndex = 0;
    node.setAttribute('aria-label', name);
    node.dataset.label = name;
    node.textContent = text;
    return node;
}
export class CapstoneFeedback {
    private strip = document.createElement('div');
    private callout = document.createElement('div');
    private returnReadout = document.createElement('small');
    private returnReadoutLife = 0;
    private reading?: Capstone;
    private queue: [Capstone, Note?, string?][] = [];
    private chips = new Map<Capstone, HTMLElement>();
    private pulses = new Map<Capstone, number>();
    private life = 0;
    private key = '';
    private combat: DepthGame['combat'];
    private burstLayer = document.createElement('div');
    private bursts: Burst[] = [];
    private marks: CardMark[] = [];
    private echoes: Echo[] = [];
    private lastEcho = -Infinity;
    private echoCandidates: {key: string; name: string; outcome?: string; tint: string; x: number; y: number; shape: CardGlyph}[] = [];
    /** When each card was last named again, so simultaneous repeats take turns instead of the same card always winning. */
    private echoedAt = new Map<string, number>();
    private probe = {x: 0, y: 0, visible: false} as ScreenPoint;
    /** First payoffs waiting for a free mark: none is dropped, whatever the pool is doing. */
    private requests: CardRequest[] = [];
    private sequence = 0;
    /** Told when a new card's mark is first on screen: until then the card still owes its mark. */
    onCardShown?: (key: string) => void;
    private lastBurst = new Map<Capstone, number>();
    private clock = 0;
    constructor(host: HTMLElement, panel: HTMLElement, private game: DepthGame, private renderer?: DepthRenderer) {
        this.burstLayer.id = 'capstone-bursts';
        this.burstLayer.setAttribute('aria-hidden','true');
        for (let i = 0; i < BURSTS; i++) {
            const node = document.createElement('div'), tag = document.createElement('span');
            node.className = 'capstone-burst';
            node.hidden = true;
            node.append(document.createElement('i'), tag);
            this.burstLayer.append(node);
            this.bursts.push({node, tag, half: 0, life: 0, hold: 0, x: 0, y: 0, point: {x: 0, y: 0, visible: false} as ScreenPoint, order: 0, tagX: 0, tagY: 0, below: 52, span: BURST_SECONDS});
        }
        for (let i = 0; i < CARD_MARKS; i++) {
            const node = document.createElement('div'), tag = document.createElement('span');
            node.className = 'capstone-burst';
            node.dataset.shape = 'card';
            node.hidden = true;
            const glyph = document.createElement('b'), mini = document.createElement('b'), label = document.createElement('small');
            glyph.className = 'glyph';
            mini.className = 'glyph mini';
            label.className = 'label';
            tag.append(mini, label);
            node.append(document.createElement('i'), glyph, tag);
            this.burstLayer.append(node);
            this.marks.push({node, tag, half: 0, life: 0, hold: 0, x: 0, y: 0, point: {x: 0, y: 0, visible: false} as ScreenPoint, order: 0, tagX: 0, tagY: 0, below: 52, span: BURST_SECONDS, key: '', name: '', room: '', drawn: false, moved: false, glyph, mini, label, follow: false, age: 0});
        }
        for (let i = 0; i < ECHOES; i++) {
            const node = document.createElement('div'), tag = document.createElement('span');
            node.className = 'capstone-burst';
            node.dataset.shape = 'card-echo';
            node.hidden = true;
            const glyph = document.createElement('b');
            glyph.className = 'glyph';
            node.append(glyph, tag);
            this.burstLayer.append(node);
            this.echoes.push({node, tag, half: 0, life: 0, hold: 0, x: 0, y: 0, point: {x: 0, y: 0, visible: false} as ScreenPoint, order: 0, tagX: 0, tagY: 0, below: 30, span: ECHO_SECONDS, optional: true, key: '', glyph, shape: 'diamond'});
        }
        host.append(this.burstLayer);
        this.combat = game.combat;
        this.strip.id = 'capstone-strip';
        this.strip.setAttribute('aria-label', 'Capstones and active Resonance');
        this.strip.hidden = true;
        this.returnReadout.className = 'return-round-receipt';
        this.returnReadout.hidden = true;
        panel.append(this.strip);
        this.callout.id = 'capstone-callout';
        this.callout.setAttribute('role','status');
        this.callout.hidden = true;
        host.append(this.callout);
    }
    private checkRun() {
        if (this.combat === this.game.combat) return;
        this.combat = this.game.combat;
        this.queue.length = 0;
        this.reading = undefined;
        this.pulses.clear();
        this.clearBursts();
        this.lastEcho = -Infinity;
        this.echoedAt.clear();
        for (const chip of this.chips.values()) chip.style.removeProperty('--pulse');
        const returnChip = this.chips.get('return-round');
        if (returnChip) {
            returnChip.dataset.label = 'Return Round';
            returnChip.setAttribute('aria-label', 'Return Round');
        }
        this.life = this.returnReadoutLife = 0;
        this.returnReadout.hidden = true;
        this.callout.hidden = true;
        invalidateHudLayout();
    }
    sync(playing: boolean, key: string, build: BuildState) {
        this.checkRun();
        if (this.key !== key) {
            this.key = key;
            this.chips.clear();
            this.strip.replaceChildren();
            for (const mutation of [...build.mutations,...(build.stationCards??[])]) {
                if (mutation!=='return-pad' && !isStationLinkId(mutation) && !Object.hasOwn(CAPSTONE_CAUSES, mutation)) continue;
                const id = mutation as Capstone, name = (id==='return-pad'?RETURN_PAD.name:isStationLinkId(id)?STATION_LINKS.find(link=>link.id===id)!.name:MUTATION_CATALOG[id].name);
                const receipt = id === 'return-round' ? this.game.returnRoundOutcome : undefined;
                const chip = marker(receipt ? `${name} · ${receipt}` : name, name.split(/[- ]/).map(word => word[0]).slice(0,2).join('').toUpperCase());
                color(chip,id);
                this.chips.set(id,chip);
                this.strip.append(chip);
            }
            for (const division of Object.values(DIVISIONS)) {
                if (!resonant(build,division.id)) continue;
                const chip = marker(`${division.short} Resonance · 3/3`, '◆');
                chip.style.setProperty('--division-a', division.color);
                chip.style.setProperty('--division-b', division.color);
                this.strip.append(chip);
            }
            if (this.chips.has('return-round')) this.strip.append(this.returnReadout);
            invalidateHudLayout();
        }
        const stripHidden = !playing || !this.strip.childElementCount;
        const calloutHidden = !playing || !this.life;
        if (this.strip.hidden !== stripHidden || this.callout.hidden !== calloutHidden) invalidateHudLayout();
        this.strip.hidden = stripHidden;
        this.callout.hidden = calloutHidden;
        if (!playing) this.clearBursts(false);
    }
    /** Capstone marks and repeat names end with play; a first-payoff mark waits through a pause or a room change, unless the run itself ends. */
    private clearBursts(marks = true) {
        this.lastBurst.clear();
        // A repeat ended by a pause before it ever painted gives its turn back, as one dropped by layout does.
        for (const echo of this.echoes) if (echo.life > 0) this.drop(echo);
        for (const burst of [...this.bursts, ...this.echoes]) {burst.life = 0; burst.hold = 0; burst.shown = false; burst.node.hidden = true;}
        this.echoCandidates.length = 0;
        for (const mark of this.marks) {if (marks) {mark.life = 0; mark.hold = 0;} mark.shown = false; mark.node.hidden = true;}
        if (marks) this.requests.length = 0;
    }
    /** Marks the world position of a trigger with a Division-coloured ring and tag; presentation only. */
    private returnRoundMove() {
        return RETURN_ROUND_MOVES[this.game.expedition.build.handlingVariants?.['piercing-rounds'] ?? 'original'];
    }
    private burst(id: Capstone, x: number, y: number, first = false, note?: Note, angle?: number, outcome?: string) {
        if (!this.renderer || !Number.isFinite(x) || !Number.isFinite(y) || this.clock - (this.lastBurst.get(id) ?? -BURST_GAP) < BURST_GAP) return;
        this.lastBurst.set(id, this.clock);
        const burst = this.bursts.find(entry => entry.life <= 0) ?? this.bursts.reduce((oldest, entry) => entry.life < oldest.life ? entry : oldest);
        burst.life = first ? BURST_SECONDS * (1 - FULL_AT) : BURST_SECONDS; burst.hold = first ? FIRST_HOLD : 0; burst.x = x; burst.y = y;
        burst.order = ++this.sequence; burst.shift = undefined;
        color(burst.node, id);
        const [plain, shape] = CAPSTONE_MARKS[id] ?? ['Link paid', 'wave'], name = (id==='return-pad'?RETURN_PAD.name:isStationLinkId(id)?STATION_LINKS.find(link=>link.id===id)!.name:MUTATION_CATALOG[id].name), tag = outcome ?? (note && NOTED[id]?.[note]?.[0]) ?? plain;
        // The first mark also carries the card's name, so the player ties what they picked to the enemy it hit.
        burst.tag.textContent = first && tag.toLowerCase() !== name.toLowerCase() ? `${name} · ${outcome??tag.toLowerCase()}` : tag;
        const teach = first && (id === 'return-round'||id==='return-pad'||id==='cold-crossing');
        burst.node.toggleAttribute('data-teach-return', teach);
        if (teach) burst.tag.textContent += '\n' + (id==='return-round'?this.returnRoundMove():id==='return-pad'?'Walk back onto the dash start':'Chill pursuers, then walk onto the pad');
        burst.tagHeight = teach ? 62 : undefined;
        if (teach) burst.hold = CARD_HOLD;
        burst.node.dataset.shape = shape;
        burst.bodies = id==='return-pad'||id==='cold-crossing' ? this.game.deckReceiptBodies : undefined;
        burst.side = undefined;
        burst.node.toggleAttribute('data-beside', !!burst.bodies);
        if(angle!==undefined){
            const a=projectWorld(this.renderer,x,y,burst.point,.6);
            const b=projectWorld(this.renderer,x+Math.cos(angle)*50,y+Math.sin(angle)*50,this.probe,.6);
            burst.node.style.setProperty('--vent-angle',`${Math.atan2(b.y-a.y,b.x-a.x)}rad`);
        }else burst.node.style.removeProperty('--vent-angle');
        // Estimated from the text, so placing the tag never reads layout: bold 12px capitals with .12em tracking.
        burst.half = Math.max(...burst.tag.textContent.split('\n').map(text => text.length)) * (teach ? 6.5 : 4.5) + 9;
    }
    /** Asks for a mark where a card picked this run first paid off, with its name. Presentation only: the request waits until a
     *  mark is free and the mark until it can be drawn, and a later payment of the same card moves a mark not yet seen. */
    card(key: string, name: string, tint: string, x: number, y: number, shape: CardGlyph = 'diamond', outcome?: string) {
        this.checkRun();
        if (!this.renderer || !Number.isFinite(x) || !Number.isFinite(y)) return;
        const room = this.game.node.id;
        const waiting = this.requests.find(entry => entry.key === key) ?? this.marks.find(mark => mark.life > 0 && mark.key === key);
        if (waiting) {
            if (outcome) return; // Keep a concrete outcome anchored to the impact that earned it.
            if (!('drawn' in waiting) || !waiting.drawn) {waiting.x = x; waiting.y = y; waiting.room = room;}
            return;
        }
        this.requests.push({key, name, outcome, tint, x, y, room, order: ++this.sequence, shape});
    }
    /** Names a card the player already knows where it paid again or did its job: smaller and shorter than a first-payoff mark, with
     *  no brackets. Presentation only and optional: a repeat that cannot be shown at once (pool busy, too soon after the last one, the
     *  card already named on screen, or off screen) is dropped, never queued. */
    echo(key: string, name: string, tint: string, x: number, y: number, shape: CardGlyph = 'diamond', outcome?: string) {
        this.checkRun();
        if (!this.renderer || !Number.isFinite(x) || !Number.isFinite(y) || this.clock - this.lastEcho < ECHO_GAP) return;
        if (this.requests.some(entry => entry.key === key) || [...this.marks, ...this.echoes].some(entry => entry.life > 0 && entry.key === key)) return;
        if (!this.echoes.some(entry => entry.life <= 0) || !projectWorld(this.renderer, x, y, this.probe, .6, 0).visible) return;
        // Repeats arriving before the next frame compete; the latest point per card is kept.
        const waiting = this.echoCandidates.find(entry => entry.key === key);
        if (waiting) Object.assign(waiting, {x, y, outcome}); else this.echoCandidates.push({key, name, outcome, tint, x, y, shape});
    }
    private tickBursts(dt: number) {
        this.clock += dt;
        if (!this.renderer) {this.echoCandidates.length = 0; return;}
        const width = getViewportWidth(this.renderer), height = getViewportHeight(this.renderer), room = this.game.node.id;
        // Waiting first payoffs take free marks, oldest first; a mark is never taken from a name the player has not seen.
        for (const mark of this.marks) {
            if (!this.requests.length) break;
            if (mark.life > 0) continue;
            const next = this.requests.shift()!;
            mark.key = next.key; mark.name = next.name; mark.room = next.room; mark.x = next.x; mark.y = next.y;
            mark.life = BURST_SECONDS * (1 - FULL_AT); mark.hold = CARD_HOLD; mark.drawn = false; mark.moved = false; mark.shown = false;
            mark.follow = false; mark.age = 0;
            mark.glyph.dataset.glyph = next.shape; mark.mini.dataset.glyph = next.shape;
            delete mark.node.dataset.stacked;
            mark.order = next.order; mark.shift = undefined;
            mark.node.style.setProperty('--division-a', next.tint);
            mark.node.style.setProperty('--division-b', next.tint);
            mark.label.textContent = `New: ${next.name}${next.outcome ? ' · ' + next.outcome : ''}`;
            // The small silhouette before the name adds 19px to the row.
            mark.half = mark.label.textContent.length * 4.5 + 9 + 10;
        }
        const shown: Burst[] = [];
        for (const burst of this.bursts) {
            if (burst.life <= 0) continue;
            if (burst.hold > 0) burst.hold -= dt; else burst.life -= dt;
            const point = burst.life > 0 ? projectWorld(this.renderer, burst.x, burst.y, burst.point, .6) : undefined;
            if (!point?.visible) {burst.node.hidden = true; continue;}
            shown.push(burst);
        }
        const player = this.game.player;
        // A name already drawn keeps showing until its point is well past the edge; a new one needs its point inside the view.
        const project = (entry: Burst, inset: number) => projectWorld(this.renderer!, entry.x, entry.y, entry.point, .6, inset);
        for (const mark of this.marks) {
            if (mark.life <= 0) continue;
            if (mark.room !== room) {
                // A mark read in full belongs to its room. One never drawn, or cut off during its hold, is named at the marine in the
                // next room instead, with the time it had left.
                if (mark.drawn && mark.hold <= 0) {mark.life = 0; mark.shown = false; mark.node.hidden = true; continue;}
                mark.room = room; mark.shift = undefined; mark.moved = true; mark.follow = true;
            }
            // A name moved to the marine rides with the marine until its hold is over, so the camera cannot leave it behind.
            if (mark.follow && (!mark.drawn || mark.hold > 0)) {mark.x = player.x; mark.y = player.y;}
            // Marks test the real edge of the view, not the inset other labels keep: an impact at the very edge is still marked there.
            let point = project(mark, mark.shown ? -EDGE_SLACK : 0);
            // A first payoff that landed off screen is named at the marine, so it is still seen, and so is one whose point leaves the
            // view during its hold, once: after that the mark keeps its expiry wherever the camera goes, so it cannot hold a mark.
            if (!point.visible && (!mark.drawn || (mark.hold > 0 && !mark.moved))) {
                mark.x = player.x; mark.y = player.y; mark.shift = undefined; mark.follow = true;
                if (mark.drawn) mark.moved = true;
                point = project(mark, 0);
            }
            // The hold starts on the first frame the name is on screen, so it is always read in full.
            if (!mark.drawn) {
                if (!point.visible) {mark.node.hidden = true; continue;}
                mark.drawn = true; this.onCardShown?.(mark.key);
            } else {
                mark.age += dt;
                if (mark.hold > 0) {
                    if (mark.shown && (mark.hold -= dt) <= 0) acknowledgeCombatLesson(this.game, mark.key);
                } else mark.life -= dt;
            }
            if (mark.life <= 0 || !point.visible) {mark.shown = false; mark.node.hidden = true; continue;}
            shown.push(mark);
        }
        for (const echo of this.echoes) {
            if (echo.life <= 0) continue;
            echo.life -= dt;
            const point = echo.life > 0 ? project(echo, echo.shown ? -EDGE_SLACK : 0) : undefined;
            // A repeat that leaves the view is over: it never comes back on a later frame.
            if (!point?.visible) {this.drop(echo); continue;}
            shown.push(echo);
        }
        shown.sort((a, b) => Number(!!a.optional) - Number(!!b.optional) || a.order - b.order);
        const placed: Burst[] = [];
        for (const entry of shown) if (!this.place(entry, placed, width, height)) this.drop(entry);
        this.handOver(placed);
        this.admitEcho(placed, width, height);
    }
    /** Every name on screen gets a row of its own: capstone and first-payoff names first, oldest first, then repeats, which give way.
     *  A name keeps the row it took while that row still fits; otherwise it takes the first free row below its place, or above it near
     *  the bottom of the view. Returns false, drawing nothing, for a repeat that cannot be placed clear of the others. */
    private place(entry: Burst, placed: Burst[], width: number, height: number): boolean {
        if (entry.bodies) {this.placeBeside(entry, placed, width, height); return this.draw(entry, placed);}
        const point = entry.point, rows = Math.ceil(height / TAG_ROW);
        entry.tagX = Math.max(entry.half + 6, Math.min(width - entry.half - 6, point.x));
        const bottom = height - (entry.tagHeight ?? TAG_ROW) - 4;
        const base = point.y + Math.min(entry.below, bottom - point.y);
        const across = (other: Burst, slack = 0) => Math.abs(other.tagX - entry.tagX) < other.half + entry.half + 6 - slack;
        // `slack` lets a name keep its row through a sub-pixel camera drift; a new row must be clear outright.
        const fits = (y: number, slack = 0) => y >= 8 && y <= bottom &&
            !placed.some(other => across(other, slack) && y < other.tagY + (other.tagHeight ?? TAG_ROW) - slack &&
                y + (entry.tagHeight ?? TAG_ROW) - slack > other.tagY);
        let shift = entry.shift !== undefined && fits(base + entry.shift, 1) ? entry.shift : undefined;
        // Rows go downward from the name's own place, then upward once the bottom of the view is reached, across the whole view.
        for (let i = 0; shift === undefined && i <= 2 * rows; i++) {
            const step = (i <= rows ? i : rows - i) * TAG_ROW;
            if (fits(base + step)) shift = step;
        }
        // Rows are a fixed step from the name's place; before giving up, try the places right above and below each name in the way.
        if (shift === undefined) {
            const spots = placed.filter(other => across(other)).flatMap(other => [other.tagY - (entry.tagHeight ?? TAG_ROW), other.tagY + (other.tagHeight ?? TAG_ROW)])
                .filter(y => fits(y)).sort((a, b) => Math.abs(a - base) - Math.abs(b - base));
            if (spots.length) shift = spots[0] - base;
        }
        const tagY = base + (shift ?? Math.min(bottom, Math.max(8, base)) - base);
        // A repeat whose silhouette would sit on another mark, shape or name, or whose name would cover another name's mark, is not shown.
        // A stacked mark draws only its name, so its point has nothing for the repeat's name to cover.
        if (entry.optional && (shift === undefined || this.shapeBlocked(entry as Echo, placed) || placed.some(other =>
            !('mini' in other && other.node.dataset.stacked !== undefined) &&
            Math.abs(other.point.x - entry.tagX) < entry.half + 24 && other.point.y + 32 > tagY && other.point.y - 32 < tagY + 22))) return false;
        entry.shift = tagY - base;
        entry.tagY = tagY;
        return this.draw(entry, placed);
    }
    /** Puts a pad receipt (its silhouette above its name) clear of every body it describes and of the marine: above them first,
     *  then below, then to a side. Presentation only. */
    private placeBeside(entry: Burst, placed: Burst[], width: number, height: number) {
        const renderer = this.renderer!;
        const screen = (x: number, y: number, up: number) => {
            const {x: sx, y: sy} = projectWorld(renderer, x, y, this.probe, up, 0);
            return {x: sx, y: sy};
        };
        const body = (x: number, y: number, radius: number, tall: number) => {
            const edge = [screen(x - radius * 1.5, y, .6).x, screen(x + radius * 1.5, y, .6).x, screen(x, y - radius, tall).y, screen(x, y + radius, 0).y];
            return {left: Math.min(edge[0], edge[1]), right: Math.max(edge[0], edge[1]), top: Math.min(edge[2], edge[3]), bottom: Math.max(edge[2], edge[3])};
        };
        type Box = ReturnType<typeof body>;
        const around = (boxes: Box[]) => ({left: Math.min(...boxes.map(b => b.left)), right: Math.max(...boxes.map(b => b.right)),
            top: Math.min(...boxes.map(b => b.top)), bottom: Math.max(...boxes.map(b => b.bottom))});
        const targets = entry.bodies!.flatMap(id => {
            const enemy = this.game.enemies.getSnapshot(id);
            return enemy ? [body(enemy.x, enemy.y, enemy.radius, 1.6)] : [];
        });
        const marine = body(this.game.player.x, this.game.player.y, 16, 2);
        const keep = [...targets, marine], near = around(targets.length ? targets : [marine]), all = around(keep);
        const label = entry.tagHeight ?? TAG_ROW, block = BESIDE_GLYPH + label, wide = Math.max(entry.half, BESIDE_GLYPH / 2);
        const middle = (box: Box) => (box.left + box.right) / 2, level = (all.top + all.bottom) / 2 - block / 2;
        const spots = [
            [middle(near), near.top - BESIDE_GAP - block], [middle(near), near.bottom + BESIDE_GAP],
            [middle(all), all.top - BESIDE_GAP - block], [middle(all), all.bottom + BESIDE_GAP],
            [all.right + BESIDE_GAP + wide, level], [all.left - BESIDE_GAP - wide, level],
        ].map(([x, y]) => ({x: Math.max(wide + 6, Math.min(width - wide - 6, x)), y}));
        const covered = ({x, y}: {x: number; y: number}) => {
            const overlap = (box: Box) => Math.max(0, Math.min(x + wide, box.right) - Math.max(x - wide, box.left))
                * Math.max(0, Math.min(y + block, box.bottom) - Math.max(y, box.top));
            const names = placed.map(other => ({left: other.tagX - other.half, right: other.tagX + other.half,
                top: other.tagY, bottom: other.tagY + (other.tagHeight ?? TAG_ROW)}));
            // The callout owns the top of the view and the action bar the bottom.
            const outside = Math.max(0, height * .13 - y) + Math.max(0, y + block - height * .86);
            return [...keep, ...names].reduce((area, box) => area + overlap(box), 0) + outside * wide * 2;
        };
        const kept = entry.side !== undefined && !covered(spots[entry.side]) ? entry.side : undefined;
        let side = kept ?? spots.findIndex(spot => !covered(spot));
        if (side < 0) side = spots.reduce((best, spot, i) => covered(spot) < covered(spots[best]) ? i : best, 0);
        entry.side = side;
        entry.tagX = spots[side].x;
        entry.tagY = spots[side].y + BESIDE_GLYPH;
    }
    private draw(entry: Burst, placed: Burst[]): boolean {
        const point = entry.point;
        const t = 1 - entry.life / entry.span;
        entry.p = 1 - (1 - Math.min(1, t * 2.2)) ** 3;
        // A first-payoff mark on the point of an older one that still draws its own brackets leaves the brackets and big
        // silhouette to it; once the older one fades, the newer one takes them. A stacked mark never owns a stack, so a chain of
        // impacts gets brackets at least every other mark.
        if ('mini' in entry) {
            const reach = entry.node.dataset.stacked === undefined ? STACK : UNSTACK;
            const stacked = placed.some(other => 'mini' in other && other.node.dataset.stacked === undefined && (other.alpha ?? 1) >= OWNER_ALPHA &&
                Math.hypot(point.x - other.point.x, point.y - other.point.y) < reach);
            if (stacked) entry.node.dataset.stacked = ''; else delete entry.node.dataset.stacked;
            // The big silhouette has its own short motion: a first payoff starts at full opacity, past the shared progress.
            const mark = entry as CardMark, g = Math.min(1, mark.age / GLYPH_SECONDS);
            mark.glyph.style.setProperty('--p', (1 - (1 - g) ** 3).toFixed(3));
        }
        placed.push(entry);
        entry.node.style.transform = `translate3d(${point.x.toFixed(1)}px,${point.y.toFixed(1)}px,0)`;
        entry.node.style.setProperty('--tag-y', `${(entry.tagY - point.y).toFixed(0)}px`);
        entry.node.style.setProperty('--tag-x', `${(entry.tagX - point.x).toFixed(0)}px`);
        entry.node.style.setProperty('--p', entry.p.toFixed(3));
        entry.alpha = smooth(0, .1, t) * (1 - smooth(.6, 1, t));
        entry.node.style.setProperty('--fade', entry.alpha.toFixed(3));
        if (entry.optional && entry.alpha > 0) (entry as Echo).painted = true;
        entry.shown = true;
        entry.node.hidden = false;
        return true;
    }
    /** Whether a repeat's shape, over its whole motion, would touch a first-payoff mark's brackets or silhouette, another repeat's
     *  shape, a capstone's point or any name already placed this frame. */
    private shapeBlocked(echo: Echo, placed: Burst[]) {
        const [w, h] = GLYPH_EXTENT[echo.shape], {x, y} = echo.point;
        return placed.some(other => {
            const dx = Math.abs(x - other.point.x), dy = Math.abs(y - other.point.y);
            // A stacked mark draws only its name, so only an owner's brackets and silhouette reserve the square.
            if ('mini' in other) {
                const half = BRACKET_HALF * (1.5 - .5 * (other.p ?? 1)) + CLEAR_MARGIN;
                if (other.node.dataset.stacked === undefined && dx < half + w && dy < half + h) return true;
            } else if (other.optional) {
                const [ow, oh] = GLYPH_EXTENT[(other as Echo).shape];
                if (dx < w + ow + CLEAR_MARGIN && dy < h + oh + CLEAR_MARGIN) return true;
            } else if (Math.hypot(dx, dy) < BURST_CLEAR + Math.max(0, Math.max(w, h) - 14)) return true;
            return Math.abs(x - other.tagX) < other.half + w + CLEAR_MARGIN && y + h + CLEAR_MARGIN > other.tagY && y - h - CLEAR_MARGIN < other.tagY + (other.tagHeight ?? 22);
        });
    }
    /** Retires an entry this frame. A repeat that never painted at a visible opacity gives back the shared turn and its card's turn,
     *  so a clear repeat waiting behind it is not held off for a turn nobody saw. */
    private drop(entry: Burst) {
        entry.life = 0; entry.shown = false; entry.node.hidden = true;
        const echo = entry as Echo;
        if (!entry.optional || echo.painted || echo.admittedAt === undefined) return;
        if (this.lastEcho === echo.admittedAt) this.lastEcho = echo.lastBefore ?? -Infinity;
        if (this.echoedAt.get(echo.key) === echo.admittedAt) {
            if (echo.namedBefore === undefined) this.echoedAt.delete(echo.key); else this.echoedAt.set(echo.key, echo.namedBefore);
        }
        echo.admittedAt = undefined;
    }
    /** Once a newer first-payoff mark takes over a stack from an owner fading below half opacity, the outgoing one draws only its
     *  name, so a stack never shows two sets of brackets. */
    private handOver(placed: Burst[]) {
        const owners = placed.filter((entry): entry is CardMark => 'mini' in entry && entry.node.dataset.stacked === undefined);
        for (const mark of owners) {
            if ((mark.alpha ?? 1) >= OWNER_ALPHA) continue;
            if (owners.some(other => other.order > mark.order && Math.hypot(mark.point.x - other.point.x, mark.point.y - other.point.y) < UNSTACK)) mark.node.dataset.stacked = '';
        }
    }
    /** Of the repeats that arrived since the last frame, the card named longest ago (or never) whose shape and name can be placed clear
     *  of everything already laid out this frame is shown, and only then does it take the shared turn and its card's turn; the rest
     *  are dropped. */
    private admitEcho(placed: Burst[], width: number, height: number) {
        const candidates = this.echoCandidates.splice(0);
        const echo = this.echoes.find(entry => entry.life <= 0);
        if (!candidates.length || !echo || this.clock - this.lastEcho < ECHO_GAP || !this.renderer) return;
        const named = (key: string) => this.echoedAt.get(key) ?? -Infinity;
        for (const next of candidates.sort((a, b) => named(a.key) - named(b.key))) {
            echo.x = next.x; echo.y = next.y; echo.shape = next.shape; const label = next.outcome ? next.name + ' · ' + next.outcome : next.name;
            echo.half = label.length * 4.5 + 9;
            echo.span = next.outcome ? 1.4 : ECHO_SECONDS;
            echo.life = echo.span; echo.hold = 0; echo.shown = false; echo.shift = undefined;
            if (!projectWorld(this.renderer, echo.x, echo.y, echo.point, .6, 0).visible || !this.place(echo, placed, width, height)) {echo.life = 0; continue;}
            echo.painted = false; echo.admittedAt = this.clock; echo.lastBefore = this.lastEcho; echo.namedBefore = this.echoedAt.get(next.key);
            this.lastEcho = this.clock;
            this.echoedAt.set(next.key, this.clock);
            echo.key = next.key; echo.order = ++this.sequence;
            echo.glyph.dataset.glyph = next.shape;
            echo.node.style.setProperty('--division-a', next.tint);
            echo.node.style.setProperty('--division-b', next.tint);
            echo.tag.textContent = label;
            return;
        }
    }
    /** Names of first payoffs the player has not had the chance to read in full: still waiting for a mark, never drawn, or cut off
     *  during their hold (by the end of the run, for instance). The debrief lists them. */
    unread(): string[] {
        return [...new Set([...this.requests.map(entry => entry.name), ...this.marks.filter(mark => mark.life > 0 && (!mark.drawn || mark.hold > 0)).map(mark => mark.name)])];
    }
    trigger(id: Capstone, first: boolean, x = NaN, y = NaN, note?: Note, angle?: number, outcome?: string) {
        this.checkRun();
        this.burst(id, x, y, first, note, angle, outcome);
        if (id === 'return-round' && outcome) {
            this.returnReadout.textContent = outcome;
            this.returnReadoutLife = 1.4;
            if (this.returnReadout.hidden) invalidateHudLayout();
            this.returnReadout.hidden = false;
            const chip = this.chips.get(id);
            if (chip) {
                chip.dataset.label = `Return Round · ${outcome}`;
                chip.setAttribute('aria-label', chip.dataset.label);
            }
        }
        if (first) {
            const move = id === 'return-round' ? this.returnRoundMove()
                : id === 'return-pad' ? 'You walked back onto your dash start'
                : id === 'cold-crossing' ? 'You walked back onto the pad with chilled pursuers in your dash lane'
                : undefined;
            const cause = move ? `${move}. ${outcome ? `${outcome}${id === 'return-round' ? '' : '.'}` : ''}`.trim() : undefined;
            this.queue.push([id, note, cause]);
        }
        else if (!this.pulses.has(id)) this.pulses.set(id,0);
    }
    retireHandedOff(ids: ReadonlySet<string>) {
        this.queue = this.queue.filter(([id]) => !ids.has(id));
        if(this.reading&&ids.has(this.reading)){
            this.reading=undefined;
            this.life=0;
            this.callout.hidden=true;
        }
        this.requests = this.requests.filter(entry => !ids.has(entry.key));
        for (const mark of this.marks) {
            if (!ids.has(mark.key)) continue;
            mark.life = 0;
            mark.node.hidden = true;
        }
        if (ids.has('return-round')) {
            this.returnReadoutLife = 0;
            this.returnReadout.hidden = true;
        }
        invalidateHudLayout();
    }
    tick(dt: number) {
        this.checkRun();
        this.tickBursts(dt);
        if (this.returnReadoutLife > 0) {
            this.returnReadoutLife = Math.max(0, this.returnReadoutLife - dt);
            if (!this.returnReadoutLife) {
                this.returnReadout.hidden = true;
                invalidateHudLayout();
            }
        }
        for (const [id, time] of this.pulses) {
            const next = Math.min(.4,time + dt);
            this.chips.get(id)?.style.setProperty('--pulse', String(Math.sin(Math.PI * next / .4)**2));
            if (next === .4) this.pulses.delete(id);
            else this.pulses.set(id,next);
        }
        this.life = Math.max(0,this.life-dt);
        if (this.life) return;
        if(this.reading) acknowledgeCombatLesson(this.game,this.reading);
        this.reading=undefined;
        const [id, note, receipt] = this.queue.shift() ?? [];
        if (id) {
            this.life = 2.5;
            this.reading = id;
            color(this.callout,id);
            const kind = document.createElement('small'), name = document.createElement('b'), cause = document.createElement('span');
            kind.textContent = id==='return-pad'?'Station tool':(isStationLinkId(id) || boonMeta(id).partner) ? 'Cross-link' : 'Singular';
            name.textContent = (id==='return-pad'?RETURN_PAD.name:isStationLinkId(id)?STATION_LINKS.find(link=>link.id===id)!.name:MUTATION_CATALOG[id].name);
            cause.textContent = receipt ?? (note && NOTED[id]?.[note]?.[1]) ?? CAPSTONE_CAUSES[id] ?? STATION_LINKS.find(link=>link.id===id)?.action ?? '';
            this.callout.replaceChildren(kind,name,cause);
            this.callout.hidden = false;
            requestCapstoneCue(this.game);
            invalidateHudLayout();
        } else if (!this.callout.hidden) {
            this.callout.hidden = true;
            invalidateHudLayout();
        }
    }
    dispose() {this.strip.remove();this.callout.remove();this.burstLayer.remove();invalidateHudLayout();}
}
