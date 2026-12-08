import {applySurfacePolygonOffset} from './surfaceDepthLayers';
import {Mesh,MeshStandardMaterial,type Group,type BufferGeometry} from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import type {RoomTemplate} from '../../game/roguelike/types';
import {partition} from '../../game/roguelike/shipArchitecturePlan';
import {SHIP_ARCHITECTURE_PLANS} from '../../game/roguelike/shipArchitectureLayouts';
import {roomValueProfile} from '../lighting/RoomValueStandard';
import {addArenaFixture} from './ArenaFixtures';
import {shipDeckGeometry} from './ShipDeckGeometry';

/** Keep the mounted practical and give exposed native incident solids a visible housing. */
export function addRoom14Fittings(root:Group,room:RoomTemplate):void {
  const plan=SHIP_ARCHITECTURE_PLANS[room.id as keyof typeof SHIP_ARCHITECTURE_PLANS];
  const profile=roomValueProfile(room.id);
  if(plan&&profile?.landmark)addArenaFixture(root,room,plan.arena,profile.perimeter.inner*32);

  const covered=[...room.voids??[],...room.obstacles.map(r=>partition(r.x,r.y,r.width,r.height))];
  const placements=root.userData.placements as {bounds:[number[],number[]]}[];
  for(const {bounds:[min,max]} of placements) {
    if(min[1]>.10||max[1]<.28)continue;
    covered.push(partition(min[0]*32-1.5,min[2]*32-1.5,(max[0]-min[0])*32+3,(max[2]-min[2])*32+3));
  }

  const parts:BufferGeometry[]=[];
  for(const r of room.incidentObstacles??[]){
    const outline=partition(r.x,r.y,r.width,r.height);
    const geometry=shipDeckGeometry({width:room.width,height:room.height,boundary:outline,voids:covered},.34,.33);
    if(geometry.attributes.position.count)parts.push(geometry);
    else geometry.dispose();
    covered.push(outline);
  }
  if(!parts.length)return;
  const geometry=mergeGeometries(parts,false)!;
  parts.forEach(part=>part.dispose());
  const material=new MeshStandardMaterial({name:'incident-solid-housings',color:0x44545b,roughness:.79,metalness:.37});applySurfacePolygonOffset(material, 'recessedShell');
  material.userData.actorMaterial=true;
  const cover=new Mesh(geometry,material);
  cover.name=material.name;
  cover.castShadow=cover.receiveShadow=true;
  root.add(cover);
}
