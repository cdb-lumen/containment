import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

type Point3=[number,number,number];

/** Original props use room units throughout, including height. One matte
 * vertex-colour batch per incident keeps individual rods and folds cheap. */
export class IncidentPieces {
  parts:T.BufferGeometry[]=[];
  add(g:T.BufferGeometry,color:number):void {
    const geo=g.index?g.toNonIndexed():g;
    if(g!==geo)g.dispose();
    const p=geo.getAttribute('position'),rgb=new T.Color(color),colors=new Float32Array(p.count*3);
    for(let i=0;i<p.count;i++)rgb.toArray(colors,i*3);
    geo.setAttribute('color',new T.BufferAttribute(colors,3));geo.deleteAttribute('uv');
    this.parts.push(geo);
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,color:number,yaw=0,roll=0):void {
    const g=new T.BoxGeometry(w,h,d);
    g.rotateZ(roll);g.rotateY(yaw);g.translate(x,y,z);this.add(g,color);
  }
  rod(a:Point3,b:Point3,r:number,color:number):void {
    const from=new T.Vector3(...a),to=new T.Vector3(...b),v=to.clone().sub(from);
    const g=new T.CylinderGeometry(r,r,v.length(),8);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize()));
    g.translate(...from.lerp(to,.5).toArray());this.add(g,color);
  }
  face(points:Point3[],color:number):void {
    const vertices:number[]=[];
    for(let i=1;i+1<points.length;i++)vertices.push(...points[0],...points[i],...points[i+1]);
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.computeVertexNormals();this.add(g,color);
  }
  finish(root:T.Group,id:string,x:number,z:number,finish?:T.Material,cutParts=false):T.Mesh {
    const geometry=mergeGeometries(this.parts,false)!;
    // Cut individual parts so a low trailing strip cannot hide a distant raised hinge.
    if(cutParts||['passenger-vault','ejected-leaf','folded-rib','torn-pallet'].includes(id)){
      let start=0;
      geometry.userData.cutawayRanges=this.parts.map(part=>{
        part.computeBoundingBox();
        const bounds=part.boundingBox!.clone();
        bounds.min.multiplyScalar(1/32);bounds.max.multiplyScalar(1/32);
        const end=start+part.attributes.position.count,range={start,end,bounds};
        start=end;return range;
      });
      geometry.setIndex(Array.from({length:start},(_,i)=>i));
      geometry.index!.setUsage(T.DynamicDrawUsage);
    }
    if(id.startsWith('lane-machine-')){
      const normals=geometry.attributes.normal,colors=geometry.attributes.color;
      for(let i=0;i<colors.count;i++){
        const gain=1+.38*Math.max(0,normals.getY(i));
        colors.setXYZ(i,Math.min(1,colors.getX(i)*gain),Math.min(1,colors.getY(i)*gain),Math.min(1,colors.getZ(i)*gain));
      }
    }
    const laneContactBounds=id.startsWith('lane-machine-')?this.parts.flatMap(part=>{
      part.computeBoundingBox();const box=part.boundingBox!;
      if(box.max.y<3||box.min.y>29||(box.max.x-box.min.x)*(box.max.z-box.min.z)<145)return [];
      const bounds=box.clone();bounds.min.multiplyScalar(1/32);bounds.max.multiplyScalar(1/32);return [bounds];
    }):undefined;
    this.parts.forEach(g=>g.dispose());geometry.scale(1/32,1/32,1/32);
    const material=finish??new T.MeshStandardMaterial({vertexColors:true,roughness:.86,metalness:.18,side:T.DoubleSide});
    material.userData.actorMaterial=true;
    const mesh=new T.Mesh(geometry,material);mesh.name='inc13-'+id;mesh.position.set(x/32,0,z/32);
    if(laneContactBounds)mesh.userData.laneContactBounds=laneContactBounds;
    mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);return mesh;
  }
}
