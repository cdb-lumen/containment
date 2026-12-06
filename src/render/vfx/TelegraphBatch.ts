import * as T from 'three';

export type TelegraphShape = 'circle' | 'cone' | 'line' | 'wall' | 'shockwave';
/** All distances are world units; angle is clockwise from +X in the XZ plane. */
export type Telegraph = {
  shape: TelegraphShape;
  x: number;
  z: number;
  radius?: number;
  length?: number;
  width?: number;
  angle?: number;
  /** Cone's full angle in radians (not its half angle). */
  arc?: number;
  progress?: number;
  color?: T.ColorRepresentation;
  opacity?: number;
};
const SHAPES: Record<TelegraphShape, number> = { circle: 0, cone: 1, line: 2, wall: 2, shockwave: 3 };
const vertex = `attribute vec4 telegraph; attribute vec4 appearance;
varying vec2 local; varying vec4 data; varying vec4 ink;
void main(){local=uv*2.0-1.0;data=telegraph;ink=appearance;
gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0);}`;
const fragment = `varying vec2 local;varying vec4 data;varying vec4 ink;
void main(){
float phase=length(local);
if(data.x<1.5){
  if(phase>1.0)discard;
  if(data.x>.5&&abs(atan(local.y,local.x))>data.z*.5)discard;
}else if(data.x<2.5){
  phase=local.x*.5+.5;
}else if(phase>1.0)discard;
float urgency=smoothstep(.45,.9,data.y);
float sweep=1.0-smoothstep(.012,.045,abs(phase-data.y));
float a=max(mix(.012,.075,urgency),sweep*urgency*.34)*data.w*ink.a;
if(a<.005)discard;
gl_FragColor=vec4(ink.rgb*(.82+sweep*.18),a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

/** One draw for all ground warnings. Explicit dimensions never grow beyond the hit shape. */
export class TelegraphBatch {
  readonly mesh: T.InstancedMesh;
  private readonly dummy = new T.Object3D();
  private readonly color = new T.Color();
  private readonly live: Uint8Array;
  private readonly shapes: T.InstancedBufferAttribute;
  private readonly inks: T.InstancedBufferAttribute;
  private next = 0;

  constructor(scene: T.Object3D, readonly capacity = 32) {
    this.live = new Uint8Array(capacity);
    const geometry = new T.PlaneGeometry(2, 2);
    this.shapes = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage);
    this.inks = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('telegraph', this.shapes);
    geometry.setAttribute('appearance', this.inks);
    const material = new T.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment,
      transparent: true, depthWrite: false, depthTest:true, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
    this.mesh = new T.InstancedMesh(geometry, material, capacity);
    this.mesh.name = 'ground-telegraphs';
    // Keep the public world-batch order above friendly ground boundaries (18).
    // Active combat warnings use the depth-tested AttackEffects union.
    this.mesh.renderOrder = 20;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.count = 0;
    scene.add(this.mesh);
  }

  /** Bounded circular allocation. Retain the returned slot only for the warning's lifetime. */
  add(effect: Telegraph): number {
    const slot = this.next++ % this.capacity;
    this.live[slot] = 1;
    this.set(slot, effect);
    return slot;
  }

  set(slot: number, effect: Telegraph): void {
    if (slot < 0 || slot >= this.capacity || !this.live[slot]) return;
    const round = effect.shape === 'circle' || effect.shape === 'cone' || effect.shape === 'shockwave';
    const radius = Math.max(0, effect.radius ?? 1);
    const length = Math.max(0, effect.length ?? radius * 2);
    const angle = effect.angle ?? 0;
    this.dummy.position.set(effect.x, .035, effect.z);
    // Rectangular hit shapes start at the origin; round hit shapes are centered on it.
    if (!round) { this.dummy.position.x += Math.cos(angle) * length * .5; this.dummy.position.z += Math.sin(angle) * length * .5; }
    this.dummy.rotation.set(-Math.PI / 2, 0, -angle);
    this.dummy.scale.set(round ? radius : length * .5, round ? radius : Math.max(0, effect.width ?? 1) * .5, 1);
    this.dummy.updateMatrix();
    this.mesh.setMatrixAt(slot, this.dummy.matrix);
    this.shapes.setXYZW(slot, SHAPES[effect.shape], T.MathUtils.clamp(effect.progress ?? 0, 0, 1), T.MathUtils.clamp(effect.arc ?? Math.PI / 2, 0, Math.PI * 2), 1);
    this.color.set(effect.color ?? 0xb84a32);
    this.inks.setXYZW(slot, this.color.r, this.color.g, this.color.b, effect.opacity ?? 1);
    this.mesh.count = Math.max(this.mesh.count, slot + 1);
    this.flush();
  }

  progress(slot: number, progress: number): void {
    if (this.live[slot]) { this.shapes.setY(slot, T.MathUtils.clamp(progress, 0, 1)); this.shapes.needsUpdate = true; }
  }

  remove(slot: number): void {
    if (slot < 0 || slot >= this.capacity) return;
    this.live[slot] = 0;
    this.shapes.setW(slot, 0);
    this.shapes.needsUpdate = true;
  }

  private flush(): void { this.mesh.instanceMatrix.needsUpdate = true; this.shapes.needsUpdate = true; this.inks.needsUpdate = true; }
  clear(): void { this.live.fill(0); this.shapes.array.fill(0); this.shapes.needsUpdate = true; this.mesh.count = this.next = 0; }
  dispose(): void { this.clear(); this.mesh.geometry.dispose(); (this.mesh.material as T.Material).dispose(); this.mesh.removeFromParent(); }
}
