import * as T from 'three';
import { ABILITY_CATALOG } from '../../game/abilities/catalog';
import { ELEMENT_COLORS, UNIT } from './types';

export type PlacementAbility = 'glacier' | 'napalm-charge' | 'tesla-pylon' | 'bulwark';
export type PlacementPreviewPoint = { x: number; y: number; valid: boolean; radius?: number; length?: number };
/** Simulation coordinates; optional points describe the native twin/triplet augment placements. */
export type PlacementPreviewState = {
  ability: PlacementAbility;
  x: number;
  y: number;
  angle: number;
  valid: boolean;
  /** Pointer presence alone stays idle; only a held placement key or denial emphasizes it. */
  intent?: 'idle' | 'aiming' | 'denied';
  reason?: string;
  points?: readonly PlacementPreviewPoint[];
  pointCount?: number;
  viseAngle?: number;
};

const vertex = `attribute vec4 preview;attribute vec3 tint;
varying vec2 local;varying vec2 symbol;varying vec4 data;varying vec3 color;
void main(){local=uv*2.-1.;data=preview;color=tint;
// Place the upright validity glyph away from the native cursor, within the footprint.
vec2 marker=preview.x<.5?vec2(.55,0.):vec2(.45,0.);
symbol=(modelViewMatrix*instanceMatrix*vec4(position.xy-marker,0.,0.)).xy/.9;
gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`;
const fragment = `varying vec2 local;varying vec2 symbol;varying vec4 data;varying vec3 color;
float stroke(vec2 p,vec2 a,vec2 b){vec2 d=b-a;return 1.-smoothstep(.035,.060,length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.)));}
void main(){
 vec2 p=local;
 if(data.x>1.5){
   vec2 q=vec2(abs(p.x),p.y);
   float jaw=max(stroke(q,vec2(.70,-.65),vec2(.70,.65)),max(stroke(q,vec2(.47,.65),vec2(.70,.65)),stroke(q,vec2(.47,-.65),vec2(.70,-.65))));
   float pin=1.-smoothstep(.07,.12,length(p));
   gl_FragColor=vec4(mix(color,vec3(.8,.96,1.),pin),max(jaw,pin)*.72);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
   return;
 }
 float edge;float along;
 if(data.x<.5){float r=length(p);if(r>1.)discard;edge=smoothstep(.985,.997,r);along=atan(p.y,p.x)/6.283185;}
 else{float r=max(abs(p.x),abs(p.y));edge=smoothstep(.95,.985,r);along=p.x*.5;}
 float dash=step(.32,fract(along*data.z));
 if(data.x>.5&&abs(p.x)>.95)dash=1.;
 float invalid=1.-data.y;
 // A static check/blocked glyph identifies a planning footprint without attack hatching.
 float cross=max(stroke(symbol,vec2(-.16,-.16),vec2(.16,.16)),stroke(symbol,vec2(-.16,.16),vec2(.16,-.16)));
 float check=max(stroke(symbol,vec2(-.19,.01),vec2(-.045,-.13)),stroke(symbol,vec2(-.045,-.13),vec2(.20,.18)));
 float glyph=mix(check,cross,invalid);
 float mark=max(edge*dash,glyph*.9);
 float backing=max(edge*dash,glyph)*.45;
 if(backing<.01)discard;
 gl_FragColor=vec4(mix(vec3(.012,.022,.028),color,mark),max(mark,backing)*min(.30,data.w));
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;

/** One pooled draw, prepared with the other ability materials; no textures or per-press GPU work. */
export class PlacementPreview {
  readonly mesh: T.InstancedMesh;
  private readonly data = new T.InstancedBufferAttribute(new Float32Array(16), 4).setUsage(T.DynamicDrawUsage);
  private readonly tint = new T.InstancedBufferAttribute(new Float32Array(12), 3).setUsage(T.DynamicDrawUsage);
  private readonly dummy = new T.Object3D();
  private readonly color = new T.Color();
  private state: PlacementPreviewState | null = null;
  private disposed = false;

  constructor(root: T.Object3D) {
    const geometry = new T.PlaneGeometry(2, 2);
    geometry.setAttribute('preview', this.data);
    geometry.setAttribute('tint', this.tint);
    const material = new T.ShaderMaterial({
      name: 'ability-placement-preview', vertexShader: vertex, fragmentShader: fragment,
      transparent: true, depthTest: true, depthWrite: false, side: T.DoubleSide,
    });
    material.forceSinglePass = true;
    this.mesh = new T.InstancedMesh(geometry, material, 4);
    this.mesh.name = 'ability-placement-preview';
    this.mesh.renderOrder = -2;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.count = 0;
    root.add(this.mesh);
  }

  /** Copy/update the caller's pooled state; invalid numeric input clears the preview. */
  set(value: PlacementPreviewState | null): void {
    if (this.disposed) return;
    this.state = value && Number.isFinite(value.x) && Number.isFinite(value.y) && Number.isFinite(value.angle) ? value : null;
    this.update(0, false, true);
  }

  /** The footprint is deliberately still under reduced motion and while aiming. */
  update(_time: number, _reducedMotion: boolean, visible = true): void {
    const state = this.state;
    this.mesh.count = 0;
    if (this.disposed || !state || !visible) return;
    const definition = ABILITY_CATALOG[state.ability], shape = definition?.shape;
    if (!shape || shape.kind !== 'circle' && shape.kind !== 'wall') return;
    const count = Math.min(3, Math.max(0, state.pointCount ?? state.points?.length ?? 1));
    for (let i = 0; i < count; i++) {
      const point = state.points?.[i] ?? state;
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
      const valid = point.valid;
      const wallHalfLength = shape.kind === 'wall' ? ((point as PlacementPreviewPoint).length ?? shape.length) / UNIT / 2 : 0;
      const radius = shape.kind === 'circle' ? (state.ability === 'tesla-pylon' ? ((point as PlacementPreviewPoint).radius && (point as PlacementPreviewPoint).radius! <= 18 ? (point as PlacementPreviewPoint).radius! : 18) : (point as PlacementPreviewPoint).radius ?? shape.radius) / UNIT : 0;
      this.dummy.position.set(point.x / UNIT, .042, point.y / UNIT);
      // Walls are centered at the target and perpendicular to the native facing.
      this.dummy.rotation.set(-Math.PI / 2, 0, -state.angle - Math.PI / 2);
      this.dummy.scale.set(shape.kind === 'wall' ? wallHalfLength : radius,
        shape.kind === 'wall' ? shape.thickness / UNIT / 2 : radius, 1);
      this.dummy.updateMatrix();
      const slot = this.mesh.count++;
      this.mesh.setMatrixAt(slot, this.dummy.matrix);
      this.data.setXYZW(slot, shape.kind === 'wall' ? 1 : 0, +valid, state.ability === 'tesla-pylon' || shape.kind === 'wall' ? 12 : 28,
        state.intent === 'denied' ? .72 : state.intent === 'aiming' ? .5 : .12);
      this.color.set(ELEMENT_COLORS[definition.element]);
      this.tint.setXYZ(slot, this.color.r, this.color.g, this.color.b);
    }
    if(state.valid&&Number.isFinite(state.viseAngle)){
      const slot=this.mesh.count++;
      this.dummy.position.set(state.x/UNIT,.048,state.y/UNIT);
      this.dummy.rotation.set(-Math.PI/2,0,-state.viseAngle!);
      this.dummy.scale.set(135/UNIT,45/UNIT,1);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(slot,this.dummy.matrix);
      this.data.setXYZW(slot,2,1,0,0);
      this.color.set('#ffb454');
      this.tint.setXYZ(slot,this.color.r,this.color.g,this.color.b);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.data.needsUpdate = this.tint.needsUpdate = true;
  }

  clear(): void { this.state = null; this.mesh.count = 0; }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clear(); this.mesh.geometry.dispose(); (this.mesh.material as T.Material).dispose(); this.mesh.removeFromParent();
  }
}
