import { BANK_WARRANT, ICE_STITCH, PILOT_LIGHT, RETURN_ROUND, SPOTTER_SIGHT, SWITCHYARD, stationCard, type GunneryLinkId } from '../stations';
import type { Point } from '../types';

type Target = Point & { id: number; health: number; radius?: number; arrivalProtected?: boolean; resistant?: boolean; immovable?: boolean };
type Mark = { id: number; until: number; shot: object; staggered: boolean; retired?: boolean; paid: boolean; linked?: Set<GunneryLinkId> };
type Host<T extends Target> = {
  targets(): readonly T[];
  visible(a: Point, b: Point): boolean;
  stagger(target: T, ms: number): boolean;
  strike(target: T, damage: number): {damage:number;died:boolean};
  chill(target: T, stacks: number): void;
  marked(target: T): void;
  resisted(target: T): void;
  settled(receipt: StationReceipt): void;
};

export type StationReceipt = Readonly<{
  link: GunneryLinkId;
  outcome?: string;
  shotId: string;
  origin: Point;
  endpoint: Point;
  recipients: readonly number[];
  /** Where each recipient stood when paid, so a lethal recipient still draws. */
  points?: readonly Point[];
  chilled: number;
  damage: number;
}>;

/** Presentation-only setup hint. The native contact still decides every payment. */
export type GunneryCue = Readonly<{
  link: Exclude<GunneryLinkId, 'bank-warrant' | 'return-round'>;
  from: Point;
  to: Point;
  width: number;
  recipients: readonly number[];
  firingTarget: number;
  readiness: 'line-up' | 'fire-now';
  needsRemark?: true;
  iceLineUp?: 'fresh mark needed' | 'gun not ready' | 'airborne reservation' | 'projected lane empty' | 'shot blocked' | 'mark leaving the shot' |
    'chill expires before contact' | 'mark or link unavailable at contact';
  futile?: true;
}>;

type CueHost<T extends Target> = {
  owns(id: GunneryLinkId): boolean;
  targets(): readonly T[];
  visible(a: Point, b: Point): boolean;
  canDischarge: boolean;
  /**
   * `contested`: a warned hatch arrival will catch the round first. `blocked`: nothing is left to reach the target.
   * `obstructed` (moving shots): a body would take the round first if it stayed where it is now.
   */
  shot(target: T, moving?: boolean): { reaches: boolean; primary: boolean; contactMs: number; dueMs: number; lethal: boolean;
    contested: boolean; blocked: boolean; obstructed: boolean };
  /** An effect already winding up will kill or throw this body within `ms`. */
  slam(target: T, ms: number): 'kills' | 'throws' | undefined;
  incoming(target: T, beforeMs: number, accepts: (ms: number, from: Point, root: object, primary: boolean, lethal: boolean, revision: number) => boolean, moving?: boolean): boolean;
  position(target: T, ms: number, observeMotion?: boolean): T;
  incomingBurn(target: T, beforeMs: number): boolean;
  /** The same status witnesses the payments read. */
  cryo(id: number, horizonMs?: number): boolean;
  thermal(id: number, horizonMs?: number): boolean;
  grid(id: number, horizonMs?: number): boolean;
  burning(id: number): boolean;
};

/** World units a body must be inside Ice Stitch's strip before a cue counts on it arriving there. */
const ENTRY_INSET = 6;
/** Extra flight to a mark that a Seismic Slam throws while the round is in the air. */
const THROWN_DELAY = 100;

/** Transient room state. Replayed checkpoints deliberately cannot prime it. */
export class GunneryRuntime {
  private mark?: Mark;
  private swap?: number;
  private readyAt = 0;
  private linkReadyAt = new Map<GunneryLinkId, number>();
  private linkShots = new WeakMap<object, Set<GunneryLinkId>>();

  reset() { this.mark = undefined; this.swap = undefined; this.readyAt = 0; this.linkReadyAt.clear(); this.linkShots = new WeakMap(); }
  switched(revision: number) { this.swap = revision; }
  markId(now: number) { return this.mark && !this.mark.retired ? this.projectileMarkId(now) : undefined; }
  projectileMarkId(now: number) { return this.mark && now < this.mark.until ? this.mark.id : undefined; }
  markRemaining(now: number) { return this.mark && !this.mark.retired ? Math.max(0, this.mark.until - now) : 0; }

  markSpent(now: number, owns: (id: GunneryLinkId) => boolean) {
    const mark = this.mark;
    if (!mark?.staggered) return false;
    return ![ICE_STITCH.id, PILOT_LIGHT.id, SWITCHYARD.id, BANK_WARRANT.id, RETURN_ROUND.id].some(id =>
      owns(id) && now < mark.until &&
      (id === ICE_STITCH.id ? !mark.paid && this.readyAt < mark.until :
        !mark.linked?.has(id) && (this.linkReadyAt.get(id) ?? 0) < mark.until));
  }

  private ready(id: GunneryLinkId, now: number) {
    const mark = this.mark;
    if (!mark || now >= mark.until || mark.retired) return false;
    return id === ICE_STITCH.id ? !mark.paid && now >= this.readyAt :
      !mark.linked?.has(id) && now >= (this.linkReadyAt.get(id) ?? 0);
  }

  /**
   * Ice Stitch's backward strip from a direct hit on the mark: identical geometry for preview and payment.
   * The strip strikes every body it touches, as a projectile does. Testing centres alone left only a
   * few units beside the outgoing shot's own collision width, so a crawler barely fitted and a
   * stalker or brute never did: any enemy close enough to be iced blocked the shot first.
   */
  private iceLane<T extends Target>(seed: T, from: Point, host: Pick<Host<T>, 'targets' | 'visible'>, inset = 0) {
    const [length, width] = ICE_STITCH.stats.map(stat => stat.value);
    const dx = from.x - seed.x, dy = from.y - seed.y, distance = Math.hypot(dx, dy);
    if (!distance) return undefined;
    const ux = dx / distance, uy = dy / distance, reach = Math.min(distance, length);
    const candidates = host.targets().flatMap(target => {
      if (target.id === seed.id || target.health <= 0 || target.arrivalProtected) return [];
      const x = target.x - seed.x, y = target.y - seed.y, along = x * ux + y * uy;
      return along > inset && along <= reach - inset && Math.abs(x * uy - y * ux) <= width / 2 + (target.radius ?? 0) - inset &&
        host.visible(seed, target) ? [{ target, along }] : [];
    }).sort((a, b) => a.along - b.along || a.target.id - b.target.id).map(entry => entry.target);
    return { candidates, width, endpoint: { x: seed.x + ux * reach, y: seed.y + uy * reach } };
  }

  /** Before tagging, rank only prospective marks with a recipient in the return strip. */
  iceSetupCandidates<T extends Target>(from: Point, host: Pick<Host<T>, 'targets' | 'visible'>) {
    return host.targets().filter(seed => seed.health > 0 && !seed.arrivalProtected &&
      this.iceLane(seed, from, host)?.candidates.length).map(seed => seed.id);
  }

  /** Furthest setup stage reached, used by the desktop simulation report. */
  iceSetupStage<T extends Target>(now: number, from: Point, host: Pick<CueHost<T>, 'targets' | 'visible' | 'cryo'>) {
    const seed = host.targets().find(t => t.id === this.markId(now) && t.health > 0 && !t.arrivalProtected);
    if (!seed || !host.cryo(seed.id)) return 'no chilled mark';
    if (!host.targets().some(t => t.id !== seed.id && t.health > 0 && !t.arrivalProtected)) return 'no second body';
    return this.iceLane(seed, from, host)?.candidates.length ? 'recipient in lane' : 'no lane';
  }

  private static stat(id: GunneryLinkId, key: string) {
    const card = stationCard(id);
    return card?.kind === 'station-link' ? card.definition.stats.find(stat => stat.key === key)!.value : 0;
  }

  private static lane<T extends Target>(origin: Point, end: Point, reach: number, width: number, candidates: readonly T[]) {
    const length = Math.hypot(end.x-origin.x,end.y-origin.y);
    if (!length) return [];
    const ux=(end.x-origin.x)/length, uy=(end.y-origin.y)/length;
    return candidates.flatMap(target => {
      const x=target.x-origin.x,y=target.y-origin.y,along=x*ux+y*uy;
      return along>0 && along<=Math.min(reach,length) && Math.abs(x*uy-y*ux)<=width/2 ? [{target,along}] : [];
    }).sort((a,b)=>a.along-b.along||a.target.id-b.target.id).map(entry=>entry.target);
  }

  /** Switchyard's two flank recipients, the same search used by the payment. */
  private static branches<T extends Target>(seed: T, from: Point, candidates: readonly T[]) {
    const range = GunneryRuntime.stat(SWITCHYARD.id, 'range');
    const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
    const targets = candidates.filter(target => distance(seed, target) <= range)
      .sort((a, b) => distance(a, seed) - distance(b, seed) || a.id - b.id);
    return [-1, 1].flatMap(sign => {
      const target = targets.find(target => sign * ((target.x - seed.x) * (from.y - seed.y) - (target.y - seed.y) * (from.x - seed.x)) > 0);
      return target ? [target] : [];
    });
  }

  /**
   * Visible setups for the live mark, seen from the marine's position. Read-only:
   * no state changes, and nothing here can make a contact pay.
   */
  cues<T extends Target>(now: number, from: Point, host: CueHost<T>): GunneryCue[] {
    const mark = this.mark;
    if (!mark || now >= mark.until || mark.retired) return [];
    const seed = host.targets().find(target => target.id === mark.id && target.health > 0);
    if (!seed || seed.arrivalProtected) return [];
    const cues: GunneryCue[] = [];
    const open = (id: GunneryLinkId) => host.owns(id) && this.ready(id, Math.max(now,
      id === ICE_STITCH.id ? this.readyAt : this.linkReadyAt.get(id) ?? 0));
    const readiness = (id: GunneryLinkId, ms: number, witness: boolean) =>
      host.canDischarge && witness && this.ready(id, now + ms) ? 'fire-now' as const : 'line-up' as const;
    let line: ReturnType<CueHost<T>['shot']> | undefined, flight: typeof line;
    const markShot = () => line ??= host.shot(seed);
    // A mark walking or flying away takes longer to reach than its present range suggests.
    const movingShot = () => flight ??= host.shot(seed, true);
    const live = (exclude: readonly number[], origin: Point) => host.targets().filter(target =>
      !exclude.includes(target.id) && target.health > 0 && !target.arrivalProtected && host.visible(origin, target));
    // A round already in the air can spend the pending gun swap on another body first, moving the mark away.
    const remarked = (ms: number) => this.swap !== undefined && host.targets().some(target => target.id !== seed.id &&
      target.health > 0 && host.incoming(target, ms, (_eta, _origin, _root, _primary, lethal, revision) =>
        !lethal && revision === this.swap, true));
    // A surviving contact after a gun swap creates a fresh mark instead of
    // paying Ice Stitch. Switchyard can settle before that refresh, on the primary.
    if (open(ICE_STITCH.id) && host.cryo(seed.id) && markShot().reaches) {
      const lane = this.iceLane(seed, from, host);
      const cap = ICE_STITCH.stats.find(stat => stat.key === 'targets')!.value;
      const shot = markShot(), ms = shot.contactMs;
      const needsRemark = this.swap !== undefined && !shot.lethal;
      const ahead = {
        visible: host.visible,
        targets: () => host.targets().map(target => host.position(target, ms)),
      };
      const projected = host.canDischarge ? this.iceLane(host.position(seed, ms), from, ahead) : undefined;
      // A body already in the strip is judged where it is heading. One that has yet to enter must be
      // clearly inside by then: a forecast that only grazes the edge misses as often as not.
      const settled = projected ? this.iceLane(host.position(seed, ms), from, ahead, ENTRY_INSET) : undefined;
      const forecastRecipients = projected?.candidates.filter(target =>
        (lane?.candidates.some(now => now.id === target.id) || settled?.candidates.some(deep => deep.id === target.id)) &&
        !host.incoming(target, ms, (_eta, _origin, _root, _primary, lethal) => lethal)) ?? [];
      const retainsRecipient = forecastRecipients.length > 0;
      const incoming = retainsRecipient && host.incoming(seed, ms, (eta, origin, root, _primary, lethal, revision) =>
        eta < ms && root !== mark.shot && (lethal || this.swap !== revision) &&
        this.ready(ICE_STITCH.id, now + eta) && host.cryo(seed.id, eta) &&
        !!this.iceLane(host.position(seed, eta), origin, {
          visible: host.visible, targets: () => host.targets().map(candidate => host.position(candidate, eta)),
        })?.candidates.length);
      if (lane && (lane.candidates.length || retainsRecipient)) {
        const iceLineUp = needsRemark ? 'fresh mark needed' : !host.canDischarge ? 'gun not ready' :
          shot.blocked || this.swap !== undefined && shot.contested ? 'shot blocked' :
          // The mark will have moved off the line, or behind another body, before the round gets there.
          !movingShot().reaches ? 'mark leaving the shot' :
          !host.cryo(seed.id, ms) ? 'chill expires before contact' :
          !this.ready(ICE_STITCH.id, now + ms) ? 'mark or link unavailable at contact' :
          incoming ? 'airborne reservation' : !retainsRecipient ? 'projected lane empty' : undefined;
        cues.push({ readiness: iceLineUp ? 'line-up' : 'fire-now', iceLineUp, ...(needsRemark ? {needsRemark:true} : {}),
          link: ICE_STITCH.id, from: { x: seed.x, y: seed.y }, to: lane.endpoint,
          width: lane.width, firingTarget: seed.id, recipients: (iceLineUp && lane.candidates.length ? lane.candidates : forecastRecipients).slice(0, cap).map(target => target.id) });
      }
    }
    if (open(SWITCHYARD.id) && host.grid(seed.id) && markShot().reaches &&
        Math.hypot(seed.x - from.x, seed.y - from.y) >= GunneryRuntime.stat(SWITCHYARD.id, 'distance')) {
      // The round, the shock deadline and each flank are all read where and when the moving contact happens.
      const shot = movingShot(), ms = shot.contactMs, due = shot.dueMs;
      const minimum = GunneryRuntime.stat(SWITCHYARD.id, 'distance');
      const branchesAt = (eta: number, origin: Point) => {
        const at = host.position(seed, eta, true);
        if (Math.hypot(at.x - origin.x, at.y - origin.y) < minimum) return [];
        return GunneryRuntime.branches(at, origin, host.targets()
          .filter(target => target.id !== seed.id && target.health > 0 && !target.arrivalProtected)
          .map(target => host.position(target, eta, true)).filter(target => host.visible(at, target)));
      };
      const lands = host.canDischarge && shot.reaches && !shot.blocked && !(this.swap !== undefined && shot.contested) &&
        // A mark about to be thrown is caught later than it looks.
        host.grid(seed.id, host.slam(seed, due) ? due + THROWN_DELAY : due) && !remarked(ms);
      const projected = (lands ? branchesAt(due, from) : []).filter(flank => {
        const body = host.targets().find(target => target.id === flank.id)!;
        return host.slam(body, due) !== 'kills' &&
          !host.incoming(body, ms, (_eta, _origin, _root, _primary, lethal) => lethal, true);
      });
      const incoming = lands && host.incoming(seed, ms, (eta, origin, root) =>
        root !== mark.shot && this.ready(SWITCHYARD.id, now + eta) && host.grid(seed.id, eta) &&
        branchesAt(eta, origin).length > 0, true);
      const needsRemark = this.swap !== undefined && !shot.primary;
      const payable = !needsRemark && !incoming && projected.length > 0;
      // Each flank is lit by its own forecast: one flank that will still be there never vouches for the other.
      // A body that moves into a flank before contact is drawn too, so its paying shot stays offered.
      const flanks = GunneryRuntime.branches(seed, from, live([seed.id], seed));
      if (payable) for (const arriving of projected) if (!flanks.some(target => target.id === arriving.id))
        flanks.push(host.targets().find(target => target.id === arriving.id)!);
      for (const target of flanks)
        cues.push({ readiness: readiness(SWITCHYARD.id, ms, payable && projected.some(flank => flank.id === target.id)),
          ...(needsRemark ? {needsRemark:true} : {}), link: SWITCHYARD.id, from: { x: seed.x, y: seed.y }, to: { x: target.x, y: target.y }, width: 0, firingTarget: seed.id, recipients: [target.id] });
    }
    if (open(PILOT_LIGHT.id) && host.thermal(seed.id)) {
      const range = GunneryRuntime.stat(PILOT_LIGHT.id, 'range');
      const next = live([seed.id], seed).filter(target => !host.burning(target.id) && Math.hypot(target.x - seed.x, target.y - seed.y) <= range)
        .sort((a, b) => Math.hypot(a.x - seed.x, a.y - seed.y) - Math.hypot(b.x - seed.x, b.y - seed.y) || a.id - b.id);
      const pilotCues: GunneryCue[] = [];
      const laneTargets = live([seed.id], seed);
      const lane = (target: T) => GunneryRuntime.lane(seed, target, range, GunneryRuntime.stat(PILOT_LIGHT.id, 'width'),
        laneTargets.filter(candidate => candidate.id !== target.id));
      const tick = (ms: number) => Math.ceil(ms/(1000/60)-1e-9);
      let bright = 0, pendingPayMs = Infinity;
      const checkedIncoming = new Map<number, number>();
      const incomingBefore = (candidate: T, before: number) => {
        if ((checkedIncoming.get(candidate.id) ?? 0) >= before) return;
        checkedIncoming.set(candidate.id, before);
        host.incoming(candidate, before, (eta, _origin, root, primary, lethal) => {
          if (!primary || tick(eta) > tick(before) || root === mark.shot || this.linkShots.get(root)?.has(PILOT_LIGHT.id) ||
              !this.ready(PILOT_LIGHT.id, now + eta) || !host.thermal(seed.id, eta) ||
              host.incomingBurn(candidate, eta) || lethal && !lane(candidate).length) return false;
          pendingPayMs = Math.min(pendingPayMs, eta);
          return false; // Examine all rounds for the earliest qualifying contact.
        }, true);
      };
      for (const target of next) {
        const shot = host.shot(target, true);
        if (!shot.primary) continue;
        // Pilot Light pays only on the round's first body. One in the way now may not step off the line
        // as its present stride suggests, and no hatch arrival may get there first.
        const clear = !shot.contested && !shot.obstructed;
        const recipients = lane(target).slice(0, GunneryRuntime.stat(PILOT_LIGHT.id, 'targets')).map(t => t.id);
        if (!shot.lethal) recipients.unshift(target.id);
        const ms = shot.contactMs;
        const thermal = host.thermal(seed.id, ms) &&
          !(host.canDischarge && host.incoming(seed, ms, (_eta, _origin, _root, _primary, lethal) => lethal, true)) &&
          !(host.canDischarge && remarked(ms));
        // The link pays once per mark, regardless of which eligible receiver catches the first shot.
        if (host.canDischarge && thermal && tick(pendingPayMs) > tick(ms)) for (const candidate of next) {
          incomingBefore(candidate, ms);
          if (tick(pendingPayMs) <= tick(ms)) break;
        }
        const incoming = tick(pendingPayMs) <= tick(ms);
        pilotCues.push({ readiness: readiness(PILOT_LIGHT.id, shot.contactMs,
          clear && !incoming && recipients.length > 0 && thermal && !host.incomingBurn(target, ms)), link: PILOT_LIGHT.id,
          from: { x: seed.x, y: seed.y }, to: { x: target.x, y: target.y }, width: 0,
          firingTarget: target.id, recipients: recipients.length ? recipients : [target.id],
          ...(recipients.length ? {} : {futile:true as const}) });
        if (pilotCues.at(-1)?.readiness === 'fire-now' && ++bright === 2) break;
      }
      const rank = (cue: GunneryCue) => cue.readiness === 'fire-now' ? 0 : cue.futile ? 2 : 1;
      cues.push(...pilotCues.sort((a, b) => rank(a) - rank(b)).slice(0, 2));
    }
    return cues;
  }

  linked<T extends Target>(
    id: Exclude<GunneryLinkId, 'ice-stitch'>, now: number, root: object, shotId: string,
    markedId: number, seed: T, from: Point,
    host: Pick<Host<T>, 'targets' | 'visible' | 'strike' | 'stagger' | 'settled'> & {
      returnContacts?: readonly number[];
      emptyReturn?(origin: Point, endpoint: Point): void;
      ignite(target: T, damage: number, duration: number): boolean;
      shock(target: T, duration: number): boolean;
      launch(target: T, velocity: Point): boolean;
      heavyStagger(target: T, duration: number): boolean;
    },
  ) {
    const mark = this.mark, card = stationCard(id);
    if (!mark || mark.id !== markedId || now >= mark.until || mark.shot === root ||
        mark.linked?.has(id) || this.linkShots.get(root)?.has(id) || now < (this.linkReadyAt.get(id) ?? 0) ||
        card?.kind !== 'station-link') return;
    const value = (key: string) => card.definition.stats.find(stat => stat.key === key)!.value;
    const recipients: number[] = [], points: Point[] = [];
    let damage = 0, outcome: string;
    const candidates = (origin: Point, exclude: readonly number[]) => host.targets().filter(target =>
      !exclude.includes(target.id) && target.health > 0 && !target.arrivalProtected && host.visible(origin, target));
    const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
    const nearest = (origin: Point, targets: T[]) => targets.sort((a,b) => distance(a,origin) - distance(b,origin) || a.id-b.id);
    const lane = (origin: Point, end: Point, reach: number, exclude: readonly number[]) => {
      return GunneryRuntime.lane(origin,end,reach,value('width'),candidates(origin,exclude));
    };
    const strike = (target: T, control?: (target: T) => boolean) => {
      const at = { x: target.x, y: target.y };
      const hit = host.strike(target,value('damage'));
      const controlled = !hit.died && !!control?.(target);
      if (hit.damage > 0 || controlled) { recipients.push(target.id); points.push(at); damage += hit.damage; }
      return { hit, controlled };
    };
    let origin: Point = seed, endpoint: Point = from;
    if (id === BANK_WARRANT.id) {
      // The input vector is the wall tangent oriented along the incoming shot.
      const neighbor = nearest(seed,candidates(seed,[seed.id]).filter(target=>distance(seed,target)<=value('range')))[0];
      const sign = neighbor && (neighbor.x-seed.x)*from.x+(neighbor.y-seed.y)*from.y<0 ? -1 : 1;
      const velocity = {x:from.x*sign*value('speed'),y:from.y*sign*value('speed')};
      let launched = false, heavy = false;
      // Too heavy to throw: the card's stagger goes through the native resisted-control status instead.
      const {controlled} = strike(seed, target => (target.resistant || target.immovable ? (heavy = host.heavyStagger(target,value('stagger'))) :
        (launched = host.launch(target,velocity)) || host.stagger(target,value('stagger'))));
      endpoint = {x:seed.x+velocity.x*.15,y:seed.y+velocity.y*.15};
      outcome = launched ? 'Banked target' : heavy ? 'Staggered heavy target' : controlled ? 'Staggered target' : 'Hit target';
    } else if (id === PILOT_LIGHT.id) {
      const marked = host.targets().find(target=>target.id===markedId && target.health>0);
      if (!marked || seed.id===markedId || distance(marked,seed)>value('range') || !host.visible(marked,seed)) return;
      origin=marked; endpoint=seed;
      const at = { x: seed.x, y: seed.y };
      const lit = host.ignite(seed,value('tickDamage'),value('burn'));
      for (const target of lane(marked,seed,value('range'),[markedId,seed.id])) {
        strike(target);
        if (recipients.length>=value('targets')) break;
      }
      outcome = recipients.length ? `Scorched ${recipients.length} in line` : 'Lit next target';
      if (lit) { recipients.push(seed.id); points.push(at); }
    } else if (id === SWITCHYARD.id) {
      if (distance(seed,from)<value('distance')) return;
      for (const target of GunneryRuntime.branches(seed, from, candidates(seed,[seed.id])))
        strike(target,target=>host.shock(target,value('shock')));
      outcome = `Branched to ${recipients.length}`;
    } else {
      const receivers = lane(seed,from,value('length'),[seed.id]);
      for (const target of receivers) strike(target,target=>host.stagger(target,value('stagger')));
      const length = distance(seed, from), reach = Math.min(length, value('length'));
      if (length) endpoint = { x: seed.x + (from.x - seed.x) / length * reach, y: seed.y + (from.y - seed.y) / length * reach };
      outcome = `Returned through ${recipients.length}`;
      if (!receivers.length) {
        const live = host.targets().filter(target=>target.health>0 && !target.arrivalProtected);
        const last = live.find(target=>target.id===seed.id) ??
          host.returnContacts?.slice().reverse().map(contact=>live.find(target=>target.id===contact)).find(Boolean);
        if (last) {
          strike(last,target=>host.stagger(target,value('stagger')));
          outcome = last.id===markedId ? 'Rebounded into mark' : 'Rebounded into rear target';
        }
      }
      if (!recipients.length) host.emptyReturn?.(origin,endpoint);
    }
    if (!recipients.length) return;
    (mark.linked ??= new Set()).add(id);
    const paid = this.linkShots.get(root) ?? new Set<GunneryLinkId>();
    paid.add(id);
    this.linkShots.set(root,paid);
    this.linkReadyAt.set(id,now+value('cooldown'));
    host.settled({link:id,shotId,origin:{x:origin.x,y:origin.y},endpoint:{x:endpoint.x,y:endpoint.y},recipients,points,chilled:0,damage,outcome});
  }

  direct<T extends Target>(now: number, revision: number, shot: object, shotId: string, from: Point, seed: T,
    survived: boolean, witnessedChill: boolean, linked: boolean, host: Host<T>) {
    if (seed.arrivalProtected) return;
    if (this.swap === revision && survived) {
      this.swap = undefined;
      this.mark = { id: seed.id, shot, until: now + SPOTTER_SIGHT.stats[0].value, staggered: false, paid: false };
      host.marked(seed);
      return;
    }
    const mark = this.mark;
    if (!mark || mark.id !== seed.id || now >= mark.until || mark.shot === shot) return;
    if (survived && !mark.staggered) {
      if (seed.resistant || seed.immovable) {
        mark.staggered = true;
        host.resisted(seed);
      } else if (host.stagger(seed, SPOTTER_SIGHT.stats[1].value)) mark.staggered = true;
    }

    if (!survived) mark.retired = true;
    if (!linked || !witnessedChill || mark.paid || now < this.readyAt) return;
    const [, , damage, chill, cap, cooldown] = ICE_STITCH.stats.map(stat => stat.value);
    const lane = this.iceLane(seed, from, host);
    if (!lane) return;
    const recipients: number[] = [], points: Point[] = [];
    let applied = 0, chilled = 0;
    for (const target of lane.candidates) {
      const at = { x: target.x, y: target.y };
      const hit = host.strike(target, damage);
      if (hit.damage <= 0) continue;
      if (!hit.died) { host.chill(target, chill); chilled++; }
      applied += hit.damage;
      recipients.push(target.id);
      points.push(at);
      if (recipients.length === cap) break;
    }
    if (!recipients.length) return;
    mark.paid = true;
    this.readyAt = now + cooldown;
    host.settled({link: ICE_STITCH.id, shotId, origin: {x: seed.x, y: seed.y},
      endpoint: lane.endpoint, recipients, points, chilled, damage: applied});
  }
}
