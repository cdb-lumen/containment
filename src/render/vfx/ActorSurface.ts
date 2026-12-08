import {patchAuthoredActorFinish} from './AuthoredActorFinish';
import * as T from 'three';
import {patchActorRegions} from '../ActorRegions';
import {actorArenaKey} from '../lighting/ArenaKey';
import {optimizeLocalLights} from '../lighting/LocalLightShading';

// Re-light the authored ink and flat paint from the same finite source as
// the deck. Multiplication preserves black seams and the creature value cap.
const arenaCelResponse = /* glsl */ `
uniform vec4 actorArenaKey;
float arenaCelGain(vec3 viewNormal, vec3 viewPosition){
  if(actorArenaKey.w<=0.)return 1.;
  vec3 delta=(viewMatrix*vec4(actorArenaKey.xyz,1.)).xyz+viewPosition;
  float r2=max(.001,dot(delta,delta));
  float reach=1.-smoothstep(36.,100.,r2);
  float weight=reach*min(1.,actorArenaKey.w/(2.+r2));
  float facing=dot(viewNormal,delta*inversesqrt(r2));
  return mix(1.,mix(.72,1.,smoothstep(.12,.40,facing)),weight);
}
`;

// Rest-space waves form shallow pores, parallel limb flutes and small sac dimples.
const creatureHide = `
#ifdef BRUTE_PLANES
varying vec3 vPlateEdge;
varying vec3 vRestNormal;
varying float vHeavyZone;
varying float vHeavyPart;
float heavyInk(){
  vec3 dx=dFdx(vPlateEdge), dy=dFdy(vPlateEdge);
  vec3 distancePx=vPlateEdge/max(sqrt(dx*dx+dy*dy),vec3(.00001));
  return 1.-smoothstep(.22,.78,min(distancePx.x,min(distancePx.y,distancePx.z)));
}
#endif
#ifdef BROOD_PLANES
uniform float actorHideFrequency;
float hideFinish(vec3 position, bool limb, bool sac) {
  vec3 p = position * actorHideFrequency * (sac ? 1.45 : 1.);
  vec3 phase = vec3(dot(p,vec3(.84,.22,.50)), dot(p,vec3(-.32,.90,.31)), dot(p,vec3(.23,-.55,.80)));
  vec3 footprint = fwidth(phase);
  vec3 wave = cos(phase + .42*sin(phase.yzx*.51));
  vec3 filtered = 1.-smoothstep(vec3(.85),vec3(2.75),footprint);
  float pore = smoothstep(-.22,.77,(wave.x+wave.y+wave.z)/3.);
  float contrast = limb ? wave.y*filtered.y : ((sac ? 2.*pore-1. : 1.-2.*pore))*min(filtered.x,min(filtered.y,filtered.z));
  return .92+.08*contrast;
}
#endif
`;

/** Shared uniforms per actor, never per mesh or frame; adds no draws or resources. */
export function actorSurface(materials: readonly T.MeshStandardMaterial[], friendly = false, elite = false, hideFrequency = 18) {
  const contact={value:new T.Vector4()};
  const strikeLight={value:new T.Vector4()};
  const coldState={value:0};
  const form={value:new T.Vector4()};
  const grip={value:new T.Vector4()};
  const bossPalm={value:[new T.Vector3(),new T.Vector3()]};
  const warden={value:0},wallRecoil={value:0},matron={value:0};
  const broodPrime={value:0},castShade={value:0},shedShoulder={value:0};
  const plateOpening={value:0},plateBounds={value:new T.Vector4(0,1,0,1)};
  const plateTorso={value:new T.Vector2(0,1)},stageLight={value:1};
  const flash = { value: 0 }, dissolve = { value: 0 }, flashIntensity = { value: 1 };
  const rimColor = { value: new T.Color(friendly ? 0x8fd2ff : elite ? 0xc1d8e5 : 0x91b9d1) };
  const camouflage = { value: 1 }, deathStyle = { value: 0 };
  const rimStrength = { value: friendly ? .085 : elite ? .24 : .19 };   // CREATURE23: a faint cool back-rim on the marine in crowds
  // LIGHT13 hierarchy: marine = brightest, most saturated figure (self-lit plates,
  // rig colour on top-facing armour, hot visor); creatures = dark masses with a
  // cool rim and hot lanterns. x: body value / plate lift, y: rig crown, z: emissive gain.
  const hierarchy = { value: new T.Vector3(friendly ? .42 : .42, friendly ? .55 : 0, friendly ? 1.35 : elite ? 2.3 : 1.8) };
  const lanternColor = { value: new T.Color(0xffffff) };
  const reveal = { value: 0 }, attackLoad = { value: 0 };
  const rigColor = { value: new T.Color(0xffd063) }, bodyHue = { value: new T.Color(0x43312b) }, eliteBody = { value: elite ? 1 : 0 };
  // CREATURE26: lit albedo per atlas zone (armour, plate, flesh, bone); families keep the SHADER25b levels unless set.
  const zoneLevel = { value: new T.Vector4(.040, .056, .15, .165) }, wetPick = { value: 0 };
  for (const material of materials) {
    material.userData.containmentMarineSurface=friendly;
    if (material.userData.authoredActorFinish) {
      patchAuthoredActorFinish(material, {
        actorStageLight: stageLight, actorFlash: flash, actorFlashIntensity: flashIntensity,
        actorReveal: reveal, actorDissolve: dissolve, actorCamouflage: camouflage,
        actorStrikeLight: strikeLight, actorContact: contact, broodRelease: broodPrime, actorColdState: coldState,
      });
      optimizeLocalLights(material);
      continue;
    }
    const previous = material.onBeforeCompile;
    const previousKey = material.customProgramCacheKey();
    material.onBeforeCompile = (shader, renderer) => {
      previous.call(material, shader, renderer);
      Object.assign(shader.uniforms, { actorArenaKey,actorShedShoulder:shedShoulder,actorStageLight:stageLight,actorPlateTorso:plateTorso,actorPlateOpening:plateOpening,actorPlateBounds:plateBounds,actorFlash: flash, actorDissolve: dissolve, actorFlashIntensity: flashIntensity, actorRimColor: rimColor, actorRimStrength: rimStrength, actorCamouflage: camouflage, actorDeathStyle: deathStyle, actorHierarchy: hierarchy, actorReveal: reveal, actorRigColor: rigColor });
      if (!friendly) Object.assign(shader.uniforms, {actorStrikeLight:strikeLight,actorBroodPrime:broodPrime,actorColdState:coldState,actorContact:contact,actorHideFrequency:{value:hideFrequency},actorBroodForm:form,actorWarden:warden,actorWallRecoil:wallRecoil,actorMatron:matron,heavyGrip:grip,bossPalm,actorCastShade:castShade, actorLanternColor: lanternColor, actorAttackLoad: attackLoad, actorBodyHue: bodyHue, actorEliteBody: eliteBody, actorZoneLevel: zoneLevel, actorWet: wetPick});
      shader.vertexShader = (friendly ? 'attribute float marinePaint; varying float vRigPaint;\n' : '') + 'uniform float actorPlateOpening;uniform vec4 actorPlateBounds;varying vec3 actorPosition;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nactorPosition=position;' + (friendly ? 'vRigPaint=marinePaint;' : '')).replace('#include <skinning_vertex>', `#include <skinning_vertex>
float plateTop=smoothstep(.48,.72,(position.y-actorPlateBounds.x)/actorPlateBounds.y);
transformed.z+=sign(position.z-actorPlateBounds.z)*actorPlateOpening*actorPlateBounds.w*.055*plateTop;
transformed.y+=actorPlateOpening*actorPlateBounds.y*.025*plateTop;`);
      if(material.defines?.BROOD_PLANES){
        shader.vertexShader='attribute float broodInterior; varying float vBroodInterior; varying float broodRestUp;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvBroodInterior=broodInterior;broodRestUp=normal.z;');
        shader.fragmentShader='varying float vBroodInterior; varying float broodRestUp;\n'+shader.fragmentShader;
      }
      if(material.defines?.BRUTE_PLANES){
        shader.vertexShader='uniform vec3 bossPalm[2];uniform vec4 heavyGrip;uniform float actorAttackLoad;uniform float actorWarden;attribute float _heavyzone; varying float vHeavyZone; varying float vHeavyPart; attribute vec3 plateEdge; varying vec3 vPlateEdge; varying vec3 vRestNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvPlateEdge=plateEdge;vRestNormal=normal;vHeavyZone=mod(_heavyzone,16.);vHeavyPart=floor(_heavyzone/16.);'+`
// The peak of the displacement sits at the olecranon. It fades to
// zero at the planted heel and at the shoulder socket.
float support=position.y<0.?heavyGrip.x:heavyGrip.y;
float elbowZ=mix(3.35,2.42,actorWarden);
float heelZ=mix(2.65,1.52,actorWarden);
float elbow=smoothstep(heelZ,elbowZ,position.z)*(1.-smoothstep(elbowZ,elbowZ+.75,position.z));
float arm=smoothstep(1.95,2.65,abs(position.y))*smoothstep(-1.25,-.55,position.x);
if(actorWarden>.5){
 float pad=arm*(1.-smoothstep(1.55,3.4,position.z));
 transformed+=pad*(position.y<0.?bossPalm[0]:bossPalm[1]);
}
transformed.x-=1.10*elbow*arm*support;
transformed.z-=.31*elbow*arm*support;
float breast=(1.-smoothstep(1.5,2.55,abs(position.y)))*smoothstep(-2.,.1,position.x);
float bearing=max(heavyGrip.x,heavyGrip.y)*breast;
transformed.x+=.32*bearing;
transformed.z-=.29*bearing;
// Roll off the distal knuckles. The padded heel rises first, then the
// middle phalanges, leaving the claw tips down for the last part of support.
float peel=position.y<0.?heavyGrip.z:heavyGrip.w;
float handX=position.x-mix(0.,.68,actorWarden);
float heel=arm*smoothstep(1.45,1.98,handX)*(1.-smoothstep(2.18,3.70,handX));
heel*=1.-smoothstep(heelZ,heelZ+.42,position.z);
transformed.z+=.43*heel*peel;
if(actorWarden<.5){
 float jaw=smoothstep(2.4,3.6,position.x)*(1.-smoothstep(.76,1.0,abs(position.y)))*(1.-smoothstep(3.9,4.25,position.z));
 transformed.z+=(.29-.63*actorAttackLoad)*jaw;
 transformed.x-=.17*(1.-actorAttackLoad)*jaw;
 float digits=smoothstep(2.5,3.65,position.x)*smoothstep(1.9,2.35,abs(position.y))*(1.-smoothstep(2.65,3.,position.z));
 float load=position.y<0.?heavyGrip.x:heavyGrip.y;
 transformed.y+=(position.y-sign(position.y)*3.)*digits*.31*load;
 transformed.z-=digits*.18*load;
}`);
      }
      // HEAVY42 supplies the zone and boundary-distance varyings on its authored meshes.
      const heavyStatus=shader.vertexShader.includes('varying float vHeavyZone;')?'#define AUTHORED_HEAVY_STATUS 1\n':'';
      shader.fragmentShader = arenaCelResponse+heavyStatus+`${friendly ? 'varying float vRigPaint;' : 'uniform vec4 actorStrikeLight;uniform float actorBroodPrime;uniform float actorColdState;uniform vec4 actorContact;uniform vec4 actorBroodForm;uniform float actorWarden;uniform float actorWallRecoil;uniform float actorMatron;uniform float actorCastShade;uniform vec3 actorLanternColor;uniform float actorAttackLoad;uniform vec3 actorBodyHue;uniform float actorEliteBody;uniform vec4 actorZoneLevel;uniform float actorWet;'}uniform vec3 actorHierarchy;uniform float actorReveal;uniform vec3 actorRigColor;uniform float actorStageLight;uniform float actorShedShoulder;uniform vec2 actorPlateTorso;uniform float actorPlateOpening;uniform vec4 actorPlateBounds;uniform float actorFlash;uniform float actorDissolve;uniform float actorFlashIntensity;uniform vec3 actorRimColor;uniform float actorRimStrength;uniform float actorCamouflage;uniform float actorDeathStyle;varying vec3 actorPosition;\n` + creatureHide + shader.fragmentShader
        .replace('#include <map_fragment>', `#include <map_fragment>
${friendly?'':'float creatureBone=0.0;'}
${!friendly && material.userData.k11Original ? `
// CREATURE18: the atlas paints the blades at rest value (matte cool grey, low chroma);
// a loaded strike lifts only that plane, still below the marine's plates.
vec3 boneAlbedo=diffuseColor.rgb;
float boneChroma=max(boneAlbedo.r,max(boneAlbedo.g,boneAlbedo.b))-min(boneAlbedo.r,min(boneAlbedo.g,boneAlbedo.b));
float bonePlane=smoothstep(.09,.15,dot(boneAlbedo,vec3(.2126,.7152,.0722)))*(1.0-smoothstep(.07,.12,boneChroma));
creatureBone=bonePlane;
float strikingRegion=step(1.5,vActorRegion)*step(vActorRegion,5.5);
float creatureStrike=mix(1.0,1.55,actorAttackLoad*strikingRegion*bonePlane);` : 'float creatureStrike=1.0;'}
${friendly?'':`// SHADER25: one flat albedo per material zone, set straight after the atlas sample so
// status casts (frost) and death tints still colour it, as the marine's plates.
// SHADER25b: material zones come from a clean, unposterised atlas sample at the automatic
// mip (painted strokes averaged, no posterise steps). Natural gaps in
// the bakes' value distribution split dark armour, mid plate, warm flesh and bone;
// each zone has one flat albedo, so the light alone makes its second value.
#ifdef USE_MAP
vec3 zoneAlbedo=sampledDiffuseColor.rgb*diffuse;
#else
vec3 zoneAlbedo=diffuseColor.rgb;
#endif
float zoneValue=dot(zoneAlbedo,vec3(.2126,.7152,.0722));
float zoneMid=smoothstep(.075,.095,zoneValue),zoneFlesh=smoothstep(.19,.23,zoneValue),zoneBone=smoothstep(.40,.46,zoneValue);
// Armour and plate lit (.040/.056) sit at or below the flesh shadow plane (.15 x .30).
float zoneLevel=mix(mix(mix(actorZoneLevel.x,actorZoneLevel.y,zoneMid),actorZoneLevel.z,zoneFlesh),actorZoneLevel.w,zoneBone);
// Family hue unifies the creature; zones keep most of their own hue, armour less chroma.
vec3 familyHue=actorBodyHue/max(.005,dot(actorBodyHue,vec3(.2126,.7152,.0722)));
vec3 zoneHue=mix(familyHue,zoneAlbedo/max(zoneValue,.001),.7);
zoneHue=mix(vec3(1.),zoneHue,mix(.45,1.0,zoneFlesh));
zoneHue=min(zoneHue/max(.05,dot(zoneHue,vec3(.2126,.7152,.0722))),vec3(2.4));
// Elites and champions wear a darker body so gold and bone stand out by value.
zoneLevel*=mix(1.0,.80,actorEliteBody*(1.0-zoneBone));
diffuseColor.rgb=zoneHue*zoneLevel;
#ifdef BROOD_PLANES
// K11 flat atlas cells. Keep eyes, muzzle, blade edge, sac lobes and rank
// trim on the existing finish. Carrier adds brood skin, fold and sac skin.
ivec2 broodCell=ivec2(floor(vMapUv*4.0));
int broodBand=broodCell.x+4*(3-broodCell.y);
bool broodBody=broodBand<=1 || broodBand==6 || (actorBroodForm.w==1. && broodBand>=8 && broodBand<=10);
bool broodFinish=actorBroodForm.x>=-1. || actorContact.y>0.;
// The Matron's distal sac follows the tip joint (torso region). Select
// its raised hind volume in the skin's Z-up bind pose, clear of the legs.
bool sacTip=vActorRegion==1. && actorPosition.x < -1. && actorPosition.z > 9.5;
bool broodSac=actorBroodForm.w==1. && (broodBand==9 || broodBand==10 || vActorRegion==7. || sacTip);
// The fourth form component identifies the shared atlas layout.
bool carrierSkin=actorBroodForm.w==1., crawlerSkin=actorBroodForm.w==2.;
bool spitterSkin=actorBroodForm.w==3., stalkerSkin=actorBroodForm.w==4.;
// HEAVY47: the Matron's whole egg sac (atlas band 6 on her mesh, the organ region and the
// distal tip) is one painted mass; the geometry buffer files it with the brood marks.
bool matronSac=carrierSkin && actorMatron>.5 && (broodBand==6 || broodSac || floor(vActorRegion+.5)==7.);
// A single camera-facing cap in bind space groups the shell across atlas
// islands. The dark sides and forelimbs keep the head silhouette separate.
bool crawlerHook=crawlerSkin && (broodBand==2 || broodBand==5) &&
                 actorPosition.x>.52 && abs(actorPosition.y)>.09;
bool spitterSac=spitterSkin && broodBand==3 && actorPosition.x<1.6 && actorPosition.z>3.4;
bool sacPatch=carrierSkin && (broodBand==11 || broodSac || (broodBand==3 && vActorRegion==7.));
bool trunk=vActorRegion<=2. || vActorRegion==7.;
float capWidth=crawlerSkin?mix(.42,.26,smoothstep(-.8,.65,actorPosition.x)):
               spitterSkin?1.33:stalkerSkin?1.01:3.2;
bool broodMark=(trunk || spitterSac || sacPatch) && abs(actorPosition.y)<capWidth && broodRestUp>.05;
broodBody=broodBody || spitterSac || crawlerHook || broodBand==3 || broodBand==4;
vec3 broodPaint=carrierSkin?vec3(.288,.173,.352):crawlerSkin?vec3(.336,.247,.149):
                spitterSkin?vec3(.254,.334,.147):vec3(.186,.316,.424);
if(broodFinish && broodBody){
  float value=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
  diffuseColor.rgb=broodSac ? .76*mix(vec3(value),diffuseColor.rgb,.72)
                            : vec3(.84,.73,1.08)*clamp(value*.68,.032,.105);
}
#endif
#ifdef BRUTE_PLANES
// Flat atlas cells in GLTF's top-down UV order. Bone, lead and gilt carry
// the face, weapon edge and elite trim. The legacy elite mantle uses gold.
ivec2 cell=ivec2(floor(vMapUv*4.0));
int band=cell.x+4*(3-cell.y);
bool eliteTrim=band==7 || (band==8 && (vActorRegion==2.0 || vActorRegion==4.0));
float heavyPaint=floor(vHeavyZone+.5);
// The geometry buffer uses wardenMaw to exempt the lit organ from the
// final creature value ceiling. Keep the exemption inside the dark lining.
vec2 throatTongue=vec2((actorPosition.y-.08)/.61,(actorPosition.z-3.45)/.089);
throatTongue.x=(throatTongue.x-.19*throatTongue.y)*(1.+.31*throatTongue.y);
float tongueBorder=dot(throatTongue,throatTongue);
bool wardenMaw=actorWarden>.5 && (heavyPaint==9. ||
  (actorWallRecoil>.5 && (heavyPaint==12. || (heavyPaint==13. && tongueBorder<1.))));
if(wardenMaw)diffuseColor.rgb=vec3(.025,.012,.005);
bool bruteFace=heavyPaint==7. || heavyPaint==8. || (actorWarden>.5 && heavyPaint==14.);
if(bruteFace)diffuseColor.rgb=vec3(.68,.605,.48);
bool bruteBody=actorWarden>.5 ? !bruteFace && !wardenMaw : band!=2 && band!=5 && !eliteTrim;
if(bruteBody) {
  vec3 crown=mix(vec3(.034,.062,.043),vec3(.090,.047,.030),actorWarden);
  diffuseColor.rgb=band==1 ? crown : vec3(.020,.025,.014);
  creatureStrike=1.0;
}
// HEAVY39: the plate cell is the near-black underbody (neck, armpits, flanks, joints, knuckles) under lighter
// dorsal bands; eye slits share it. Status finishes keep their own ink.
if(bruteBody && band==6)diffuseColor.rgb*=.18;
#endif`}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
${friendly ? `// Keep the paint chromatic through the shared light bands.
vec3 paintLuma=vec3(.2126,.7152,.0722);
vec3 paintedCeramic=vec3(.74,.78,.82)*actorRigColor;
float darkestPaint=min(paintedCeramic.r,min(paintedCeramic.g,paintedCeramic.b));
paintedCeramic=max(vec3(0.),paintedCeramic-darkestPaint);
paintedCeramic*=max(1.0,.38/max(.01,dot(paintedCeramic,paintLuma)));
// The ram face and dorsal modules reuse the shoulder paint mask. Keep
// their rig pigment on a narrow transverse band over graphite enamel.
float equipmentPaint=step(1.5,vRigPaint);
vec3 equipmentColour=mix(vec3(.09,.105,.115),paintedCeramic,.09+.55*step(abs(actorPosition.z-9.7),.12));
paintedCeramic=mix(paintedCeramic,equipmentColour,equipmentPaint);
diffuseColor.rgb=mix(diffuseColor.rgb,paintedCeramic,step(.5,vRigPaint));
// Forward is -X in the Z-up bind pose. The luminous brow bends across
// the front of the crown so its closed end points along the gaze.
float helmet=step(vRigPaint,-.5);
float browDistance=abs(actorPosition.x+.74-.72*abs(actorPosition.y));
float browSpan=step(abs(actorPosition.y),.90)*step(12.90,actorPosition.z)*helmet;
float visorBand=(1.-smoothstep(.19,.25,browDistance))*browSpan;
float cowl=helmet*smoothstep(12.9,13.3,actorPosition.z);
diffuseColor.rgb*=mix(1.,.33,cowl);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012,.044,.06),(1.-smoothstep(.35,.41,browDistance))*browSpan);` : ''}
${friendly?'':'diffuseColor.rgb*=creatureStrike;'}
float plateHeight=(actorPosition.y-actorPlateBounds.x)/actorPlateBounds.y;
if(actorShedShoulder>.5 && plateHeight>.66 && actorPosition.z-actorPlateBounds.z>actorPlateBounds.w*.46 && abs(actorPosition.x-actorPlateTorso.x)<actorPlateTorso.y*.87)discard;
if(actorPlateOpening>.05&&plateHeight>.72&&abs(actorPosition.x-actorPlateTorso.x)<actorPlateTorso.y&&abs(actorPosition.z-actorPlateBounds.z)<actorPlateBounds.w*.15*actorPlateOpening)discard;
${friendly?`float ash=fract(sin(dot(floor(actorPosition*65.0),vec3(12.9898,78.233,37.719)))*43758.5453);
if(ash<actorDissolve)discard;`:`// CREATURE18: crisp rest-pose top-down wipe instead of per-voxel noise holes.
float ash=(1.0-actorDissolve*1.08)-plateHeight;
if(actorDissolve>0.0&&ash<0.0)discard;`}
// Death finish stays inside authored regions; no stochastic fracture lines.
float deathFracture=step(1.5,vActorRegion)*step(vActorRegion,2.5);
if(actorDeathStyle>.5&&actorDeathStyle<1.5)diffuseColor.rgb*=vec3(.64,1.06,1.24);
if(actorDeathStyle>1.5&&actorDeathStyle<2.5)diffuseColor.rgb*=.54;
if(actorDeathStyle>3.5)diffuseColor.rgb=diffuseColor.rgb*vec3(.80,.72,1.12)+vec3(.018,.008,.035);
if(actorDeathStyle>2.5&&actorDeathStyle<3.5)diffuseColor.rgb=diffuseColor.rgb*vec3(.62,.78,.50)+vec3(.006,.014,.003);
${friendly ? '' : 'diffuseColor.rgb*=mix(.55,1.0,actorCamouflage);'}
${friendly?'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.9,.98,1.0),actorFlash*actorFlashIntensity*.35);':'float actorHit=step(.25,actorFlash)*actorFlashIntensity;diffuseColor.rgb*=1.0-.48*actorHit;'}`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
${friendly ? '// SHADE15: room light keeps only a slight colour cast on the marine (no per-panel light cuts; soft bands live in GraphicSurface).\nfloat marineChroma=smoothstep(.15,.35,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))-min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b)));reflectedLight.directDiffuse*=mix(1.0,.72,marineChroma);float marineAlbedoLuma=max(.01,dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)));reflectedLight.directDiffuse=mix(diffuseColor.rgb*dot(reflectedLight.directDiffuse,vec3(.2126,.7152,.0722))/marineAlbedoLuma,reflectedLight.directDiffuse,.025);reflectedLight.indirectDiffuse=mix(diffuseColor.rgb*dot(reflectedLight.indirectDiffuse,vec3(.2126,.7152,.0722))/marineAlbedoLuma,reflectedLight.indirectDiffuse,.025);reflectedLight.directSpecular=vec3(dot(reflectedLight.directSpecular,vec3(.2126,.7152,.0722)))*.35;reflectedLight.indirectSpecular=vec3(dot(reflectedLight.indirectSpecular,vec3(.2126,.7152,.0722)))*.35;' : ''}`)
        .replace('#include <opaque_fragment>', `${friendly?'':`// SHADER25: the body keeps its two light bands; only a flat value ceiling applies.
// Organ emission is exempt; rim, status colour and the hit rim share the budget.
vec3 creatureBody=max(outgoingLight-lanternEmission,vec3(0.));
float bodyValue=dot(creatureBody,vec3(.2126,.7152,.0722));
float ceiling=.25;
#ifdef BRUTE_PLANES
if(bruteFace)ceiling=.355;
#endif
float bounded=min(bodyValue,ceiling);
float contactShade=actorCastShade*(1.-smoothstep(.0,.25,actorContact.y));
outgoingLight=creatureBody*(bounded/max(bodyValue,.0001))*(1.-.84*contactShade)+lanternEmission;
#ifdef BRUTE_PLANES
if(actorBroodForm.x>=-1.){
  // HEAVY47: the Warden keeps rust as a hue, not as saturation (value rule).
  vec3 middle=mix(vec3(.034,.034,.047),vec3(.048,.025,.019),actorWarden);
  vec3 crown=mix(vec3(.063,.066,.087),vec3(.114,.058,.041),actorWarden);
  // Mouth colour belongs to the attack and the punish window; at rest it stays in shadow.
  float mouthLit=max(actorAttackLoad,actorWallRecoil);
  vec3 paint=vec3(.012,.012,.017);
  float rankBone=actorEliteBody*(1.-actorWarden);
  if(heavyPaint==5. || heavyPaint==3.)paint=middle;
  if(heavyPaint==2. || heavyPaint==6.)paint=middle;
  if(heavyPaint==7.)paint=mix(vec3(.132,.124,.111),vec3(.150,.128,.098),actorWarden)*(1.-.34*actorWallRecoil);
  if(heavyPaint==8.)paint=vec3(.079,.073,.065);
  // HEAVY47: one anatomy for the Brute, the elite and the Warden, three value bands per mass.
  // A dark back with the crowns as plates inside it (one step lighter, never lighter than the
  // flank, so they cannot read as stripes); one flank value for trunk and limbs; light working
  // ends. Crown paint that wraps onto a limb (the Warden's forearm bands) joins the flank. No
  // per-facet highlight: a narrow key turns the flank planes without breaking them into patches.
  if(heavyPaint<=6.){
    float lateral=abs(actorPosition.y);
    bool limb=actorWarden<.5 ? lateral>1.95 : lateral>2.15;
    // Hands: the Brute club below the wrist; the Warden's chest-skinned pads.
    bool hand=actorWarden<.5 ? limb && actorPosition.x>1.55 && actorPosition.z<2.78
                             : limb && actorPosition.x>1.75 && actorPosition.z<1.75;
    bool tip=actorPosition.z<.34 || (hand && actorPosition.x>(actorWarden<.5?3.05:3.35));
    bool leg=actorPosition.z<(actorWarden<.5?2.25:1.95) && actorPosition.x<.60;
    // One contiguous dorsal plane per trunk, bounded by a single line that
    // falls towards the hips; faceted normals would stripe the curve.
    float backLine=actorWarden<.5 ? 3.95-.16*actorPosition.x : 3.25-.12*actorPosition.x;
    bool trunk=!limb && !leg;
    bool crownPlate=trunk && heavyPaint==1.;
    bool dorsal=trunk && actorPosition.z>backLine;
    vec3 band=crownPlate ? middle*.64 : dorsal ? middle*.42 : middle;
    float key=dot(normalize(vNormal),normalize(vec3(-.35,.85,.40)));
    if(!dorsal && !crownPlate)band*=mix(.86,1.14,smoothstep(-.15,.75,key));
    // From the game camera the hand shows its back and knuckles: the whole
    // hand carries the light band, its claw tips one step lighter.
    vec3 light=mix(middle*2.7,crown*1.1,.35);
    if(hand)band=light;
    if(tip)band=light*1.18;
    paint=band*mix(1.,.84,rankBone);
  }
  if(rankBone>.5){
    float part=floor(vHeavyPart+.5);
    vec3 antler=vec3(.115,.096,.066);
    bool dorsal=part>=6. && part<=12.;
    // HEAVY47: rank reads from the crest, the prong and the horn tips; the painted
    // plate edges and the shoulder diagonal were patches on the banded body.
    bool crest=dorsal && heavyPaint==1. && abs(actorPosition.y)<.15;
    if(crest)paint=antler;
    if(part==1.)paint=vec3(.14,.128,.109);
    // At broadside the swept horns cross the shoulder. Reserve bone for
    // their outer tips so the dark shaft stays distinct from the crown rims.
    if(part==3. || part==5.)paint=abs(actorPosition.y)>2.85 ? antler : vec3(.038,.042,.033);
  }
  if(heavyPaint==11.){
    // The tongue sits inside a dark lower lip. Both boundaries move with the jaw.
    bool tongue=abs(actorPosition.y)<.52 && actorPosition.x>4.55;
    paint=tongue?vec3(.53,.27,.12)*mix(.30,1.,mouthLit):vec3(.013,.008,.009);
  }
  if(heavyPaint==10.)paint=mix(vec3(.014,.011,.017),vec3(.068,.033,.062),actorAttackLoad);
  if(heavyPaint==9.){
    float facet=smoothstep(.07,.12,actorPosition.y+.32*(actorPosition.x-5.));
    paint=mix(vec3(.12,.042,.067),vec3(.27,.12,.155),facet)*mix(.30,1.,mouthLit);
  }
  if(heavyPaint==12.)paint=vec3(.072,.027,.043)*mix(.45,1.,mouthLit);
  if(heavyPaint==13.){
    // The lining stays exposed between the jaws even at a frontal wall hit.
    // A tapered root and a diagonal side facet carry the tongue into this view.
    vec2 fold=vec2(throatTongue.x+.28*throatTongue.y,throatTongue.y+.20);
    float tip=abs(fold.x)*(1.05+.28*fold.y)+abs(fold.y)*.65;
    float side=smoothstep(.06,.14,fold.x+.32*fold.y);
    vec3 tongue=mix(vec3(.15,.050,.079),vec3(.28,.115,.145),side);
    paint=mix(vec3(.009,.004,.008),tongue,(1.-smoothstep(.85,.95,tip))*actorWallRecoil);
  }
  if(heavyPaint==14.)paint=vec3(.183,.168,.141);
  if(actorWarden>.5 && heavyPaint==7.)paint*=mix(1.,.46,actorWallRecoil);
  vec3 n=normalize(vNormal);
  float facing=abs(dot(n,normalize(vViewPosition)));
  float rim=step(.17,dot(n,normalize(vec3(-.78,.40,.48))))*step(facing,min(.35,1.2*fwidth(facing)));
  outgoingLight=mix(mix(paint,vec3(.19,.23,.24),rim*step(heavyPaint,6.)),vec3(.008,.011,.009),heavyInk());
}
#endif
#ifdef BROOD_PLANES
// The UV cell comes from the winning K11 primitive and is constant across a face.
bool broodLimb=vActorRegion>=3. && vActorRegion<=5.;
bool broodTop=(broodBand==1 || spitterSac) && !broodLimb;
if(broodFinish && (broodBody || sacPatch) && !broodMark){
 vec3 flatInk=broodTop?vec3(.096,.081,.121):vec3(.047,.039,.065);
 if(broodBand==6 || broodLimb)flatInk=vec3(.025,.022,.037);
 if(sacPatch)flatInk=broodBand==9?vec3(.108,.052,.141):vec3(.064,.029,.090);
 float slope=fwidth(vBroodInterior);
 // At coarse sampling omit subpixel seams on limbs and antialias shell boundaries.
 float line=broodLimb?0.:step(.0001,slope)*(1.-smoothstep(.16,.16+max(.001,slope),vBroodInterior));
 outgoingLight=mix(flatInk,vec3(.012,.010,.020),line)*actorStageLight*actorCamouflage;
 outgoingLight+=vec3(.085,.11,.15)*keyRim;
}
if(crawlerSkin && broodBody && !broodMark)
 outgoingLight=mix(vec3(.036,.033,.030),vec3(.068,.060,.054),float(broodTop))*actorStageLight;
float broodLuma=dot(outgoingLight,vec3(.2126,.7152,.0722));
outgoingLight=mix(vec3(broodLuma),outgoingLight,.48)*min(1.,.135/max(.0001,broodLuma));
// Carry the cap value onto the outside keratin ridge. The inner face
// stays in shadow, preserving the gap against either floor or armour.
bool hookRidge=crawlerHook && actorPosition.y<-.45 && broodRestUp>-.15;
bool bladeRidge=stalkerSkin && abs(actorPosition.y)>1.05 && broodRestUp>.12
                && (broodBand==2 || broodBand==3 || broodBand==5);
if(hookRidge || bladeRidge)
 outgoingLight=mix(vec3(.20),broodPaint,.36)*actorStageLight*actorCamouflage;
if(broodMark){
 float exposure=stalkerSkin?mix(.90,1.,actorCamouflage):actorCamouflage;
 outgoingLight=broodPaint*actorStageLight*exposure;
}
// HEAVY47: the Matron in three bands instead of a lilac cloud. Dark legs carry her, a mid
// carapace torso is the frame, and the egg sac is one continuous lilac mass (top to belly,
// no facet threshold) divided by rib seams across its length. A bone head marks the front.
if(carrierSkin && actorMatron>.5 && broodFinish){
 float region=floor(vActorRegion+.5);
 // Each leg's upper face rolls one step lighter so neighbouring legs separate.
 vec3 matronPaint=vec3(.020,.017,.026)*mix(1.,1.55,smoothstep(.15,.85,broodRestUp));
 if(region==1. || region==6.)matronPaint=vec3(.056,.049,.064);
 if(region==2.)matronPaint=vec3(.150,.132,.110);
 if(matronSac){
  float roll=smoothstep(-.55,.65,broodRestUp);
  float along=dot(actorPosition.xz,normalize(vec2(-.6,.8)))/1.55;
  float seam=abs(fract(along)-.5);
  float rib=1.-smoothstep(.035,.035+max(.012,fwidth(along)),seam);
  matronPaint=mix(broodPaint*.26,broodPaint*.94,roll)*(1.-.55*rib);
 }
 outgoingLight=matronPaint*actorStageLight*actorCamouflage+vec3(.085,.11,.15)*keyRim*(matronSac?.4:1.);
}
#endif
// Light the resting paint before adding hit, charge and status accents.
outgoingLight*=arenaCelGain(normalize(normal),vViewPosition);
// Break the light along the actual posed silhouette. Keep identity paint and
// the loaded head/striking limbs free of elemental emission.
bool contactSkin=lanternPeak<.015 && vActorRegion<6.5;
#ifdef BROOD_PLANES
contactSkin=contactSkin && !(broodFinish && broodMark);
#endif
#ifdef BRUTE_PLANES
if(bruteBody && !wardenMaw && !eliteTrim)contactSkin=true;
#endif
if(actorContact.z>0. && contactSkin){
 vec3 edge=actorContact.x<1.5?vec3(.75,1.15,1.38):actorContact.x<2.5?vec3(1.65,.53,.09):vec3(1.26,.92,.47);
 // Light the shell facets facing the impact source through the recovery.
 vec3 incoming=normalize(mat3(viewMatrix)*vec3(-cos(actorContact.w),.56,-sin(actorContact.w)));
 float flank=smoothstep(.18,.88,dot(normalize(normal),incoming));
 outgoingLight+=edge*actorContact.z*(.025+flank*(.68+.86*smoothstep(.18,.65,actorRim)));
}else if(actorContact.x>=3.5 && actorContact.y>0. && contactSkin){
 float safe=1.-step(.02,actorAttackLoad)*step(1.5,vActorRegion)*step(vActorRegion,5.5);
 float vein=sin(dot(actorPosition,vec3(1.67,.86,1.22))+.65*sin(actorPosition.z*2.1));
 float energy=smoothstep(.025,.34,actorRim)*(.26+.74*smoothstep(-.45,.58,vein));
 float deposit=smoothstep(.48,.94,vein)*(.25+.52*limb);
#ifdef BRUTE_PLANES
 if(bruteBody)deposit=0.;
#endif
 outgoingLight+=vec3(1.29,.90,.47)*max(energy,deposit)*safe*actorContact.y*(1.55+.45*actorFlashIntensity);
}else if(actorContact.x<3.5 && actorContact.y>0.){
 vec3 accent=actorContact.x<1.5?vec3(.31,.66,.89):actorContact.x<2.5?vec3(.74,.27,.048):
             actorContact.x<3.5?vec3(.48,.22,.86):vec3(.48,.37,.22);
 bool top=false;
 bool identityMark=lanternPeak>.015;
#ifdef BRUTE_PLANES
 top=bruteBody && band==1;
 identityMark=wardenMaw || (!bruteBody && identityMark);
 contactSkin=bruteBody && !bruteFace && !wardenMaw && !eliteTrim;
#ifdef AUTHORED_HEAVY_STATUS
 float statusZone=floor(vHeavyZone+.5);
 top=statusZone==1. || (actorColdState==2. && statusZone==4.);
 identityMark=statusZone==9.;
 contactSkin=statusZone<=6. && heavyInk()<.35;
#endif
#endif
#ifdef BROOD_PLANES
 bool frozenShell=actorColdState==2. && crawlerSkin && broodBody && vActorRegion<=2.
                  && actorPosition.z>.52 && abs(actorPosition.y)<.36;
 top=(broodTop || broodSac || frozenShell) && !broodMark;
 identityMark=broodMark;
 contactSkin=(broodBody || broodSac) && !identityMark;
#endif
 if(contactSkin){
  bool chilled=actorContact.x<1.5 && actorColdState==1.;
  bool frozen=actorContact.x<1.5 && actorColdState==2.;
  // Chilled skin keeps the moving shell planes. Ice caps the tops while
  // the flank and ink still describe the species beneath the frost.
  if(frozen)accent=actorPosition.y<0.?vec3(.51,.80,1.):vec3(.74,.93,1.);
  float tint=top && !chilled?.40*actorContact.y:0.;
  outgoingLight=mix(outgoingLight,accent,tint);
  outgoingLight+=accent*actorContact.y*step(frozen?.34:.62,actorRim)*.72;
 }else if(identityMark){
  outgoingLight*=mix(vec3(1.),.68+.24*accent,actorContact.y);
 }
}
#if defined(BROOD_PLANES) || defined(STRIKE_SOCKET_LIGHT)
if(actorStrikeLight.w>0.){
 vec3 tip=(viewMatrix*vec4(actorStrikeLight.xyz,1.)).xyz;
 float tipMask=1.-smoothstep(.09,.27,length(vViewPosition+tip));
 vec3 strikePaint=vec3(.84,.39,.18);
#ifdef BROOD_PLANES
 if(crawlerSkin && broodRestUp<.15)strikePaint=vec3(.96,.65,.42);
#endif
 outgoingLight=mix(outgoingLight,strikePaint,actorStrikeLight.w*tipMask);
}
#endif`}
${friendly?`float signature=max(visorBand,max(browLight*helmet,domePaint));
outgoingLight*=mix(arenaCelGain(normalize(normal),vViewPosition),1.,signature);`:''}
#include <opaque_fragment>`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float actorRim=pow(1.0-clamp(dot(normalize(normal),normalize(vViewPosition)),0.0,1.0),${friendly?'4.2':'3.0'});
${friendly ? `// SHADE15: one even self-light over the whole suit.
// The shipped marine stores its bind pose in Z-up authoring units.
float browLight=smoothstep(.04,.30,min(totalEmissiveRadiance.g,totalEmissiveRadiance.b)-totalEmissiveRadiance.r)*smoothstep(11.4,12.2,actorPosition.z);
float domePaint=step(.5,vRigPaint)*(1.-equipmentPaint)*smoothstep(9.0,10.2,actorPosition.z);
totalEmissiveRadiance+=vec3(.24,.42,.50)*actorReveal*smoothstep(.65,.96,actorRim);
float signatureEdge=smoothstep(.08,.55,actorRim)*max(browLight,domePaint);
totalEmissiveRadiance=mix(totalEmissiveRadiance*.48,vec3(.035,1.05,1.20),max(visorBand,browLight*helmet))*actorHierarchy.z+diffuseColor.rgb*actorHierarchy.x*.30*actorStageLight;
totalEmissiveRadiance+=vec3(.72,.77,.80)*signatureEdge*(1.0-actorDissolve);` : `float limb=step(2.5,vActorRegion)*step(vActorRegion,5.5);
// SHADER25: a thin cool rim on the key-light side of the silhouette only.
vec3 creatureKey=vec3(-.52,.42,.74); // the shared screen key of the two light planes
vec3 creatureFacing=normalize(normal);
float keyRim=smoothstep(.80,.88,1.0-clamp(dot(creatureFacing,normalize(vViewPosition)),0.0,1.0))*smoothstep(-.05,.25,dot(normalize(creatureFacing.xy+vec2(1e-4)),normalize(creatureKey.xy+vec2(1e-4))));
#define HAS_CREATURE_LANTERN
float lanternPeak=max(totalEmissiveRadiance.r,max(totalEmissiveRadiance.g,totalEmissiveRadiance.b));
// SHADE15: no white dorsal/crest highlight (read as a headlamp); a dim cool shell lift keeps form, lantern stays the only emissive.
vec3 lanternEmission=actorLanternColor*lanternPeak*smoothstep(.015,.045,lanternPeak)*actorHierarchy.z*(1.0+actorReveal);
totalEmissiveRadiance=lanternEmission;
// CREATURE26: a small wet specular pick from the fixed key, on flesh zones only (0 = off for families not rebuilt).
float wetPick=pow(max(dot(normalize(vNormal),normalize(creatureKey+normalize(vViewPosition))),0.0),48.0);
totalEmissiveRadiance+=vec3(.62,.66,.62)*actorWet*zoneFlesh*(1.0-zoneBone)*smoothstep(.35,.75,wetPick)*actorStageLight*actorCamouflage;`}
#ifdef BROOD_PLANES
lanternEmission=vec3(0.);
totalEmissiveRadiance=vec3(0.);
#endif
#ifdef BRUTE_PLANES
if(wardenMaw || bruteBody || (bruteFace && actorWarden>.5)){
  lanternEmission=vec3(0.);
  totalEmissiveRadiance=lanternEmission;
  keyRim*=actorReveal;
}
#endif
float ashEdge=actorDissolve>0.0?1.0-smoothstep(${friendly?'actorDissolve,actorDissolve+.045,ash':'0.0,.03,ash'}):0.0;
vec3 deathColor=actorDeathStyle>3.5?vec3(.22,.12,.39):actorDeathStyle>.5&&actorDeathStyle<1.5?vec3(.14,.34,.43):actorDeathStyle>2.5?vec3(.08,.14,.025):vec3(.22,.035,.006);
float deathContact=actorDeathStyle>.5?deathFracture*.16*actorRim*(1.0-actorDissolve):0.0;
totalEmissiveRadiance+=${friendly?'actorRimColor':'mix(actorRimColor,vec3(.55,.78,1.0),.85)'}*${friendly?'actorRim':'keyRim'}*(actorRimStrength+actorReveal*.28${friendly?'':'+.12+.06*limb'})${friendly?'':'*(1.0-.6*creatureBone)'}*actorStageLight*mix(.35,1.0,actorCamouflage)+mix(vec3(1.8,.48,.08),deathColor*5.0,step(.5,actorDeathStyle))*ashEdge*actorFlashIntensity${friendly?'':'*.35'}+deathColor*deathContact;${friendly?'':'\ntotalEmissiveRadiance+=vec3(.16,.19,.23)*smoothstep(.67,.93,actorRim)*actorHit;'}`);
    };
    material.customProgramCacheKey = () => `${previousKey}:${friendly ? 'actor-surface-marine28-arena:marine' : 'actor-surface-heavy47-arena:alien'}`;
    material.needsUpdate = true;
    optimizeLocalLights(material);
    patchActorRegions(material,friendly);
  }
  return {
    /** Ease the claw-tip glow so a strike-owner hand-off cross-fades instead of blinking. */
    strike(point:T.Vector3|undefined,strength:number,dt?:number){
      const target=point?strength:0,light=strikeLight.value;
      if(point)light.set(point.x,point.y,point.z,light.w);
      light.w=dt===undefined?target:light.w+(target-light.w)*Math.min(1,dt*(target>light.w?18:10));
      if(light.w<.004&&!point)light.w=0;
    },
    cold(frozen:boolean,chilled:boolean){coldState.value=frozen?2:chilled?1:0;},
    contact(kind:number,strength:number,accent:number,bearing:number){contact.value.set(kind,strength,accent,bearing);},
    form(shadow:number,edge:number,shadowGain:number,carrier:number){form.value.set(shadow,edge,shadowGain,carrier);},
    formShadow(threshold:number){form.value.x=threshold;},
    grip(left:number,right:number,leftPeel:number,rightPeel:number,offsets:T.Vector3[]) { grip.value.set(left,right,leftPeel,rightPeel);bossPalm.value=offsets; },
    wallRecoil(active:boolean) { wallRecoil.value=active?1:0; },
    warden(active:boolean) { warden.value=active?1:0; },
    matron(active:boolean) { matron.value=active?1:0; },
    prime(value:number){broodPrime.value=value;},
    castShade(value:number) { castShade.value=value; },
    load(value:number) { attackLoad.value = T.MathUtils.clamp(value, 0, 1); },
    lantern(color:number) { lanternColor.value.setHex(color); },
    rig(color:number) { rigColor.value.setHex(color); },
    body(color:number) { bodyHue.value.setHex(color); },
    zones(armour:number,plate:number,flesh:number,bone:number,wet=0) { zoneLevel.value.set(armour,plate,flesh,bone);wetPick.value=wet; },
    stage(value:number) { stageLight.value=T.MathUtils.clamp(value,0,1); },
    plateBounds(minY:number,height:number,centerZ:number,spanZ:number,centerX=0,torsoHalfWidth=1) { plateBounds.value.set(minY,height,centerZ,spanZ);plateTorso.value.set(centerX,torsoHalfWidth); },
    shedShoulder(value:number) { shedShoulder.value=value; },
    expose(value:number) { plateOpening.value=T.MathUtils.clamp(value,0,1); },
    identity(color:number,champion=false,strength?:number) { rimColor.value.setHex(color);eliteBody.value=champion||elite?1:0;rimStrength.value=strength??(champion?.28:elite?.24:.19); },
    reveal(value: number) { reveal.value = value; },
    hit(value: number) { flash.value = T.MathUtils.clamp(value, 0, 1); },
    dissolve(value: number) { dissolve.value = T.MathUtils.clamp(value, 0, 1); },
    setFlashIntensity(value: number) { flashIntensity.value = T.MathUtils.clamp(value, 0, 1); },
    death(style: 'none'|'frost'|'burn'|'acid'|'arc') { deathStyle.value = style==='frost'?1:style==='burn'?2:style==='acid'?3:style==='arc'?4:0; },
    camouflage(value: number) { camouflage.value = T.MathUtils.clamp(value, .15, 1); },
    reset() { strikeLight.value.w=0;coldState.value=0;broodPrime.value=0;contact.value.set(0,0,0,0);shedShoulder.value=0;castShade.value=0;attackLoad.value=0;reveal.value=0;stageLight.value=1;plateOpening.value=0;flash.value = dissolve.value = 0; camouflage.value = 1; deathStyle.value = 0; },
  };
}
