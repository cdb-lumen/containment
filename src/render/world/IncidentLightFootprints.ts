import {addBakedRoomPracticals} from '../lighting/BakedRoomPracticals';
import {paintTransmissionBus} from './TransmissionBus';
import {AdditiveBlending,CanvasTexture,Mesh,MeshBasicMaterial,NormalBlending,PlaneGeometry,SRGBColorSpace,type Group} from 'three';
import type {Point,RoomTemplate} from '../../game/roguelike/types';
import {SHIP_ARCHITECTURE_PLANS} from '../../game/roguelike/shipArchitectureLayouts';
import {MARINE_FLOOR_GLOW,roomValueProfile} from '../lighting/RoomValueStandard';
import {clipFightingDeck} from './FightingDeck';
import {laneTerminal} from '../lighting/LaneWorklight';
import {reactorReturn} from './FightLaneDamage';

import {addArenaFixture} from './ArenaFixtures';

export function addIncidentLightFootprints(root:Group,room:RoomTemplate,world:Group){
  const profile=roomValueProfile(room.id);
  if(!profile?.landmark)return;
  const plan=SHIP_ARCHITECTURE_PLANS[room.id as keyof typeof SHIP_ARCHITECTURE_PLANS];
  const arena=plan?.arena??{x:room.width/2,y:room.height/2};
  addArenaFixture(root,room,arena,profile.perimeter.inner*32);
  addBakedRoomPracticals(root,room,world);
  // Only these rooms have physical markings in the old receiver draw.
  if(!['transmission-chamber','coolant-plant','overload-floor'].includes(room.id))return;
  const largest=Math.max(room.width,room.height,1);
  const scale=Math.min(2,2048/largest);
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(256,Math.round(room.width*scale));
  canvas.height=Math.max(256,Math.round(room.height*scale));
  const c=canvas.getContext('2d')!;
  c.scale(canvas.width/room.width,canvas.height/room.height);
  clipFightingDeck(c,room);
  if(room.id==='transmission-chamber')paintTransmissionBus(c,arena,room.width,true);
  const coolant=room.id==='coolant-plant';
  if(coolant){
    const terminal=laneTerminal(room.id)!;
    c.save();c.translate(...terminal);
    c.strokeStyle='#101b20';c.lineWidth=14;c.lineCap='round';
    c.stroke(new Path2D('M-42 42L-7 48M1 51L26 63'));c.restore();
  }
  if(room.id==='overload-floor'){
    c.save();c.translate(833.71249,349.81813);c.lineJoin='round';
    const path=new Path2D(reactorReturn);
    c.strokeStyle='#bfab7e';c.lineWidth=32;c.stroke(path);
    c.strokeStyle='#82928e';c.lineWidth=25;c.stroke(path);
    c.strokeStyle='#4f6565';c.setLineDash([29,4]);c.lineWidth=19;c.stroke(path);
    c.setLineDash([]);
    c.strokeStyle='#ffe0a1';c.lineWidth=5;
    c.stroke(new Path2D('M-32 -18H-75L-80 -23V-54H-32'));
    c.restore();
  }
  const texture=new CanvasTexture(canvas);texture.colorSpace=SRGBColorSpace;texture.anisotropy=8;
  const material=new MeshBasicMaterial({map:texture,transparent:true,blending:coolant?NormalBlending:AdditiveBlending,
    opacity:.40,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-7,polygonOffsetUnits:-7});
  material.onBeforeCompile=shader=>{
    shader.uniforms.receiverMarine=MARINE_FLOOR_GLOW;
    shader.vertexShader='varying vec2 receiverXZ;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nreceiverXZ=(modelMatrix*vec4(transformed,1.)).xz;');
    const bootResponse=coolant?`
      float contact=(1.-smoothstep(.32,.79,distance(receiverXZ,receiverMarine.xy)))*receiverMarine.w/1.3;
      outgoingLight=mix(outgoingLight,vec3(.012,.018,.022),contact);
      diffuseColor.a=max(diffuseColor.a,.76*contact);`:
      'diffuseColor.a*=smoothstep(.23,.57,distance(receiverXZ,receiverMarine.xy));';
    shader.fragmentShader='varying vec2 receiverXZ; uniform vec4 receiverMarine;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',bootResponse+'\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey=()=>coolant?'coolant-receiver-contact-v1':'arena-receiver-contact-v1';
  material.userData.actorMaterial=true;
  material.addEventListener('dispose',()=>texture.dispose());
  const mesh=new Mesh(new PlaneGeometry(room.width/32,room.height/32).rotateX(-Math.PI/2),material);
  mesh.name='incident-reflected-light';
  mesh.position.set(room.width/64,.0218,room.height/64);
  mesh.renderOrder=3;root.add(mesh);
}
