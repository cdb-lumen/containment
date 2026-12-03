import * as T from 'three';
import {environmentClock} from '../lighting/HotFixtureSurface';

type OccupancyMask = { mask: Uint8ClampedArray; width: number; height: number };

/** Sample a compact 2D occupancy grid for skipping empty membrane tiles. */
function occupancyMask(canvas: HTMLCanvasElement): OccupancyMask {
  const height = document.createElement('canvas');
  height.width = 192;
  height.height = Math.max(2, Math.round(192 * canvas.height / canvas.width));
  const ctx = height.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(canvas, 0, 0, height.width, height.height);
  const { data } = ctx.getImageData(0, 0, height.width, height.height);
  return { mask: data, width: height.width, height: height.height };
}

/** Draw the shallow relief from the same alpha mask as the deposited material.
 * A mipmapped normal texture keeps slopes smooth without softening flat paint. */
function relief(canvas: HTMLCanvasElement) {
  const height = document.createElement('canvas');
  height.width = Math.min(512, canvas.width);
  height.height = Math.max(2, Math.round(height.width * canvas.height / canvas.width));
  const ctx = height.getContext('2d',{willReadFrequently:true})!;
  ctx.drawImage(canvas, 0, 0, height.width, height.height);
  const {data} = ctx.getImageData(0, 0, height.width, height.height);
  const normal = new Uint8Array(data.length);
  const level = (x:number, y:number) => {
    const i = (Math.max(0, Math.min(height.height-1, y))*height.width + Math.max(0, Math.min(height.width-1, x)))*4;
    return data[i+3]/255 * (.45 + data[i+1]/255);
  };
  for(let y=0; y<height.height; y++) for(let x=0; x<height.width; x++) {
    const dx = level(x-1,y)-level(x+1,y), dy = level(x,y+1)-level(x,y-1);
    const inv = 1/Math.hypot(dx,dy,1), i=(y*height.width+x)*4;
    normal[i]=128+127*dx*inv; normal[i+1]=128+127*dy*inv;
    normal[i+2]=128+127*inv; normal[i+3]=255;
  }
  const texture=new T.DataTexture(normal,height.width,height.height);
  texture.flipY=true; texture.magFilter=T.LinearFilter; texture.minFilter=T.LinearMipmapLinearFilter;
  texture.generateMipmaps=true; texture.anisotropy=8; texture.needsUpdate=true;
  return texture;
}

/** Skip empty tiles between painted regions. Sample the same relief
 * mask with a two-texel margin for the filtered fringe. Still one mesh/draw. */
function membraneGeometry(w:number,d:number,occupancy:OccupancyMask):T.PlaneGeometry {
  const cols=16,rows=12;
  const geometry=new T.PlaneGeometry(w,d,cols,rows),indices:number[]=[];
  const {width,height,mask}=occupancy;
  for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
    const x0=Math.max(0,Math.floor(col*width/cols)-2),x1=Math.min(width,Math.ceil((col+1)*width/cols)+2);
    const y0=Math.max(0,Math.floor(row*height/rows)-2),y1=Math.min(height,Math.ceil((row+1)*height/rows)+2);
    let ink=false;
    for(let y=y0;y<y1&&!ink;y++)for(let x=x0;x<x1;x++){
      if(mask[(y*width+x)*4+3]){ink=true;break;}
    }
    if(ink){const a=row*(cols+1)+col,b=a+cols+1;indices.push(a,b,a+1,b,b+1,a+1);}
  }
  geometry.setIndex(indices);
  return geometry;
}

/** The painter uses room coordinates. Alpha leaves the original floor visible,
 * and all marks share a single prepared, disposable floor mesh. */
export function paintIncidentDeck(root:T.Group,name:string,bounds:[number,number,number,number],
  paint:(c:CanvasRenderingContext2D)=>void,height=.020, illumination?:(c:CanvasRenderingContext2D)=>void):void {
  const [left,top,width,depth]=bounds;
  const largest=Math.max(width,depth,1);
  const pixelScale=Math.min(2.4,3072/largest);
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(64,Math.round(width*pixelScale));
  canvas.height=Math.max(64,Math.round(depth*pixelScale));
  const c=canvas.getContext('2d')!;
  c.scale(canvas.width/width,canvas.height/depth);c.translate(-left,-top);paint(c);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  const wet=/fluid|frozen|resin|diagnostic|swarm/.test(name);
  // These deposits sit over the biased named-space paint and trim.
  const roomDressing=/^room4[01]-/.test(name);
  const flatDeck=roomDressing||name==='frame16-deck-wear';
  const normalMap=flatDeck?undefined:relief(canvas);
  const layered=roomDressing||name==='inc13-cryo-fluid'||name==='inc13-frozen-discharge'||name==='inc13-containment-annulus-deck';
  // The named-space slabs already use -2. Keep flush service inlays above
  // those slabs at grazing angles while raised machine feet still occlude them.
  const bias=layered||name==='frame16-deck-wear'?-5:-1;
  // Empty texels contribute no color. Skip the lit material work outside the
  // painted deck, while keeping the filtered edges and every nonzero sample.
  const alphaTest=1e-8;
  const material=new T.MeshStandardMaterial({map,...(normalMap?{normalMap}:{}),roughness:wet?.22:.94,metalness:wet?.13:.02,
    transparent:true,alphaTest,depthWrite:false,polygonOffset:true,polygonOffsetFactor:bias,polygonOffsetUnits:bias});
  if(illumination){
    const emissionScale=Math.min(pixelScale,2048/largest);
    const light=document.createElement('canvas');
    light.width=Math.max(64,Math.round(width*emissionScale));
    light.height=Math.max(64,Math.round(depth*emissionScale));
    const brush=light.getContext('2d')!;
    brush.fillStyle='black';brush.fillRect(0,0,light.width,light.height);
    brush.scale(light.width/width,light.height/depth);brush.translate(-left,-top);
    illumination(brush);
    const emission=new T.CanvasTexture(light);emission.colorSpace=T.SRGBColorSpace;emission.anisotropy=8;
    material.emissiveMap=emission;material.emissive.setHex(0xffffff);material.emissiveIntensity=.36;
    material.addEventListener('dispose',()=>emission.dispose());
  }
  if(name.includes('swarm')||name==='inc13-resin-runout'){
    material.emissiveMap=map;material.emissive.setHex(0xfca5ec);material.emissiveIntensity=.66;
  }
  if(normalMap)material.addEventListener('dispose',()=>normalMap.dispose());
  material.userData.actorMaterial = true;
  material.addEventListener('dispose',()=>map.dispose());
  const useMembrane=roomDressing||name.includes('swarm')||name==='frame16-deck-wear';
  const geometry=useMembrane?membraneGeometry(width/32,depth/32,occupancyMask(canvas)):new T.PlaneGeometry(width/32,depth/32);
  const mesh=new T.Mesh(geometry.rotateX(-Math.PI/2),material);
  mesh.receiveShadow=true;mesh.name=name;
  if (roomDressing) mesh.renderOrder = 2;mesh.position.set((left+width/2)/32,height,(top+depth/2)/32);root.add(mesh);
}

/** Thin overlapping banks of mist drift a few units over the source. */
export function creepingVapour(root:T.Group,banks:readonly (readonly [number,number,number,number,number])[]):void {
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=96;
  const c=canvas.getContext('2d')!;
  for(let i=0;i<15;i++){
    const x=32+i*13,y=49+7*Math.sin(i*1.24),r=17+8*Math.sin(i*.72);
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'rgba(182,205,211,.30)');g.addColorStop(.65,'rgba(152,180,190,.12)');g.addColorStop(1,'rgba(152,180,190,0)');
    c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const material=new T.MeshBasicMaterial({map,transparent:true,opacity:.48,depthWrite:false});
  material.userData.actorMaterial = true;
  material.addEventListener('dispose',()=>map.dispose());
  for(const [x,z,w,d,angle] of banks){
    const mesh=new T.Mesh(new T.PlaneGeometry(w/32,d/32).rotateX(-Math.PI/2),material);
    mesh.position.set(x/32,.13,z/32);mesh.rotation.y=angle;mesh.name='inc13-ground-vapour';
    mesh.onBeforeRender=()=>{const phase=environmentClock.value*.36+x;
      mesh.position.x=(x+6*Math.sin(phase))/32;mesh.position.z=(z+3*Math.cos(phase))/32;mesh.updateMatrixWorld();};
    root.add(mesh);
  }
}
