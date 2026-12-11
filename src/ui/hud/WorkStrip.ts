import {ABILITY_CATALOG} from '../../game/abilities/catalog';
import type {AbilityId} from '../../game/abilities/contract';
import {GUNNERY, SPOTTER_SIGHT} from '../../game/roguelike/stations';
import {isHandlingId, type HandlingForm} from '../../game/roguelike/handlingVariants';
import type {DepthGame} from '../../DepthGame';
import {boonMeta, DIVISIONS} from '../../game/roguelike/divisions';
import {fittedCardName} from '../gameAdapter';
import type {BuildState, MutationId} from '../../game/roguelike/types';
import {getCardHandling, getRoomCardTallies, suitKinds} from '../gameAdapter';
import {invalidateHudLayout} from './layout';

type Card = {
    key: `boon:${MutationId}`; fit: string; name: string; color: string; kind: string;
    damage: number; suit: number; pendingDamage: number; pendingSuit: number;
    /** When the credit this card is still owed a readout for began to add up. */
    waiting: number;
    first: number; last: number; strength: number; pulse: number; chip?: HTMLElement;
};
const smooth = (t: number) => t * t * (3 - 2 * t);
/** A name stays this long before it fades or another card may take its place. */
const READ_SECONDS = 1;
/** The first payoff of a card picked this run stays longer: it is the answer to the choice the player just made. */
const FIRST_SECONDS = 3;
/** Credit that nobody got to read is dropped once its card has been quiet this long. */
const STALE_SECONDS = 1.5;
/** A card that keeps paying under a bigger one gets the readout once it has waited this long. */
const TURN_SECONDS = 3;
const owed = (card: Card) => Math.max(card.pendingDamage, card.pendingSuit);

export class WorkStrip {
    private strip = document.createElement('div');
    private readout = document.createElement('span');
    private cards: Card[] = [];
    private visible: Card[] = [];
    private build?: BuildState;
    private room = '';
    private clock = 0;
    private nextSample = 0;
    private nextReadout = 0;
    /** The card the readout names, when it took the readout, when its text was last published, how long that text stays,
     *  and the running amount on the line (damage or suit restored). */
    private shown?: Card;
    private turnAt = -Infinity;
    private shownAt = -Infinity;
    private shownHold = READ_SECONDS;
    private shownAmount = 0;
    private shownRestored = false;
    /** Cards the build held when the run began or was resumed: none of them is new. */
    private start = new Set<string>();
    /** Cards whose first payoff this run has already been read out, or that the build held when the run began or was resumed. */
    private seen = new Set<string>();
    /** New cards whose first-payoff mark the player has been shown: tracked apart from the line, which may come first or later. */
    private tagged = new Set<string>();
    /** What new cards earned that no line has read out yet, fractions included, carried from one room to the next. */
    private carry = new Map<string, {damage: number; suit: number; waiting: boolean}>();
    private playing = false;
    /** The combat object lives for one run or one resume of it, so a new one means a new set of known cards. */
    private session?: DepthGame['combat'];
    private order = 0;
    private opacity = 0;

    constructor(panel: HTMLElement, private game: DepthGame) {
        this.strip.id = 'work-strip';
        this.strip.setAttribute('role', 'group');
        this.strip.setAttribute('aria-label', 'Cards at work this room');
        this.strip.hidden = true;
        this.readout.className = 'work-readout';
        this.strip.append(this.readout);
        panel.append(this.strip);
    }

    private hide(hidden: boolean) {
        if (this.strip.hidden === hidden) return;
        this.strip.hidden = hidden;
        invalidateHudLayout();
    }

    /** Starts the room's tallies over. A new card keeps what it is still owed, so its first line is never lost to a room change. */
    private clear(restore = true) {
        for (const card of this.cards) {
            if (!this.seen.has(card.fit) && owed(card) > 0) {
                const kept = this.carry.get(card.fit);
                this.carry.set(card.fit, {damage: card.pendingDamage + (kept?.damage ?? 0), suit: card.pendingSuit + (kept?.suit ?? 0), waiting: true});
            }
            card.chip?.remove();
            card.chip = undefined;
            card.damage = card.suit = card.pendingDamage = card.pendingSuit = card.first = card.pulse = 0;
            card.last = -Infinity;
            card.waiting = Infinity;
            card.strength = 0;
        }
        this.visible.length = 0;
        this.order = this.clock = this.nextSample = 0;
        this.nextReadout = .5;
        this.blank();
        this.opacity = 0;
        this.readout.style.opacity = '0';
        this.hide(true);
        if (restore) this.restore();
    }

    private restore() {
        for (const card of this.cards) {
            const kept = this.carry.get(card.fit);
            if (!kept || this.seen.has(card.fit)) continue;
            card.pendingDamage += kept.damage;
            card.pendingSuit += kept.suit;
            card.waiting = Math.min(card.waiting, this.clock);
            if (!card.first) card.first = ++this.order;
        }
        // A card the build no longer holds has nothing left to announce.
        this.carry.clear();
    }

    private blank() {
        this.shown = undefined;
        this.turnAt = this.shownAt = -Infinity;
        this.shownHold = READ_SECONDS;
        this.shownAmount = 0;
        this.readout.textContent = '';
        this.readout.style.color = '';
        this.first(false);
    }

    /** A first payoff gets a row of its own under the chips, so the card's name and number are never cut short. */
    private first(on: boolean) {
        if (on === ('first' in this.strip.dataset)) return;
        if (on) this.strip.dataset.first = ''; else delete this.strip.dataset.first;
        invalidateHudLayout();
    }

    private add(card: Card) {
        if (this.visible.length === 5) {
            // The quietest chip makes room: the one credited longest ago, then the one that has earned least this room.
            // The card the readout names keeps its chip, and a card still owed its first readout goes last.
            let oldest = -1;
            for (let i = 0; i < this.visible.length; i++) {
                const chip = this.visible[i], out = this.visible[oldest];
                if (chip === this.shown) continue;
                const fresh = !this.seen.has(chip.fit), outFresh = !!out && !this.seen.has(out.fit);
                if (!out || (outFresh && !fresh) || (fresh === outFresh && (chip.last < out.last
                    || (chip.last === out.last && chip.damage + chip.suit < out.damage + out.suit)))) oldest = i;
            }
            const removed = this.visible.splice(oldest, 1)[0];
            removed.chip!.remove();
            removed.chip = undefined;
            removed.pulse = 0;
            removed.strength = 0;
        }
        const chip = document.createElement('span');
        chip.className = 'work-chip';
        chip.textContent = card.name.split(/[- ]/).map(word => word[0]).slice(0, 2).join('').toUpperCase();
        chip.style.setProperty('--division-a', card.color);
        chip.style.setProperty('--division-b', card.color);
        if (card.chip?.dataset.label) chip.dataset.label = card.chip.dataset.label;
        const index = this.visible.findIndex(other => other.first > card.first);
        this.strip.insertBefore(chip, index < 0 ? this.readout : this.visible[index].chip!);
        this.visible.splice(index < 0 ? this.visible.length : index, 0, card);
        card.chip = chip;
        this.label(card);
    }

    private label(card: Card) {
        if (!card.chip) return;
        // Whole points, like the readout: a fraction never reads as a point it has not paid.
        const points = (amount: number) => amount < 1 ? 'less than 1' : String(Math.floor(amount));
        const label = card.suit > 0
            ? `${card.name} · restored ${points(card.suit)} ${card.kind} this room`
            : card.damage > 0 ? `${card.name} · ${points(card.damage)} damage this room`
            : `${card.name} · paid in an earlier room`;
        if (card.chip.dataset.label !== label) {
            card.chip.dataset.label = label;
            card.chip.setAttribute('aria-label', label);
        }
    }

    private sample() {
        const {roomDamageByCard: damage, roomSuitByCard: suit} = getRoomCardTallies(this.game);
        for (let i = 0; i < this.cards.length; i++) {
            const card = this.cards[i];
            if ((damage?.[card.key] ?? 0) < card.damage || (suit?.[card.key] ?? 0) < card.suit) {
                this.clear();
                break;
            }
        }
        this.nextSample = this.clock + .1;
        for (let i = 0; i < this.cards.length; i++) {
            const card = this.cards[i], d = damage?.[card.key] ?? 0, s = suit?.[card.key] ?? 0;
            if (d === card.damage && s === card.suit) continue;
            card.pendingDamage += d - card.damage;
            card.pendingSuit += s - card.suit;
            card.damage = d;
            card.suit = s;
            if (card.waiting === Infinity) card.waiting = this.clock;
            if (!card.first) card.first = ++this.order;
            card.last = this.clock;
            if (!card.chip) this.add(card);
            this.label(card);
        }
    }

    /** Give `card` the readout, or let it keep counting on the line it already holds. */
    private show(card: Card) {
        const same = this.shown === card && this.shownRestored === (card.pendingSuit > card.pendingDamage);
        const held = same && this.clock - this.turnAt < this.shownHold;
        // A first payoff stays marked as new until its hold ends, instead of restarting as an ordinary line.
        const firstHold = held && this.shownHold === FIRST_SECONDS;
        const restored = card.pendingSuit > card.pendingDamage;
        // Whole points are shown and the fraction is kept, so a trickle never reads as more than it paid.
        const whole = Math.floor(restored ? card.pendingSuit : card.pendingDamage);
        // While a card keeps the line its number counts up: it is what the card has done since its name appeared.
        const amount = (same ? this.shownAmount : 0) + whole;
        const text = restored
            ? `${card.name} +${amount} ${card.kind === 'armor' ? 'armor' : 'suit'}`
            : `${card.name} ${amount}`;
        const marked = firstHold || !this.seen.has(card.fit);
        this.readout.textContent = marked ? `New: ${text}` : text;
        this.readout.style.color = marked ? card.color : '';
        this.first(marked);
        if (!held) this.turnAt = this.clock;
        if (!firstHold) {
            this.shownAt = this.clock;
            this.shownHold = marked ? FIRST_SECONDS : READ_SECONDS;
        }
        this.shown = card;
        this.shownRestored = restored;
        this.shownAmount = amount;
        this.seen.add(card.fit);
        if (restored) { card.pendingSuit -= whole; card.pendingDamage = 0; }
        else { card.pendingDamage -= whole; card.pendingSuit = 0; }
        card.waiting = Infinity;
        // The card the readout names always has its chip, whatever the five-chip cap removed.
        if (!card.chip) this.add(card);
    }

    /** The card behind a first payment, when it is a card picked this run that has not yet been marked: answers once per card.
     *  Read from the build itself, since a hit can land on a room's first frame, before the strip has met the room.
     *  Whether the line has already named the card does not matter: the mark and the line are acknowledged separately. */
    fresh(key: string): {fit:string; name: string; color: string} | undefined {
        this.known();
        const fit=this.fitKey(key);
        if (this.start.has(fit) || this.tagged.has(fit)) return undefined;
        if (key.startsWith('ability:')) {
            const core = ABILITY_CATALOG[key.slice(8) as AbilityId];
            return core && !core.neutral ? {fit, name: core.name, color: DIVISIONS[core.rig].color} : undefined;
        }
        if (!key.startsWith('boon:')) return undefined;
        const id = key.slice(5) as MutationId;
        if (key === 'boon:spotter-sight' && this.game.expedition.build.stationCards?.includes('spotter-sight')) {
            return {fit, name: SPOTTER_SIGHT.name, color: GUNNERY.color};
        }
        if (!this.game.expedition.build.mutations.includes(id)) return undefined;
        const meta = boonMeta(id);
        if (meta.class === 'crosslink' || meta.class === 'singular') return undefined;
        return {fit, name: fittedCardName(this.game.expedition.build,id), color: DIVISIONS[meta.division].color};
    }

    /** The mark for `key` has been on screen: the card owes no further mark this run. */
    markShown(key: string) { this.tagged.add(key); }
    hasReadout(key: string) { return this.seen.has(key); }
    acknowledgeReceipt(key: string) {
        if (!key.startsWith('boon:') && !key.startsWith('ability:')) return;
        this.tagged.add(key);
        this.seen.add(key);
        this.carry.delete(key);
    }

    /** The card behind a later payment, when it is one the player already knows (held when the run started or resumed, or already
     *  marked): it may be named again, briefly. Capstones keep their own marks. */
    familiar(key: string): {fit:string; name: string; color: string} | undefined {
        this.known();
        const fit=this.fitKey(key);
        if (!key.startsWith('boon:') || !(this.start.has(fit) || this.tagged.has(fit))) return undefined;
        const id = key.slice(5) as MutationId;
        if (!this.game.expedition.build.mutations.includes(id)) return undefined;
        const meta = boonMeta(id);
        if (meta.class === 'crosslink' || meta.class === 'singular') return undefined;
        return {fit, name: fittedCardName(this.game.expedition.build,id), color: DIVISIONS[meta.division].color};
    }

    /** A run that starts or is resumed knows the cards it holds; anything picked afterwards is new. */
    private installations = new Map<string,{form:HandlingForm|undefined; revision:number}>();
    private installationBuild?: BuildState;
    private fitKey(key:string):string {
        const revision=this.installations.get(key)?.revision;
        return revision ? `${key}#${revision}` : key;
    }

    private known() {
        const combat = this.game.combat, build = this.game.expedition.build;
        if (this.session !== combat) {
            this.session = combat;
            for (const card of this.cards) card.pendingDamage = card.pendingSuit = 0;
            this.clear(false);
            this.cards = [];
            this.build = undefined;
            this.playing = false;
            this.start = new Set(this.game.sessionCards);
            this.seen = new Set(this.start);
            this.tagged.clear();
            this.carry.clear();
            this.installations.clear();
            this.installationBuild = undefined;
            this.room = '';
        }
        if(this.installationBuild===build)return;
        this.installationBuild=build;
        const owned=new Set<string>();
        for(const id of build.mutations){
            if(!isHandlingId(id))continue;
            const key=`boon:${id}`, form=getCardHandling(build,id), previous=this.installations.get(key);
            owned.add(key);
            if(!previous)this.installations.set(key,{form,revision:0});
            else if(previous.revision<0)this.installations.set(key,{form,revision:-previous.revision});
            else if(previous.form!==form)this.installations.set(key,{form,revision:previous.revision+1});
        }
        // Remember departures so a later reinstallation earns its own first payoff.
        for(const [key,previous] of this.installations){
            if(!owned.has(key)&&previous.revision>=0)this.installations.set(key,{form:undefined,revision:-previous.revision-1});
        }
    }

    private publish() {
        this.nextReadout = this.clock + .5;
        const shown = this.shown, held = !!shown && this.clock - this.turnAt < this.shownHold;
        const firstUp = held && this.shownHold === FIRST_SECONDS;
        let first: Card | undefined, overdue: Card | undefined, biggest: Card | undefined;
        for (let i = 0; i < this.cards.length; i++) {
            const card = this.cards[i], known = this.seen.has(card.fit);
            // Credit nobody got to read goes stale instead of surfacing long after the fact.
            // A first payoff never does: it waits for its turn, however long the line ahead of it is held.
            if (known && card !== shown && this.clock - card.last > STALE_SECONDS) {
                card.pendingDamage = card.pendingSuit = 0;
                card.waiting = Infinity;
            }
            if (owed(card) < 1 || card === shown) continue;
            if (!known) {
                if (!first || card.waiting < first.waiting || (card.waiting === first.waiting && owed(card) > owed(first))) first = card;
                continue;
            }
            // A card that has kept paying under a bigger one for a while is owed a turn, longest wait first.
            if (this.clock - card.waiting >= TURN_SECONDS && (!overdue || card.waiting < overdue.waiting)) overdue = card;
            if (!biggest || owed(card) > owed(biggest) || (owed(card) === owed(biggest) && card.last > biggest.last)) biggest = card;
        }
        const more = !!shown && owed(shown) >= 1;
        // Whoever is on screen gets read before another card replaces it, and keeps counting meanwhile.
        // Only a first payoff may cut in, and not on another first payoff that is still being held.
        if (held && !(first && !firstUp)) { if (more) this.show(shown!); return; }
        const next = first ?? overdue ?? (more && (!biggest || owed(shown!) >= owed(biggest)) ? shown : biggest);
        if (next) this.show(next);
    }

    tick(dt: number) {
        const build = this.game.expedition.build, room = this.game.node.id;
        // Read on every tick, playing or not: a run resumed at a Cache must know its cards before the next one is picked.
        this.known();
        if (this.game.status !== 'playing') {
            // The room's last credit is read before its tallies reset, so a payment in the final moments still counts.
            if (this.playing && this.cards.length) this.sample();
            this.playing = false;
            this.hide(true);
            return;
        }
        this.playing = true;
        if (this.room !== room || this.build !== build) {
            this.clear(false);
            this.room = room;
            this.build = build;
            this.cards = [];
            for (const id of build.mutations) {
                const meta = boonMeta(id);
                if (meta.class === 'crosslink' || meta.class === 'singular') continue;
                this.cards.push({key: `boon:${id}`, fit:this.fitKey(`boon:${id}`), name: fittedCardName(this.game.expedition.build,id),
                    color: DIVISIONS[meta.division].color, kind: suitKinds[id] ?? 'health and armor',
                    damage: 0, suit: 0, pendingDamage: 0, pendingSuit: 0, waiting: Infinity, first: 0,
                    last: -Infinity, strength: 0, pulse: 0});
            }
            this.restore();
        }
        this.clock += dt;
        if (this.cards.length && this.clock >= this.nextSample) this.sample();
        if (this.clock >= this.nextReadout) this.publish();
        this.hide(!this.visible.length);
        for (let i = 0; i < this.visible.length; i++) {
            const card = this.visible[i];
            // A short hold bridges samples, so repeated credit sustains the glow.
            card.strength = this.clock - card.last <= .2
                ? Math.min(1, card.strength + dt / .12)
                : Math.max(0, card.strength - dt / .45);
            const pulse = smooth(card.strength);
            if (pulse !== card.pulse) {
                card.pulse = pulse;
                card.chip!.style.setProperty('--pulse', String(pulse));
            }
        }
        // The readout fades from the moment its own text was published: credit to another card never revives it.
        const opacity = 1 - smooth(Math.min(1, Math.max(0, (this.clock - this.shownAt - this.shownHold) / .5)));
        if (opacity !== this.opacity) {
            this.opacity = opacity;
            this.readout.style.opacity = String(opacity);
            if (opacity === 0) this.blank();
        }
    }

    dispose() { this.strip.remove(); invalidateHudLayout(); }
}
