import * as T from 'three';

type Point = {x:number;y:number};
type Cue = Readonly<{firingTarget:number;readiness:'line-up'|'fire-now';link:string;from:Point;to:Point;width:number;recipients:readonly number[]}>;
/** Read-only Spotter Sight view from the simulation (`DepthGame.gunneryView`). */
export type GunneryMarkView = Readonly<{id:number;now:number;resistant:boolean;spent:boolean;remainingMs:number;lifetimeMs:number;cues:readonly Cue[]}>;
export type MarkAnchor = Readonly<Point & {height:number;radius:number}>;

/** Gunnery #b8c5cc for the sight itself; each link setup uses its partner Division's colour. */
const GUNNERY = 0xb8c5cc;
const PARTNER: Record<string,number> = {'ice-stitch':0x7fd6ff,'pilot-light':0xff7a2e,switchyard:0xb79cff};
const SLOTS = 5;
/** Dim setup hints fade after SHOW. A ready shot stays visible while it can pay. */
const SHOW = 1.8, FADE = .4, REARM = .6, HOLD = .25;

type Slot = {group:T.Group;fill:T.Mesh;edges:[T.Mesh,T.Mesh];end:T.Mesh};
type CueState = {age:number;absent:number;mark:number;readiness:Cue['readiness']};

const basic = (color:number, opacity:number) => new T.MeshBasicMaterial({color, transparent:true, opacity,
  side:T.DoubleSide, depthTest:false, depthWrite:false, toneMapped:false});

/** Four sight corners: distinct from Support's white Return Tap diamond above the head. */
function bracketGeometry() {
  const arm = .42, thick = .075, positions:number[] = [], index:number[] = [];
  const quad = (x0:number,y0:number,x1:number,y1:number) => {
    const base = positions.length/3;
    positions.push(x0,y0,0, x1,y0,0, x1,y1,0, x0,y1,0);
    index.push(base,base+1,base+2, base,base+2,base+3);
  };
  for (const sx of [-1,1]) for (const sy of [-1,1]) {
    quad(Math.min(sx, sx-sx*arm), Math.min(sy, sy-sy*thick), Math.max(sx, sx-sx*arm), Math.max(sy, sy-sy*thick));
    quad(Math.min(sx, sx-sx*thick), Math.min(sy, sy-sy*arm), Math.max(sx, sx-sx*thick), Math.max(sy, sy-sy*arm));
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  return geometry;
}

/**
 * Spotter Sight presenter. The simulation owns the mark, its lifetime and every payment; this
 * only follows the live marked actor and briefly shows a link setup that the next shot could use.
 */
export class StationMarkers {
  private readonly bracket = new T.Mesh(bracketGeometry(), basic(GUNNERY, .95));
  private readonly plane = new T.PlaneGeometry(1, 1);
  private readonly ring = new T.RingGeometry(.26, .36, 20);
  private readonly slots:Slot[] = [];
  private readonly cues = new Map<string,CueState>();
  private markId?:number;
  private lockAge = 0;
  private lastNow?:number;

  constructor(scene:T.Scene) {
    this.bracket.visible = false;
    this.bracket.renderOrder = 21;
    scene.add(this.bracket);
    for (let i = 0; i < SLOTS; i++) {
      const group = new T.Group();
      const fill = new T.Mesh(this.plane, basic(GUNNERY, .2));
      const edges:[T.Mesh,T.Mesh] = [new T.Mesh(this.plane, basic(GUNNERY, .85)), new T.Mesh(this.plane, basic(GUNNERY, .85))];
      const end = new T.Mesh(this.ring, basic(GUNNERY, .85));
      for (const mesh of [fill, ...edges, end]) { mesh.rotation.x = -Math.PI/2; mesh.renderOrder = 20; }
      group.add(fill, ...edges);
      group.visible = false; end.visible = false;
      scene.add(group, end);
      this.slots.push({group, fill, edges, end});
    }
  }

  /** Animation runs on simulation time, so pause and fixed-step captures show the same frames as play. */
  update(view:GunneryMarkView|undefined, anchor:(id:number)=>MarkAnchor|undefined, unit:number, camera:T.Camera) {
    const target = view && view.remainingMs > 0 ? anchor(view.id) : undefined;
    if (!view || !target) { this.markId = this.lastNow = undefined; this.bracket.visible = false; this.hideCues(); this.cues.clear(); return; }
    const dt = Math.min(.1, Math.max(0, (view.now - (this.lastNow ?? view.now)) / 1000));
    this.lastNow = view.now;
    if (view.id !== this.markId) { this.markId = view.id; this.lockAge = 0; this.cues.clear(); }
    this.lockAge += dt;
    // Lock-in: the corners close onto a newly marked actor, then sit at body size.
    const lock = Math.min(1, this.lockAge / .18), size = Math.max(.55, target.radius / unit * 1.35) * (1 + (1 - lock) * .7);
    this.bracket.visible = true;
    this.bracket.position.set(target.x / unit, Math.max(.55, target.height * .55), target.y / unit);
    this.bracket.quaternion.copy(camera.quaternion);
    if (view.resistant) this.bracket.rotateZ(Math.PI / 4);
    this.bracket.scale.setScalar(size);
    // The last 0.9 s breathes on a smooth curve so expiry is readable without a frame-rate strobe.
    const ending = Math.max(0, 1 - view.remainingMs / 900);
    (this.bracket.material as T.MeshBasicMaterial).opacity = (view.spent ? .28 : .95) * (1 - ending * (.35 + .3 * Math.cos(this.lockAge * 14)));
    this.drawCues(view, unit, dt);
  }

  /** One Ice Stitch lane per mark; a line cue belongs to the enemy that would pay, whatever the lane order. */
  private static key(cue:Cue) {
    return cue.link === 'ice-stitch' ? cue.link :
      cue.link + ':' + (cue.link === 'pilot-light' ? cue.firingTarget : cue.recipients[0]);
  }

  private drawCues(view:GunneryMarkView, unit:number, dt:number) {
    // Mark-first priority: the cool return strip wins over branches at the mark.
    // A branch then owns its endpoints so an orange firing prompt can't cover it.
    const cues:Cue[] = [];
    for (const cue of [...view.cues].sort((a,b) => Number(b.readiness === 'fire-now') - Number(a.readiness === 'fire-now'))) {
      if (cues.some(other => other.link !== cue.link &&
        (other.firingTarget === cue.firingTarget ||
          other.recipients.includes(cue.firingTarget) && cue.recipients.includes(other.firingTarget)))) continue;
      cues.push(cue);
    }
    const present = new Map(cues.map(cue => [StationMarkers.key(cue), cue.readiness]));
    for (const [key, readiness] of present) if (!this.cues.has(key)) this.cues.set(key, {age:0, absent:0, mark:view.id, readiness});
    for (const [key, state] of this.cues) {
      const readiness = present.get(key);
      if (readiness) {
        if (state.readiness !== readiness) state.age = 0;
        state.readiness = readiness;
        state.absent = 0;
        state.age += dt;
      } else if ((state.absent += dt) >= Math.max(REARM, HOLD)) this.cues.delete(key);
    }
    let slot = 0;
    for (const cue of cues) {
      const state = this.cues.get(StationMarkers.key(cue));
      if (!state || slot >= SLOTS) continue;
      const alpha = cue.readiness === 'fire-now' ? 1 : Math.max(0, Math.min(1, (SHOW + FADE - state.age) / FADE));
      if (alpha <= 0) continue;
      this.drawSlot(this.slots[slot++], cue, unit, alpha);
    }
    for (; slot < SLOTS; slot++) { this.slots[slot].group.visible = false; this.slots[slot].end.visible = false; }
  }

  private drawSlot({group, fill, edges, end}:Slot, cue:Cue, unit:number, alpha:number) {
    const color = PARTNER[cue.link] ?? GUNNERY;
    const ax = cue.from.x / unit, az = cue.from.y / unit, bx = cue.to.x / unit, bz = cue.to.y / unit;
    const length = Math.hypot(bx - ax, bz - az);
    if (length < 1e-3) { group.visible = false; end.visible = false; return; }
    group.visible = true;
    group.position.set((ax + bx) / 2, .07, (az + bz) / 2);
    group.rotation.set(0, -Math.atan2(bz - az, bx - ax), 0);
    const width = cue.width / unit, lane = width > 0;
    fill.visible = lane;
    fill.scale.set(length, Math.max(width, .01), 1);
    edges.forEach((edge, i) => {
      edge.position.set(0, .002, lane ? (i ? 1 : -1) * width / 2 : 0);
      edge.scale.set(length, (lane ? .06 : .085) * (cue.readiness === 'fire-now' ? 1.65 : 1), 1);
      edge.visible = lane || i === 0;
    });
    for (const mesh of [fill, ...edges]) (mesh.material as T.MeshBasicMaterial).color.setHex(color);
    if (cue.readiness === 'line-up') alpha *= .45;
    (fill.material as T.MeshBasicMaterial).opacity = .2 * alpha;
    for (const edge of edges) (edge.material as T.MeshBasicMaterial).opacity = .85 * alpha;
    // A line's ring sits on the enemy that would pay; a lane shows its recipients inside the strip.
    end.visible = !lane;
    end.position.set(bx, .075, bz);
    (end.material as T.MeshBasicMaterial).color.setHex(color);
    (end.material as T.MeshBasicMaterial).opacity = .85 * alpha;
  }

  private hideCues() { for (const slot of this.slots) { slot.group.visible = false; slot.end.visible = false; } }

  dispose() {
    const meshes = [this.bracket, ...this.slots.flatMap(slot => [slot.fill, ...slot.edges, slot.end])];
    for (const slot of this.slots) { slot.group.removeFromParent(); slot.end.removeFromParent(); }
    this.bracket.removeFromParent();
    this.bracket.geometry.dispose();
    this.plane.dispose();
    this.ring.dispose();
    for (const mesh of meshes) (mesh.material as T.Material).dispose();
  }
}
