// Cinematic card renderer for the studio: perspective hero camera, card light rig,
// a lit deck with ship architecture and haze, and a 2D grade (bloom, vignette, curves).
// Every value comes from shot data (`shot.cine`, see scripts/nextgen/studio/presets.mjs);
// nothing here is used by the game itself.
import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {registerGeometry, GEOMETRY_CLASSES} from '../../../src/render/post/GeometryBuffer';

export type Vec3 = [number, number, number];
export type CineCamera = {fov:number; eye:Vec3; target:Vec3; roll?:number; near?:number; far?:number; shiftY?:number};
export type CineLight = {color:number; intensity:number; from:Vec3; to?:Vec3; shadow?:boolean;
  kind?:'spot'|'directional'; angle?:number; penumbra?:number; distance?:number; decay?:number;
  /** Shadow darkness 0–1 (default .82). */
  shadowIntensity?:number};
export type CinePoint = {color:number; intensity:number; at:Vec3; distance?:number; decay?:number};
export type CineLights = {
  key?:CineLight; rim?:CineLight[]; fill?:{sky:number; ground:number; intensity:number};
  accents?:CinePoint[];
  /** What happens to the room's own lights and atmosphere in a room shot. */
  room?:'hide'|'keep';
};
export type CineDeck = {color:number; seam?:number; tile?:number; roughness?:number; metalness?:number; size?:number;
  stripe?:number; wear?:number; y?:number;
  /** Geometry-buffer class: default 'floor'; 'architecture' lights the deck only by the shot's lights; `false` leaves it out (it then composites as empty background). */
  register?:boolean|'architecture';
  /** 'geometry': an unmapped deck with modelled plate seams (the game's surface shading lifts mapped decks). */
  plates?:'texture'|'geometry'};
export type CineBackdrop = {
  kind:'bulkhead'; distance:number; width?:number; height?:number; color?:number; yaw?:number; offset?:Vec3;
  /** Emissive strip and door colour. */
  glow?:number; glowIntensity?:number; door?:number; doorIntensity?:number; doorWidth?:number; openDoor?:boolean; ribs?:number; pipes?:boolean; side?:boolean;
};
export type CineSet = {
  /** Studio dressing in local metres for route beauty shots. */
  bench?:{width:number; depth:number; top:number; trim:number};
  aperture?:{at:Vec3; yaw:number; width:number; height:number; color:number; side:number};
  workLamp?:{at:Vec3; yaw:number; width:number; color:number};
  vapor?:{at:Vec3; yaw:number; width:number; height:number; lean:number; color:number; opacity:number; layer?:string}[];
  signal?:{from:Vec3; to:Vec3; radius:number; color:number};
  deck?:CineDeck; backdrop?:CineBackdrop; background?:number;
  haze?:{color:number; near:number; far:number};
  /** Soft volumetric light cards: [x,y,z] top, width, colour, opacity. */
  shafts?:{at:Vec3; width:number; height:number; color:number; opacity:number; tilt?:number; yaw?:number; layer?:string}[];
  /** Haze veils: camera-facing gradient planes (dense at the floor) that push distance back. */
  veils?:{at:Vec3; width:number; height:number; color:number; opacity:number; yaw?:number; layer?:string;
    /** Soft side edges: share of the width faded out on each side (default hard edges). */
    edge?:number}[];
  /** Glowing floor decals (telegraphs and pools) in stage coordinates. */
};
export type CineGrade = {
  bloom?:{threshold:number; strength:number; radius:number; tint?:number};
  vignette?:number; vignetteColor?:string;
  contrast?:number; saturation?:number; brightness?:number;
  /** Multiply the shadows toward a colour (`#rrggbb`) at the given strength. */
  shadowTint?:[string, number]; highlightTint?:[string, number];
  sharpen?:number;
  /** Darken toward the top / bottom edge: [fraction of height, strength]. */
  topFade?:[number, number]; bottomFade?:[number, number];
  /** Composited light: screen-space glows (x, y, radius as fractions of width/height). */
  glows?:{x:number; y:number; r:number; color:string; alpha:number; squash?:number}[];
};
export type Cine = {
  /** Photograph opaque room finishes with the studio rig and the set's distance fog. */
  roomBeauty?:{exposure:number; emissiveGain?:number; studioReflection?:number; ink?:number};
  /** Fit the projected, posed subject at this lens position. Fractions use the entire card. */
  /** Preserve a family-colored edge after the gameplay actor shader's value cap. */
  actorEdge?:{color:number; from:Vec3; gain:number; exposure?:number};
  fitSubject?:{height:number; width:number; center?:[number,number]};
  ss?:number; camera:CineCamera; lights?:CineLights; set?:CineSet; grade?:CineGrade;
  ink?:'full'|'silhouette'|'off'; postBloom?:boolean; atmosphere?:boolean; exposure?:number;
  /** Multiplier on the room's image-based light (scene.environmentIntensity). */
  environment?:number;
  /** Ability batches to hide for the illustration (e.g. 'solid' deck debris). */
  hide?:string[];
  /** `false` skips the painted foot shadow that transparent cutouts otherwise receive. */
  contactShadow?:boolean;
  /** Render only this key-art plate (subjects' and set cards' `layer`; untagged = 'background'). Plates other than 'background' come back with alpha. */
  plate?:string;
  /** Keep depth occlusion and tone-mapped fog scattering when displayed by CSS normal-over. */
  litFogMatte?:boolean;
  /** Engine post grade overrides (exposure, contrast, saturation, lift, gain…), held for every pass of the shot. */
  grading?:{exposure?:number; saturation?:number; contrast?:number; lift?:[number,number,number]; gain?:[number,number,number]; shadowTint?:number; highlightTint?:number};
};

export function cineCamera(cine:Cine, origin:T.Vector3, aspect:number):T.PerspectiveCamera {
  const spec=cine.camera;
  const camera=new T.PerspectiveCamera(spec.fov,aspect,spec.near??.08,spec.far??120);
  camera.position.set(...spec.eye).add(origin);
  camera.up.set(0,1,0);
  camera.lookAt(new T.Vector3(...spec.target).add(origin));
  if(spec.roll)camera.rotateZ(spec.roll*Math.PI/180);
  if(spec.shiftY){
    // Lens shift keeps verticals straight while placing the horizon.
    const height=2*Math.tan(spec.fov*Math.PI/360)*camera.near, width=height*aspect;
    camera.setViewOffset(width*1000,height*1000,0,-spec.shiftY*height*1000,width*1000,height*1000);
  }
  camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  return camera;
}

/** Retain authored maps, UVs and finishes but let Three light the room without its
 * gameplay-specific light field and cutaway shader. Copies share maps only for this shot. */
export function cineRoomFinishes(world:T.Object3D, gain:number):()=>void {
  const finishes=new Map<T.Material,T.Material>();
  const originals=new Map<T.Mesh,T.Material|T.Material[]>();
  function finish(source:T.Material){
    if(!(source instanceof T.MeshStandardMaterial))return source;
    let copy=finishes.get(source);
    if(!copy){
      const standard=source.clone();
      standard.fog=true;
      if(source.customProgramCacheKey().includes(':interior-cutaway-v1-va')){
        // The kit stores plinth height in vertex alpha. It is never opacity.
        standard.onBeforeCompile=shader=>{
          shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>',
            '#include <color_vertex>\n#ifdef USE_COLOR_ALPHA\nvColor.a=1.;\n#endif');
        };
      }
      standard.emissiveIntensity*=gain;
      finishes.set(source,standard);
      copy=standard;
    }
    return copy;
  }
  world.traverseVisible(node=>{
    if(!(node instanceof T.Mesh))return;
    originals.set(node,node.material);
    node.material=Array.isArray(node.material)?node.material.map(finish):finish(node.material);
  });
  return ()=>{
    for(const [mesh,original] of originals)mesh.material=original;
    for(const copy of finishes.values())copy.dispose();
  };
}

/** A filtered softbox reflection lets polished ship metal describe its curvature. */
export function cineReflection(renderer:T.WebGLRenderer, scene:T.Scene, strength:number):()=>void {
  const prior=scene.environment, intensity=scene.environmentIntensity;
  const studio=new RoomEnvironment(),filter=new T.PMREMGenerator(renderer);
  const target=filter.fromScene(studio,.035);
  studio.dispose();filter.dispose();
  scene.environment=target.texture;scene.environmentIntensity=strength;
  return ()=>{scene.environment=prior;scene.environmentIntensity=intensity;target.dispose();};
}

/** Single-sample beauty buffer at the requested supersample size. Trace creases
 * on the nearer surface only, using view-space depth rather than color edges. */
export function renderCineRoom(renderer:T.WebGLRenderer, scene:T.Scene, camera:T.PerspectiveCamera,
  width:number,height:number,beauty:NonNullable<Cine['roomBeauty']>):void {
  const prior=renderer.getRenderTarget(),mapping=renderer.toneMapping,exposure=renderer.toneMappingExposure;
  const target=new T.WebGLRenderTarget(width,height,{type:T.HalfFloatType,depthBuffer:true});
  target.depthTexture=new T.DepthTexture(width,height);
  const surface=new T.ShaderMaterial({
    uniforms:{colorBuffer:{value:target.texture},depthBuffer:{value:target.depthTexture},
      pixel:{value:new T.Vector2(1/width,1/height)},planes:{value:new T.Vector2(camera.near,camera.far)},
      radius:{value:height/476},ink:{value:beauty.ink??.6}},
    depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 vUV;void main(){vUV=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      uniform sampler2D colorBuffer,depthBuffer;
      uniform vec2 pixel,planes;uniform float radius,ink;varying vec2 vUV;
      float depthAt(vec2 uv){
        float d=texture2D(depthBuffer,uv).r;
        return planes.x*planes.y/(planes.y-d*(planes.y-planes.x));
      }
      void main(){
        vec3 color=texture2D(colorBuffer,vUV).rgb;
        float z=depthAt(vUV),line=0.,contact=0.;
        for(int i=0;i<8;i++){
          float a=float(i)*.785398;
          vec2 off=vec2(cos(a),sin(a))*pixel*radius;
          float d=depthAt(vUV+off);
          line=max(line,smoothstep(max(.025,z*.010),max(.080,z*.045),d-z));
          float cavity=z-depthAt(vUV+off*5.);
          contact+=smoothstep(.02,.24,cavity)*(1.-smoothstep(.5,1.8,cavity));
        }
        color*=1.-ink*(line*.61+contact*.043);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const quad=new T.PlaneGeometry(2,2),screen=new T.Scene();
  screen.add(new T.Mesh(quad,surface));
  try{
    renderer.toneMapping=T.NoToneMapping;renderer.setRenderTarget(target);renderer.render(scene,camera);
    renderer.toneMapping=T.AgXToneMapping;renderer.toneMappingExposure=beauty.exposure;
    renderer.setRenderTarget(null);renderer.render(screen,new T.Camera());
  }finally{
    renderer.setRenderTarget(prior);renderer.toneMapping=mapping;renderer.toneMappingExposure=exposure;
    target.dispose();quad.dispose();surface.dispose();
  }
}

export function cineActorEdge(root:T.Object3D, origin:T.Vector3, light:NonNullable<Cine['actorEdge']>):()=>void {
  const sources=new Set<T.MeshStandardMaterial>(),undo:(()=>void)[]=[];
  root.traverse(node=>{
    if(node instanceof T.Mesh)for(const m of Array.isArray(node.material)?node.material:[node.material]){
      if(m instanceof T.MeshStandardMaterial && !m.transparent)sources.add(m);
    }
  });
  const point=new T.Vector3(...light.from).add(origin),color=new T.Color(light.color).multiplyScalar(light.gain);
  for(const material of sources){
    const original=material.onBeforeCompile,priorKey=material.customProgramCacheKey,key=priorKey.call(material);
    material.onBeforeCompile=function(shader,renderer){
      original.call(this,shader,renderer);
      shader.uniforms.cineSubjectExposure={value:light.exposure??1};
      shader.uniforms.cineEdgeColor={value:color};shader.uniforms.cineEdgeOrigin={value:point};
      shader.fragmentShader='uniform float cineSubjectExposure; uniform vec3 cineEdgeColor; uniform vec3 cineEdgeOrigin;\n'+
        shader.fragmentShader.replace('#include <opaque_fragment>',`
          vec3 cineToLamp=normalize((viewMatrix*vec4(cineEdgeOrigin,1.)).xyz+vViewPosition);
          float cineRim=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
          float cineCatch=smoothstep(-.1,.85,dot(normal,cineToLamp));
          outgoingLight*=cineSubjectExposure;
          outgoingLight+=cineEdgeColor*cineCatch*(.06+.94*smoothstep(.22,.91,cineRim));
          #include <opaque_fragment>`);
    };
    material.customProgramCacheKey=()=>key+':studio-creature-edge';
    material.needsUpdate=true;
    undo.push(()=>{material.onBeforeCompile=original;material.customProgramCacheKey=priorKey;material.needsUpdate=true;});
  }
  return ()=>{for(const restore of undo)restore();};
}

export type CineSupply = {singleGrenade?:boolean; statusColor?:number; cellSocket?:boolean};

/** The removable cell rests between insulated guide rails. Broken rings on
 * the end plate and exposed copper windings describe its electrical function. */
function cineCellSocket(cell:T.Object3D, status:number):()=>void {
  const steel=new T.MeshStandardMaterial({color:0x72838a,metalness:.70,roughness:.36});
  const enamel=new T.MeshStandardMaterial({color:0x253339,metalness:.30,roughness:.48});
  const copper=new T.MeshStandardMaterial({color:0xc58850,metalness:.73,roughness:.32});
  const glass=new T.MeshStandardMaterial({color:status,emissive:status,emissiveIntensity:.42,roughness:.4});
  const box=new T.BoxGeometry(1,1,1);
  const bolt=new T.CylinderGeometry(1,1,1,6);
  const ring=new T.TorusGeometry(1,.065,6,36,Math.PI*1.65);
  const band=new T.TorusGeometry(1,.045,6,6);
  const part=(geo:T.BufferGeometry,mat:T.Material,x:number,y:number,z:number,
    sx:number,sy:number,sz:number)=>{
    const mesh=new T.Mesh(geo,mat);
    mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);
    mesh.castShadow=true;mesh.receiveShadow=true;cell.add(mesh);return mesh;
  };
  part(box,enamel,.06,.03,0,1.66,.06,.80);
  for(const z of [-.365,.365]){
    part(box,steel,.06,.077,z,1.59,.055,.05);
    for(const x of [-.57,.57])part(bolt,copper,x,.11,z,.039,.018,.039);
  }
  for(const x of [-.285,-.13,.025,.18]){
    // Alternate windings around the luminous hexagonal barrel.
    const coil=part(band,copper,x,.37,0,.289,.289,.289);
    coil.rotation.set(0,Math.PI/2,0);
  }
  part(bolt,steel,-.575,.37,0,.247,.043,.247).rotation.z=Math.PI/2;
  part(bolt,enamel,-.605,.37,0,.205,.032,.205).rotation.z=Math.PI/2;
  const light=part(ring,glass,-.626,.37,0,.142,.142,.142);
  light.rotation.set(.28,-Math.PI/2,0);
  for(const y of [.29,.45])part(box,copper,-.635,y,0,.035,.038,.115);
  part(box,enamel,.72,.25,0,.19,.41,.58);
  for(const z of [-.224,.224])part(box,copper,.72,.465,z,.15,.035,.088);
  return ()=>{
    for(const geo of [box,bolt,ring,band])geo.dispose();
    for(const mat of [steel,enamel,copper,glass])mat.dispose();
  };
}

/** Print finishes follow the prop's authored palette islands. The emergency
 * locker uses one grenade lifted free of its two-place requisition tray. */
export function cineSupply(source:T.Mesh,style:CineSupply):{root:T.Mesh;dispose:()=>void}{
  const palette=source.userData.swatches as string[];
  const geometry=source.geometry.clone(),index=geometry.getIndex()!;
  const uv=geometry.getAttribute('uv'),p=geometry.getAttribute('position');
  const groups=palette.map(()=>[] as number[]);
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
    const swatch=Math.floor(uv.getX(a)*4)+4*Math.floor((1-uv.getY(a))*4);
    if(style.singleGrenade && (swatch===1 || p.getX(a)+p.getX(b)+p.getX(c)>0))continue;
    groups[swatch].push(a,b,c);
  }
  if(style.singleGrenade)geometry.translate(.35,-.105,0);
  geometry.clearGroups();
  let start=0;
  const materials=palette.map((hex,i)=>{
    const emissive=i>=5 && i<=11;
    const color=new T.Color(emissive&&style.statusColor!==undefined?style.statusColor:'#'+hex);
    const steel=[1,2,13,14].includes(i);
    geometry.addGroup(start,groups[i].length,i);start+=groups[i].length;
    return new T.MeshStandardMaterial({color,roughness:steel?.34:.53,metalness:steel?.64:.13,
      emissive:emissive?color:0,emissiveIntensity:emissive?.29:0});
  });
  geometry.setIndex(groups.flat());
  const root=new T.Mesh(geometry,materials);root.castShadow=true;root.receiveShadow=true;
  const releaseSocket=style.cellSocket?cineCellSocket(root,style.statusColor??0x6bbecb):undefined;
  return {root,dispose:()=>{releaseSocket?.();geometry.dispose();for(const m of materials)m.dispose();}};
}

export function cineFitSubject(camera:T.PerspectiveCamera, subject:T.Object3D,
  fit:NonNullable<Cine['fitSubject']>,width:number,height:number):void {
  subject.parent?.updateWorldMatrix(true,false);
  // updateMatrixWorld also refreshes attached skin bind inverses. The generic
  // updateWorldMatrix path leaves pooled actors in the previous shot's basis.
  subject.updateMatrixWorld(true);
  const bounds=new T.Box2(),vertex=new T.Vector3(),position=new T.Vector2();
  subject.traverseVisible(node=>{
    if(!(node instanceof T.Mesh)||node.name==='deck-contact')return;
    if(node instanceof T.SkinnedMesh)node.skeleton.update();
    const count=node.geometry.getAttribute('position').count;
    for(let i=0;i<count;i++){
      node.getVertexPosition(i,vertex).applyMatrix4(node.matrixWorld).project(camera);
      bounds.expandByPoint(position.set(vertex.x,vertex.y));
    }
  });
  if(bounds.isEmpty())return;
  const extent=bounds.getSize(new T.Vector2()),center=bounds.getCenter(new T.Vector2());
  const scale=Math.min(2*fit.height/extent.y,2*fit.width/extent.x);
  const [u,v]=fit.center??[.5,.5];
  camera.setViewOffset(width,height,(center.x*.5+.5-u/scale)*width,
    (.5-center.y*.5-v/scale)*height,width/scale,height/scale);
}

/** Adds the card rig to `stage`; returns a disposer. */
export function cineLights(lights:CineLights, stage:T.Group):()=>void {
  const made:T.Light[]=[];
  const aim=(light:T.SpotLight|T.DirectionalLight,spec:CineLight)=>{
    light.position.set(...spec.from);light.target.position.set(...(spec.to??[0,.6,0]));
    stage.add(light,light.target);made.push(light);
    if(spec.shadow){
      light.castShadow=true;
      light.shadow.mapSize.set(2048,2048);light.shadow.bias=-.0004;light.shadow.normalBias=.02;light.shadow.radius=3;
      if(light instanceof T.DirectionalLight)Object.assign(light.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:.2,far:40});
      else Object.assign(light.shadow.camera,{near:.3,far:40});
      (light.shadow as T.LightShadow & {intensity?:number}).intensity=spec.shadowIntensity??.82;
    }
  };
  const make=(spec:CineLight)=>{
    const light=spec.kind==='directional'
      ? new T.DirectionalLight(spec.color,spec.intensity)
      : new T.SpotLight(spec.color,spec.intensity,spec.distance??0,(spec.angle??34)*Math.PI/180,spec.penumbra??.75,spec.decay??1.2);
    aim(light,spec);
  };
  if(lights.key)make(lights.key);
  for(const rim of lights.rim??[])make({kind:'spot',angle:16,penumbra:.7,decay:0,...rim});
  if(lights.fill){const fill=new T.HemisphereLight(lights.fill.sky,lights.fill.ground,lights.fill.intensity);stage.add(fill);made.push(fill);}
  for(const accent of lights.accents??[]){
    const light=new T.PointLight(accent.color,accent.intensity,accent.distance??4,accent.decay??1.6);
    light.position.set(...accent.at);stage.add(light);made.push(light);
  }
  return()=>{for(const light of made){light.removeFromParent();(light as T.SpotLight).target?.removeFromParent();(light as T.SpotLight).shadow?.map?.dispose();light.dispose();}};
}

function deckTexture(deck:CineDeck):T.CanvasTexture {
  const size=1024, canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d')!;
  const base=new T.Color(deck.color);
  const hex=(c:T.Color)=>'#'+c.getHexString();
  ctx.fillStyle=hex(base);ctx.fillRect(0,0,size,size);
  // Deterministic speckle and plate variation.
  let seed=91;const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const plates=4, step=size/plates;
  for(let y=0;y<plates;y++)for(let x=0;x<plates;x++){
    const v=.9+rnd()*.2;ctx.fillStyle=hex(base.clone().multiplyScalar(v));
    ctx.fillRect(x*step+3,y*step+3,step-6,step-6);
    // Tread texture on alternate plates.
    if((x+y)%2===0){
      ctx.fillStyle=hex(base.clone().multiplyScalar(v*1.18));
      for(let i=0;i<10;i++)for(let j=0;j<10;j++){
        const cx=x*step+16+i*step/10.6, cy=y*step+16+j*step/10.6;
        ctx.save();ctx.translate(cx,cy);ctx.rotate((i+j)%2?.785:-.785);ctx.fillRect(-7,-1.6,14,3.2);ctx.restore();
      }
    }
    // Bolts at plate corners.
    ctx.fillStyle=hex(base.clone().multiplyScalar(1.45));
    for(const [bx,by] of [[12,12],[step-12,12],[12,step-12],[step-12,step-12]]){ctx.beginPath();ctx.arc(x*step+bx,y*step+by,3.2,0,7);ctx.fill();}
  }
  // Seams: dark groove with a light lip.
  ctx.fillStyle=hex(base.clone().multiplyScalar(deck.seam??.35));
  for(let i=0;i<=plates;i++){ctx.fillRect(i*step-3,0,6,size);ctx.fillRect(0,i*step-3,size,6);}
  ctx.fillStyle=hex(base.clone().multiplyScalar(1.5));
  for(let i=0;i<=plates;i++){ctx.fillRect(i*step+3,0,1.5,size);ctx.fillRect(0,i*step+3,size,1.5);}
  // Edge wear scratches.
  ctx.strokeStyle=hex(base.clone().multiplyScalar(1.6));ctx.globalAlpha=deck.wear??.18;ctx.lineWidth=1.2;
  for(let i=0;i<70;i++){const x=rnd()*size,y=rnd()*size,a=rnd()*6.28,l=8+rnd()*40;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);ctx.stroke();}
  ctx.globalAlpha=1;
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.anisotropy=8;
  return texture;
}

/** Builds deck, architecture, haze cards; returns a disposer. */
export function cineSet(set:CineSet, stage:T.Group, scene:T.Scene):()=>void {
  const geometries:T.BufferGeometry[]=[], materials:T.Material[]=[], textures:T.Texture[]=[];
  const group=new T.Group();group.name='cine-set';
  const mesh=(geometry:T.BufferGeometry,material:T.Material,parent:T.Object3D=group)=>{
    const m=new T.Mesh(geometry,material);m.receiveShadow=true;m.castShadow=true;parent.add(m);
    geometries.push(geometry);return m;
  };
  const standard=(params:T.MeshStandardMaterialParameters)=>{const m=new T.MeshStandardMaterial(params);materials.push(m);return m;};
  if(set.bench||set.aperture||set.workLamp){
    const dark=standard({color:0x26323b,roughness:.56,metalness:.65});
    const edge=standard({color:0x65717a,roughness:.40,metalness:.72});
    const pad=standard({color:0x28373a,roughness:.86,metalness:.10});
    const box=(parent:T.Object3D,size:Vec3,pos:Vec3,material:T.Material,bevel=.02)=>{
      const part=mesh(new RoundedBoxGeometry(...size,2,bevel),material,parent);
      part.position.set(...pos);return part;
    };
    const lamp=(color:number)=>standard({color,emissive:color,emissiveIntensity:3.4,roughness:.43});
    if(set.bench){
      const {width:w,depth:d,top:y,trim}=set.bench;
      box(group,[w,.12,d],[0,y-.095,0],edge,.035);
      box(group,[w-.045,.044,d-.045],[0,y-.022,0],pad,.025);
      box(group,[w-.18,y-.18,d-.23],[0,(y-.18)/2,0],dark,.055);
      box(group,[w*.45,.032,.025],[-w*.15,y-.16,d/2-.063],lamp(trim),.007);
      for(const x of [-.40,.40])for(const z of [-.36,.36]){
        box(group,[.08,.007,.08],[x*w,y+.003,z*d],edge,.01);
      }
    }
    if(set.aperture){
      const a=set.aperture,w=a.width,h=a.height,side=a.side;
      const frame=new T.Group();frame.position.set(...a.at);frame.rotation.y=a.yaw;group.add(frame);
      const x=side*w/2;
      box(frame,[.40,h,.44],[x,h/2,0],dark,.045);
      box(frame,[.095,h*.74,.13],[x-side*.19,h*.51,.17],edge,.022);
      box(frame,[.035,h*.26,.044],[x-side*.24,h*.60,.23],lamp(a.color),.009);
      for(const v of [.16,.76,.92])box(frame,[.52,.11,.5],[x,h*v,0],dark,.017);
      const shoulder=box(frame,[.44,h*.40,.48],[x-side*h*.11,h*.95,0],dark,.035);
      shoulder.rotation.z=side*.57;
    }
    if(set.workLamp){
      const l=set.workLamp,station=new T.Group();
      station.position.set(...l.at);station.rotation.y=l.yaw;group.add(station);
      box(station,[l.width+.2,.19,.25],[0,0,0],dark,.056);
      box(station,[l.width,.055,.15],[0,-.077,.091],lamp(l.color),.018);
      for(const s of [-1,1])box(station,[.055,1.3,.07],[s*l.width*.38,.7,-.05],edge,.01);
    }
  }
  if(set.deck?.plates==='geometry'){
    const deck=set.deck, size=deck.size??40, tile=deck.tile??2, y=deck.y??-.004;
    const base=new T.Color(deck.color);
    const floor=mesh(new T.PlaneGeometry(size,size),standard({color:base,roughness:deck.roughness??.62,metalness:deck.metalness??.35}));
    floor.rotation.x=-Math.PI/2;floor.position.y=y;floor.castShadow=false;
    registerGeometry(floor,deck.register==='architecture'?GEOMETRY_CLASSES.architecture:GEOMETRY_CLASSES.floor);
    // Recessed seams and raised bolt strips catch the shot's lights like the game's deck plates.
    const seam=standard({color:base.clone().multiplyScalar(deck.seam??.35),roughness:.8,metalness:.2});
    const lip=standard({color:base.clone().multiplyScalar(1.5),roughness:.45,metalness:.5});
    const lines=Math.floor(size/tile);
    for(const [material,width,height,offset] of [[seam,.05,.004,0],[lip,.012,.009,.04]] as const){
      const bar=new T.BoxGeometry(size,height,width);geometries.push(bar);
      const bars=new T.InstancedMesh(bar,material,(lines+1)*2);bars.receiveShadow=true;
      const m=new T.Matrix4(),q=new T.Quaternion(),turn=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI/2),one=new T.Vector3(1,1,1);
      for(let i=0;i<=lines;i++){
        const at=-size/2+i*tile+offset;
        bars.setMatrixAt(i*2,m.compose(new T.Vector3(0,y+height/2,at),q,one));
        bars.setMatrixAt(i*2+1,m.compose(new T.Vector3(at,y+height/2,0),turn,one));
      }
      group.add(bars);registerGeometry(bars,GEOMETRY_CLASSES.architecture);
    }
  }else if(set.deck){
    const deck=set.deck, size=deck.size??40, map=deckTexture(deck);textures.push(map);
    map.repeat.set(size/(deck.tile??4),size/(deck.tile??4));
    const floor=mesh(new T.PlaneGeometry(size,size),standard({map,color:0xffffff,roughness:deck.roughness??.62,metalness:deck.metalness??.35}));
    floor.rotation.x=-Math.PI/2;floor.position.y=deck.y??-.004;floor.castShadow=false;
    if(deck.register!==false)registerGeometry(floor,deck.register==='architecture'?GEOMETRY_CLASSES.architecture:GEOMETRY_CLASSES.floor);
  }
  const back=set.backdrop;
  if(back?.kind==='bulkhead'){
    const arch=new T.Group();arch.name='cine-bulkhead';
    const width=back.width??18, height=back.height??5.5, z=-back.distance;
    const hull=standard({color:back.color??0x2a3a44,roughness:.55,metalness:.45});
    const dark=standard({color:new T.Color(back.color??0x2a3a44).multiplyScalar(.45),roughness:.7,metalness:.3});
    const glow=back.glow??0x7fd8f0;
    const strip=standard({color:0x000000,emissive:glow,emissiveIntensity:back.glowIntensity??2.4});
    // Back wall panels in two depths.
    const panel=1.6;
    for(let x=-width/2;x<width/2;x+=panel){
      const inset=Math.abs(x+panel/2)<(back.doorWidth??1.9)/2+.2&&back.door!==undefined;
      if(inset)continue;
      const p=mesh(new RoundedBoxGeometry(panel-.08,height,.35,3,.05),hull,arch);
      p.position.set(x+panel/2,height/2,z);
      const recess=mesh(new RoundedBoxGeometry(panel-.5,height*.42,.12,2,.03),dark,arch);
      recess.position.set(x+panel/2,height*.62,z+.2);
      const light=mesh(new T.BoxGeometry(panel-.7,.05,.05),strip,arch);
      light.position.set(x+panel/2,height*.4,z+.24);light.castShadow=false;
    }
    // Ribs: heavier frames that catch rim light.
    const ribs=back.ribs??6;
    for(let i=0;i<=ribs;i++){
      const x=-width/2+i*width/ribs;
      if(back.openDoor&&Math.abs(x)<(back.doorWidth??1.9)/2+.34)continue;
      const rib=mesh(new RoundedBoxGeometry(.42,height+.2,.7,3,.08),hull,arch);rib.position.set(x,height/2,z+.3);
      const foot=mesh(new RoundedBoxGeometry(.62,.5,.9,2,.06),dark,arch);foot.position.set(x,.25,z+.4);
      // Practical: a vertical light bar on every other rib.
      if(i%2===1){const bar=mesh(new T.BoxGeometry(.07,height*.34,.04),strip,arch);bar.position.set(x,height*.58,z+.67);bar.castShadow=false;}
    }
    {
      const base=mesh(new T.BoxGeometry(width,.03,.05),strip,arch);base.position.set(0,.06,z+.75);base.castShadow=false;
    }
    // Header beam and conduits.
    const beam=mesh(new RoundedBoxGeometry(width+1,.55,.9,3,.08),hull,arch);beam.position.set(0,height-.1,z+.35);
    if(back.pipes!==false)for(const [y,r] of [[height*.78,.09],[height*.72,.06],[.75,.07]] as const){
      const pipe=mesh(new T.CylinderGeometry(r,r,width,12),dark,arch);pipe.rotation.z=Math.PI/2;pipe.position.set(0,y,z+.55);
    }
    if(back.door!==undefined){
      // A lit doorway: the brightest architecture element, kept small.
      const dw=back.doorWidth??1.9, dh=height*.62;
      const frame=standard({color:0x1a242b,roughness:.5,metalness:.5});
      for(const sx of [-1,1]){const jamb=mesh(new RoundedBoxGeometry(.3,dh+.3,.8,2,.06),frame,arch);jamb.position.set(sx*(dw/2+.15),dh/2,z+.2);}
      const lintel=mesh(new RoundedBoxGeometry(dw+.9,.35,.8,2,.06),frame,arch);lintel.position.set(0,dh+.15,z+.2);
      if(!back.openDoor){
        const light=standard({color:0x000000,emissive:back.door,emissiveIntensity:back.doorIntensity??1.6});
        const opening=mesh(new T.PlaneGeometry(dw,dh),light,arch);opening.position.set(0,dh/2,z-.05);opening.castShadow=false;
      }else{
        const header=mesh(new RoundedBoxGeometry(dw+.5,height-dh,.35,2,.04),hull,arch);
        header.position.set(0,(height+dh)/2,z);
      }
      const sill=mesh(new T.BoxGeometry(dw,.04,.06),strip,arch);sill.position.set(0,.02,z+.6);
    }
    if(back.side){
      for(const sx of [-1,1]){
        const pillar=mesh(new RoundedBoxGeometry(.8,height,.8,3,.1),hull,arch);
        pillar.position.set(sx*width*.36,height/2,z*0.45);
      }
    }
    if(back.yaw)arch.rotation.y=back.yaw;
    if(back.offset)arch.position.set(...back.offset);
    group.add(arch);
    registerGeometry(arch,GEOMETRY_CLASSES.architecture);
  }
  for(const plume of set.vapor??[]){
    // A fixed deck leak curls and expands from its fitting. Build density in
    // texture space so every supersample sees the same silhouette.
    const size=192,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
    const ctx=canvas.getContext('2d')!,pixels=ctx.createImageData(size,size);
    const hash=(x:number,y:number)=>{const k=Math.sin(x*127.1+y*311.7)*43758.5453;return k-Math.floor(k);};
    const noise=(x:number,y:number)=>{
      const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;
      const a=u*u*(3-2*u),b=v*v*(3-2*v);
      return T.MathUtils.lerp(T.MathUtils.lerp(hash(i,j),hash(i+1,j),a),T.MathUtils.lerp(hash(i,j+1),hash(i+1,j+1),a),b);
    };
    for(let j=0;j<size;j++)for(let i=0;i<size;i++){
      const x=(i+.5)/size-.5,h=1-(j+.5)/size;
      const curl=(.04*Math.sin(h*12)+.035*Math.sin(h*21))*h + plume.lean*(h-.2);
      const n=noise(x*11+h*2,h*9)*.54+noise(x*28,h*23)*.3+noise(x*61,h*53)*.16;
      const across=(x-curl)/(.035+h*.24);
      const alpha=Math.exp(-across*across*1.6)*Math.sin(Math.PI*h)**.60*T.MathUtils.smoothstep(n,.25,.72);
      const k=(j*size+i)*4;pixels.data[k]=pixels.data[k+1]=pixels.data[k+2]=255;pixels.data[k+3]=255*alpha;
    }
    ctx.putImageData(pixels,0,0);
    const map=new T.CanvasTexture(canvas);textures.push(map);
    const material=new T.MeshBasicMaterial({map,color:plume.color,opacity:plume.opacity,transparent:true,depthWrite:false,side:T.DoubleSide});
    materials.push(material);
    const plane=new T.Mesh(new T.PlaneGeometry(plume.width,plume.height),material);geometries.push(plane.geometry);
    plane.position.set(plume.at[0],plume.at[1]+plume.height/2,plume.at[2]);plane.rotation.y=plume.yaw;
    if(plume.layer)plane.userData.cinePlate=plume.layer;
    group.add(plane);
  }
  if(set.signal){
    // Receiver light travels along a single world-space axis at every capture resolution.
    const {from,to,radius,color}=set.signal;
    const source=new T.Vector3(...from),delta=new T.Vector3(...to).sub(source);
    const length=delta.length(),axis=delta.normalize();
    const material=new T.ShaderMaterial({
      uniforms:{radiance:{value:new T.Color(color)}},transparent:true,blending:T.AdditiveBlending,depthWrite:false,
      vertexShader:`varying vec3 vNormal;varying vec3 vView;
        void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vView=-mv.xyz;
          vNormal=normalMatrix*normal;gl_Position=projectionMatrix*mv;}`,
      fragmentShader:`uniform vec3 radiance;varying vec3 vNormal;varying vec3 vView;
        void main(){float cosView=dot(normalize(vNormal),normalize(vView));
          float d2=max(0.,1.-cosView*cosView);
          float glow=6.*exp(-190.*d2)+.55*exp(-20.*d2)+.09*exp(-4.5*d2);
          gl_FragColor=vec4(radiance*glow,1.);}`,
    });
    materials.push(material);
    const beam=mesh(new T.CylinderGeometry(radius*6,radius*6,length,48,1,true),material);
    beam.position.copy(source).addScaledVector(axis,length/2);
    beam.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis);
    beam.castShadow=beam.receiveShadow=false;
  }
  for(const shaft of set.shafts??[]){
    const canvas=document.createElement('canvas');canvas.width=64;canvas.height=256;
    const ctx=canvas.getContext('2d')!;
    const g=ctx.createLinearGradient(0,0,0,256);g.addColorStop(0,'rgba(255,255,255,.9)');g.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=g;ctx.fillRect(0,0,64,256);
    const h=ctx.createLinearGradient(0,0,64,0);h.addColorStop(0,'rgba(0,0,0,1)');h.addColorStop(.5,'rgba(0,0,0,0)');h.addColorStop(1,'rgba(0,0,0,1)');
    ctx.globalCompositeOperation='destination-out';ctx.fillStyle=h;ctx.fillRect(0,0,64,256);
    const map=new T.CanvasTexture(canvas);textures.push(map);
    const material=new T.MeshBasicMaterial({map,color:shaft.color,transparent:true,opacity:shaft.opacity,depthWrite:false,blending:T.AdditiveBlending,fog:false});
    materials.push(material);
    const plane=new T.Mesh(new T.PlaneGeometry(shaft.width,shaft.height),material);geometries.push(plane.geometry);
    plane.position.set(shaft.at[0],shaft.at[1]-shaft.height/2,shaft.at[2]);plane.rotation.z=(shaft.tilt??0)*Math.PI/180;
    if(shaft.yaw)plane.rotation.y=shaft.yaw*Math.PI/180;
    if(shaft.layer)plane.userData.cinePlate=shaft.layer;
    group.add(plane);
  }
  for(const veil of set.veils??[]){
    const canvas=document.createElement('canvas');canvas.width=veil.edge?128:8;canvas.height=256;
    const ctx=canvas.getContext('2d')!;
    const g=ctx.createLinearGradient(0,0,0,256);g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(.55,'rgba(255,255,255,.55)');g.addColorStop(1,'rgba(255,255,255,1)');
    ctx.fillStyle=g;ctx.fillRect(0,0,canvas.width,256);
    if(veil.edge){
      const e=Math.min(.5,veil.edge),h=ctx.createLinearGradient(0,0,canvas.width,0);
      h.addColorStop(0,'rgba(0,0,0,0)');h.addColorStop(e,'rgba(0,0,0,1)');h.addColorStop(1-e,'rgba(0,0,0,1)');h.addColorStop(1,'rgba(0,0,0,0)');
      ctx.globalCompositeOperation='destination-in';ctx.fillStyle=h;ctx.fillRect(0,0,canvas.width,256);
    }
    const map=new T.CanvasTexture(canvas);textures.push(map);
    const material=new T.MeshBasicMaterial({map,color:veil.color,transparent:true,opacity:veil.opacity,depthWrite:false,fog:false});
    materials.push(material);
    const plane=new T.Mesh(new T.PlaneGeometry(veil.width,veil.height),material);geometries.push(plane.geometry);
    plane.position.set(veil.at[0],veil.at[1]+veil.height/2,veil.at[2]);plane.rotation.y=(veil.yaw??0)*Math.PI/180;
    if(veil.layer)plane.userData.cinePlate=veil.layer;
    group.add(plane);
  }
  stage.add(group);
  const fog=scene.fog, background=scene.background;
  if(set.haze)scene.fog=new T.Fog(set.haze.color,set.haze.near,set.haze.far);
  if(set.background!==undefined)scene.background=new T.Color(set.background);
  return()=>{
    group.removeFromParent();scene.fog=fog;scene.background=background;
    for(const g of geometries)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();
  };
}

/** Glowing perspective floor decal used by lesson telegraphs. */
export function glowDecal(shape:T.Shape, color:number, opacity:number, edge=.06):T.Group {
  const group=new T.Group();
  const fill=new T.Mesh(new T.ShapeGeometry(shape,24),new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,
    blending:T.AdditiveBlending,side:T.DoubleSide,fog:false,toneMapped:false}));
  fill.geometry.rotateX(Math.PI/2);
  const points=shape.getPoints(48);
  // Outline as a thick polyline strip.
  const positions:number[]=[];
  for(let i=0;i<points.length;i++){
    const a=points[i], b=points[(i+1)%points.length];
    const dx=b.x-a.x, dy=b.y-a.y, l=Math.hypot(dx,dy)||1, nx=-dy/l*edge/2, ny=dx/l*edge/2;
    positions.push(a.x+nx,0,a.y+ny, b.x+nx,0,b.y+ny, b.x-nx,0,b.y-ny, a.x+nx,0,a.y+ny, b.x-nx,0,b.y-ny, a.x-nx,0,a.y-ny);
  }
  const edgeGeometry=new T.BufferGeometry();edgeGeometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  const rim=new T.Mesh(edgeGeometry,new T.MeshBasicMaterial({color:new T.Color(color).lerp(new T.Color(0xffffff),.35).multiplyScalar(2.2),
    transparent:true,opacity:.95,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,fog:false,toneMapped:false}));
  group.add(fill,rim);
  return group;
}

/** 2D grade at render resolution: bloom, curves, tint, vignette. */
export function cineGrade(ctx:CanvasRenderingContext2D, width:number, height:number, grade:CineGrade):void {
  const canvas=ctx.canvas as HTMLCanvasElement;
  const copy=document.createElement('canvas');copy.width=width;copy.height=height;
  const cctx=copy.getContext('2d')!;
  cctx.drawImage(canvas,0,0);
  if(grade.contrast!==undefined||grade.saturation!==undefined||grade.brightness!==undefined){
    ctx.save();ctx.filter=`brightness(${grade.brightness??1}) contrast(${grade.contrast??1}) saturate(${grade.saturation??1})`;
    ctx.globalCompositeOperation='copy';ctx.drawImage(copy,0,0);ctx.restore();
    cctx.globalCompositeOperation='copy';cctx.drawImage(canvas,0,0);cctx.globalCompositeOperation='source-over';
  }
  if(grade.bloom){
    const b=grade.bloom, scale=4, bw=Math.ceil(width/scale), bh=Math.ceil(height/scale);
    const small=document.createElement('canvas');small.width=bw;small.height=bh;
    const sctx=small.getContext('2d',{willReadFrequently:true})!;
    sctx.drawImage(copy,0,0,bw,bh);
    const image=sctx.getImageData(0,0,bw,bh), d=image.data, t=b.threshold*255;
    for(let i=0;i<d.length;i+=4){
      const peak=Math.max(d[i],d[i+1],d[i+2]);
      const k=Math.max(0,Math.min(1,(peak-t)/(255-t+1)));
      const w=k*k;
      d[i]*=w;d[i+1]*=w;d[i+2]*=w;
    }
    sctx.putImageData(image,0,0);
    ctx.save();ctx.globalCompositeOperation='lighter';
    for(const [radius,alpha] of [[b.radius*.25,.55],[b.radius*.6,.45],[b.radius*1.4,.35]] as const){
      ctx.filter=`blur(${radius*height/360}px)`;ctx.globalAlpha=b.strength*alpha;
      ctx.drawImage(small,0,0,width,height);
    }
    ctx.restore();
  }
  const tint=(spec:[string,number]|undefined,mode:GlobalCompositeOperation)=>{
    if(!spec)return;ctx.save();ctx.globalCompositeOperation=mode;ctx.globalAlpha=spec[1];ctx.fillStyle=spec[0];ctx.fillRect(0,0,width,height);ctx.restore();
  };
  tint(grade.shadowTint,'lighten');
  tint(grade.highlightTint,'soft-light');
  for(const glow of grade.glows??[]){
    ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=glow.alpha;
    ctx.translate(glow.x*width,glow.y*height);ctx.scale(1,glow.squash??1);
    const radius=glow.r*height, g=ctx.createRadialGradient(0,0,0,0,0,radius);
    g.addColorStop(0,glow.color);g.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=g;ctx.fillRect(-radius,-radius,radius*2,radius*2);ctx.restore();
  }
  for(const [spec,top] of [[grade.topFade,true],[grade.bottomFade,false]] as const){
    if(!spec)continue;
    const g=ctx.createLinearGradient(0,top?0:height,0,top?height*spec[0]:height*(1-spec[0]));
    g.addColorStop(0,`rgba(2,6,9,${spec[1]})`);g.addColorStop(1,'rgba(2,6,9,0)');
    ctx.save();ctx.fillStyle=g;ctx.fillRect(0,0,width,height);ctx.restore();
  }
  if(grade.vignette){
    ctx.save();
    const g=ctx.createRadialGradient(width*.5,height*.5,Math.min(width,height)*.35,width*.5,height*.5,Math.hypot(width,height)*.56);
    g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,grade.vignetteColor??`rgba(0,4,8,${grade.vignette})`);
    ctx.fillStyle=g;ctx.fillRect(0,0,width,height);ctx.restore();
  }
}
