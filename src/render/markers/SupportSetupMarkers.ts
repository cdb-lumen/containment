import * as T from 'three';

type Point = {x:number;y:number};
type Anchor = Point & {height:number};

/** Pooled hints. Simulation owns the windows and all combat settlement. */
export class SupportSetupMarkers {
  private readonly salvage = this.ring(0xe8fbff, .47, .58, 4);
  private readonly mark = this.ring(0xe8fbff, .43, .52, 4);

  private readonly riposte = this.ring(0xe8fbff, .43, .56, 3);
  private readonly front = this.ring(0xe8fbff, .35, .43, 6);
  private readonly rear = this.ring(0xe8fbff, .26, .33, 6);
  private readonly lane = new T.Mesh(new T.PlaneGeometry(1, .06),
    new T.MeshBasicMaterial({color:0xe8fbff,side:T.DoubleSide,depthTest:false,depthWrite:false,toneMapped:false}));
  private readonly returns = Array.from({length:8},()=>{
    const mesh=new T.Mesh(new T.PlaneGeometry(1,.045),
      new T.MeshBasicMaterial({color:0xe8fbff,transparent:true,side:T.DoubleSide,depthWrite:false,toneMapped:false}));
    mesh.visible=false;
    const accent=this.ring(0xe8fbff,.57,.65,6);
    accent.material.transparent=true;
    return {mesh,accent,hasAccent:false,age:Infinity,from:new T.Vector3(),to:new T.Vector3()};
  });
  private returnCursor=0;
  private readonly a = new T.Vector3();
  private readonly b = new T.Vector3();
  private readonly forward = new T.Vector3();
  private readonly forwardQuaternion = new T.Quaternion();

  constructor(scene:T.Scene) {
    this.riposte.material.transparent = true;
    this.salvage.rotation.x = -Math.PI / 2;
    this.lane.visible = false;
    this.lane.renderOrder = 19;
    scene.add(this.salvage, this.mark, this.riposte, this.front, this.rear, this.lane, ...this.returns.flatMap(line=>[line.mesh,line.accent]));
  }

  private ring(color:number, inner:number, outer:number, segments:number) {
    const mesh = new T.Mesh(new T.RingGeometry(inner, outer, segments),
      new T.MeshBasicMaterial({color, side:T.DoubleSide, depthTest:false, depthWrite:false, toneMapped:false}));
    mesh.visible = false;
    mesh.renderOrder = 20;
    return mesh;
  }

  private place(mesh:typeof this.mark, target:Anchor|undefined, unit:number, camera:T.Camera, lift:number, rotation=0) {
    mesh.visible = !!target;
    if (!target) return;
    mesh.position.set(target.x/unit, target.height+lift, target.y/unit);
    mesh.quaternion.copy(camera.quaternion);
    mesh.rotateZ(rotation);
  }

  update(site:Point|undefined, target:Anchor|undefined, unit:number, camera:T.Camera,
    riposte?:Anchor & {fireNow:boolean}, alignment?:{front:Anchor;rear:Anchor}) {
    this.salvage.visible = !!site;
    if (site) this.salvage.position.set(site.x/unit, .12, site.y/unit);
    this.place(this.mark,target,unit,camera,.36,Math.PI/4);
    this.place(this.riposte,riposte,unit,camera,.49,Math.PI/2);
    this.riposte.material.opacity = riposte?.fireNow ? 1 : .28;
    this.place(this.front,alignment?.front,unit,camera,.36);
    this.place(this.rear,alignment?.rear,unit,camera,.36);
    this.lane.visible = !!alignment;
    if (alignment) {
      this.a.copy(this.front.position);
      this.b.copy(this.rear.position);
      const span=this.b.sub(this.a);
      camera.getWorldDirection(this.forward);
      span.addScaledVector(this.forward,-span.dot(this.forward));
      this.lane.position.copy(this.a).addScaledVector(span,.5);
      this.lane.scale.x=Math.max(0,span.length()-.8);
      // The line's wide face stays in the camera plane.
      this.lane.quaternion.copy(camera.quaternion);
      span.applyQuaternion(this.forwardQuaternion.copy(camera.quaternion).invert());
      this.lane.rotateZ(Math.atan2(span.y,span.x));
    }
  }

  returnTracer(x:number,y:number,targetX:number,targetY:number,unit:number,accent?:Point) {
    const line=this.returns[this.returnCursor++%this.returns.length];
    line.age=0;
    line.from.set(x/unit,.8,y/unit);
    line.to.set(targetX/unit,.8,targetY/unit);
    line.hasAccent=!!accent;
    if(accent)line.accent.position.set(accent.x/unit,.8,accent.y/unit);
  }

  updateReturns(dt:number,camera:T.Camera,roomVisible:boolean) {
    for(const line of this.returns){
      line.age=roomVisible?line.age+dt:Infinity;
      const t=line.age/.22;
      line.mesh.visible=t<1;
      const pulse=line.age/.30;
      line.accent.visible=line.hasAccent&&pulse<1;
      if(line.accent.visible){
        line.accent.quaternion.copy(camera.quaternion);
        line.accent.scale.setScalar(.85+1.1*pulse);
        line.accent.material.opacity=1-pulse*pulse;
      }
      if(!line.mesh.visible)continue;
      this.a.copy(line.from).lerp(line.to,t*.75);
      this.b.copy(line.from).lerp(line.to,Math.min(1,.2+t));
      const span=this.b.sub(this.a);
      camera.getWorldDirection(this.forward);
      span.addScaledVector(this.forward,-span.dot(this.forward));
      line.mesh.position.copy(this.a).addScaledVector(span,.5);
      line.mesh.scale.x=span.length();
      line.mesh.material.opacity=.42*(1-t*t);
      line.mesh.quaternion.copy(camera.quaternion);
      span.applyQuaternion(this.forwardQuaternion.copy(camera.quaternion).invert());
      line.mesh.rotateZ(Math.atan2(span.y,span.x));
    }
  }

  clearReturns() {
    for(const line of this.returns){line.age=Infinity;line.mesh.visible=false;line.accent.visible=false;}
  }

  dispose() {
    for (const mesh of [this.salvage,this.mark,this.riposte,this.front,this.rear,this.lane,...this.returns.flatMap(line=>[line.mesh,line.accent])]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}
