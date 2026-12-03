import {type CameraRig,CAMERA_DISTANCE,CAMERA_OFFSET_Y,CAMERA_OFFSET_Z} from './CameraRig';
import {type DrawnMarineEnvelope} from './DrawnMarineEnvelope';
import {MARINE_FRAME_MARGIN_CSS,MARINE_ENVELOPE_POINTS,marineEnvelopePoint} from './MarineFramingEnvelope';
import * as T from 'three';
import {type CombatViewport,type HudCombatFraming} from './HudCombatFraming';

type Boundary = readonly Readonly<{x:number;y:number}>[];
/** Sealed encounter objectives and the brief opening cue live in game units. */
function shutterFramingPoint(game: {
  readonly shutterCameraPoint?:{x:number;y:number};
  readonly relayShutter?:{x:number;y:number;width:number;height:number};
}) {
  const cue=game.shutterCameraPoint;
  if(cue)return cue;
  const shutter=game.relayShutter;
  return shutter && {x:shutter.x+shutter.width/2,y:shutter.y+shutter.height/2};
}

type Camera = T.OrthographicCamera | T.PerspectiveCamera;

/** Final presentation limits, measured in CSS pixels at the reference height. */
export const HERO_MIN_PIXELS = 100;
export const HERO_EMERGENCY_PIXELS = HERO_MIN_PIXELS*.85;
export const HERO_NORMAL_PIXELS = 112;
const HERO_SHALLOW_MAX_PIXELS = 122;
const ENGAGEMENT_OUTSIDE_LIMIT = .18;
export const ROOM_OUTSIDE_LIMIT = .18;
const COMPACT_ROOM_OUTSIDE_LIMIT = .07;

const HERO_ENGAGED_PIXELS = 108;
const HERO_MAX_PIXELS = 150;
const SAFE_FEET_RADIUS = .72;
const SAFE_WEAPON_RADIUS = 1.28;
const SAFE_HEAD_RADIUS = .55;

export type CameraPlan = { x: number; z: number; zoom: number; zoomFloor: number; fresh: boolean; smallX: boolean; smallZ: boolean; };

/** Plans a stable deck view and protects the final rendered pose. */
export class RoomCombatFraming {
  private readonly point = new T.Vector3();
  private readonly target = new T.Vector3();
  private readonly presentationFocus = new T.Vector3();
  private readonly corners = new Float64Array(8);
  private readonly polygonA = new Float64Array(128);
  private readonly polygonB = new Float64Array(128);
  private readonly boundsPolygon = [{x:0,y:0},{x:0,y:0},{x:0,y:0},{x:0,y:0}];
  private rig?:CameraRig;
  private ready = false;
  private lastPlayerX = 0;
  private lastPlayerZ = 0;
  private bodyPaddingY = 0;
  private heroHeight = 0;
  private marineAngle = 0;
  private envelope?:DrawnMarineEnvelope;
  private heroFloor = HERO_MIN_PIXELS;
  private shallowZoomFloor = 0;
  private floorDepth = -1;
  private floorHeroHeight = -1;
  private floorCameraHeight = -1;
  private floorCameraUpY = -1;
  private floorCameraUpZ = -1;
  private floorProjectionTop = -1;
  private floorProjectionBottom = -1;
  private floorViewportTop = -1;
  private floorViewportBottom = -1;
  private roomLeft = 0;
  private roomTop = 0;
  private roomRight = 0;
  private roomBottom = 0;
  private hadInsets = false;
  private readonly room = {left:0, top:0, right:0, bottom:0};
  private readonly deck = {left:0, top:0, right:0, bottom:0};
  private readonly frame = {left:0, top:0, right:0, bottom:0};
  private readonly projected = {left:0, top:0, right:0, bottom:0};
  private readonly solved = {lookX:0, lookZ:0, smallX:false, smallZ:false, outside:0};
  private readonly savedPosition = new T.Vector3();
  private readonly savedRotation = new T.Quaternion();
  private readonly savedMatrix = new T.Matrix4();
  private readonly savedWorld = new T.Matrix4();
  private readonly savedWorldInverse = new T.Matrix4();
  private readonly savedProjection = new T.Matrix4();
  private readonly savedProjectionInverse = new T.Matrix4();
  readonly diagnostics = {emergencyPullback:false,heroPixels:0, outside:0, hullOutside:0, heroBoundsPixels:0, outsideLimit:ROOM_OUTSIDE_LIMIT, centeredX:false, centeredZ:false, smallX:false, smallZ:false, outsideX:0, outsideZ:0, shallowZoomFloor:0};

  reset(): void {
    this.ready = false;
    this.hadInsets = false;
    this.floorDepth = -1;
  }

  private readRoom(width:number, depth:number, boundary?:Boundary): void {
    const room = this.room;
    room.left = room.top = 0;
    room.right = width;
    room.bottom = depth;
    if (!boundary?.length) return;
    room.left = room.top = Infinity;
    room.right = room.bottom = -Infinity;
    for (const p of boundary) {
      room.left = Math.min(room.left, p.x / 32);
      room.right = Math.max(room.right, p.x / 32);
      room.top = Math.min(room.top, p.y / 32);
      room.bottom = Math.max(room.bottom, p.y / 32);
    }
  }

  private overscanCap(cssHeight:number): number {
    return T.MathUtils.lerp(COMPACT_ROOM_OUTSIDE_LIMIT, ROOM_OUTSIDE_LIMIT,
      T.MathUtils.clamp((cssHeight - 720) / (1080 - 720), 0, 1));
  }

  private setFrame(camera:Camera, v:CombatViewport, paddingY:number): void {
    const aspect = camera instanceof T.PerspectiveCamera ? camera.aspect : (camera.right-camera.left)/(camera.top-camera.bottom);
    const paddingX = paddingY / aspect;
    this.frame.left = v.left + paddingX * (v.left > -.99999 ? .5 : 1);
    this.frame.right = v.right - paddingX * (v.right < .99999 ? .5 : 1);
    this.frame.top = v.top - paddingY * (v.top < .99999 ? .5 : 1);
    this.frame.bottom = v.bottom + paddingY * (v.bottom > -.99999 ? .5 : 1);
  }

  private readDeck(camera:Camera, viewport:CombatViewport): void {
    this.deckCorners(camera, viewport);
    const c = this.corners;
    this.deck.left = Math.min(c[0], c[2], c[4], c[6]);
    this.deck.right = Math.max(c[0], c[2], c[4], c[6]);
    this.deck.top = Math.min(c[1], c[3], c[5], c[7]);
    this.deck.bottom = Math.max(c[1], c[3], c[5], c[7]);
  }

  private setZoom(camera:Camera, zoom:number): void {
    if (camera.zoom === zoom) return;
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
  }

  private pose(camera:Camera, distance:number, x:number, z:number): void {
    camera.position.set(x, CAMERA_OFFSET_Y / CAMERA_DISTANCE * distance, z + CAMERA_OFFSET_Z / CAMERA_DISTANCE * distance);
    camera.lookAt(x, 0, z);
    camera.updateMatrixWorld();
  }

  plan(camera:Camera, viewHeight:number, desiredWorldX:number, desiredWorldZ:number,
    playerX:number, playerZ:number, heroHeight:number, roomWidth:number, roomDepth:number,
    boundary:Boundary | undefined, viewport:CombatViewport, cssHeight:number,
    bossActive:boolean, isZeroDt:boolean, snapOnInsetInit:boolean, out:CameraPlan,
    engagement?:HudCombatFraming, encounter?:Parameters<typeof shutterFramingPoint>[0], rig?:CameraRig): void {
    this.rig = rig;
    this.target.set(desiredWorldX,0,desiredWorldZ);
    engagement?.biasTarget(playerX,playerZ,this.target);
    const objective=encounter && shutterFramingPoint(encounter);
    if (objective) {
      const dx=objective.x/32-playerX, dz=objective.y/32-playerZ;
      const weight=Math.min(.44,4/Math.max(.001,Math.hypot(dx,dz)));
      this.target.lerp(this.point.set(playerX+dx*weight,0,playerZ+dz*weight),.65);
    }
    desiredWorldX=this.target.x;
    desiredWorldZ=this.target.z;
    this.readRoom(roomWidth, roomDepth, boundary);
    const {left, top, right, bottom} = this.room;
    const hasInsets = viewport.left > -.9999 || viewport.right < .9999 || viewport.top < .9999 || viewport.bottom > -.9999;
    const teleported = this.ready && isZeroDt && Math.hypot(playerX - this.lastPlayerX, playerZ - this.lastPlayerZ) > 4;
    const fresh = !this.ready || teleported || Math.abs(this.roomLeft-left)>1e-6 || Math.abs(this.roomTop-top)>1e-6 ||
      Math.abs(this.roomRight-right)>1e-6 || Math.abs(this.roomBottom-bottom)>1e-6 ||
      (snapOnInsetInit && !this.hadInsets && hasInsets);
    this.lastPlayerX = playerX;
    this.lastPlayerZ = playerZ;
    this.ready = true;
    this.roomLeft = left;
    this.roomRight = right;
    this.roomTop = top;
    this.roomBottom = bottom;
    this.hadInsets = hasInsets;

    this.savedPosition.copy(camera.position);
    this.savedRotation.copy(camera.quaternion);
    this.savedMatrix.copy(camera.matrix);
    this.savedWorld.copy(camera.matrixWorld);
    this.savedWorldInverse.copy(camera.matrixWorldInverse);
    this.savedProjection.copy(camera.projectionMatrix);
    this.savedProjectionInverse.copy(camera.projectionMatrixInverse);
    const originalZoom = camera.zoom;
    const worldNeedsUpdate = camera.matrixWorldNeedsUpdate;
    const distance = camera instanceof T.PerspectiveCamera
      ? viewHeight / (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2))) : CAMERA_DISTANCE;
    try {
      this.pose(camera, distance, 0, 0);
      this.setZoom(camera, 1);
      this.deckPoint(camera, viewport.centerX, viewport.centerY);
      const centerX = this.point.x, centerZ = this.point.z;
      const refSpan = Math.max(.0001, this.heroSpan(camera, centerX, centerZ, heroHeight));
      this.heroFloor = HERO_MIN_PIXELS;
      const roomZoomFloor = this.minimumShallowZoom(camera, viewport, bottom - top, heroHeight);
      this.setFrame(camera, viewport, MARINE_FRAME_MARGIN_CSS * 2 / Math.max(1, cssHeight));
      this.readBody(camera, centerX, centerZ, heroHeight, true);
      const frame = this.frame, body = this.projected;
      const maxZoom = Math.max(.01, Math.min(HERO_MAX_PIXELS / refSpan,
        (frame.right-frame.left)/Math.max(.0001, body.right-body.left),
        (frame.top-frame.bottom)/Math.max(.0001, body.top-body.bottom)));
      const engaged=bossActive||!!objective||engagement?.hasEngagement;
      const reach=bossActive||objective?1:T.MathUtils.smoothstep(engagement?.engagementReach??0,3,10);
      const targetPixels=engaged?T.MathUtils.lerp(HERO_ENGAGED_PIXELS,HERO_MIN_PIXELS,reach):HERO_NORMAL_PIXELS;
      const targetZoom = Math.min(maxZoom, Math.max(roomZoomFloor,
        targetPixels / refSpan));
      const zoomFloor = Math.max(roomZoomFloor, Math.min(targetZoom, HERO_MIN_PIXELS / refSpan));
      const cap = this.overscanCap(cssHeight);
      const usableCap = Math.max(0, cap - .025);
      const applyLimit = Math.max(ENGAGEMENT_OUTSIDE_LIMIT, cap);
      const planOutsideLimit = applyLimit - .02;
      this.setRectangle(left, top, right, bottom);
      this.setFrame(camera, viewport, (MARINE_FRAME_MARGIN_CSS + 2) * 2 / Math.max(1, cssHeight));

      const playerSpan = () => this.heroSpan(camera, playerX, playerZ, heroHeight);
      const solve = (zoom:number) => this.solveForZoom(camera, distance, zoom, desiredWorldX, desiredWorldZ,
        playerX, playerZ, heroHeight, viewport, usableCap);
      const solved = this.solved;
      const findZoomForSpan = (targetSpan:number, minZ:number, maxZ:number): number => {
        solve(minZ);
        if (playerSpan() >= targetSpan) return minZ;
        solve(maxZ);
        if (playerSpan() <= targetSpan) return maxZ;
        let low = minZ, high = maxZ;
        for (let pass = 0; pass < 12; pass++) {
          const mid = (low + high) * .5;
          solve(mid);
          if (playerSpan() >= targetSpan) high = mid;
          else low = mid;
        }
        return high;
      };
      const findSmallGuard = (minZ:number, maxZ:number): number => {
        solve(minZ);
        if (!solved.smallX && !solved.smallZ) return minZ;
        let low = minZ, high = maxZ;
        for (let pass = 0; pass < 14; pass++) {
          const mid = (low + high) * .5;
          solve(mid);
          if (!solved.smallX && !solved.smallZ) high = mid;
          else low = mid;
        }
        return Math.min(maxZ, high + 1e-5);
      };

      const minFloor = Math.min(roomZoomFloor, targetZoom);
      const lowBound = Math.max(minFloor, Math.min(targetZoom, HERO_EMERGENCY_PIXELS * .8 / refSpan));
      let zoom = targetZoom;
      solve(zoom);
      let normalZoomFloor = zoomFloor;
      if (!solved.smallX && !solved.smallZ) {
        const initSpan = playerSpan();
        const z100 = findZoomForSpan(HERO_MIN_PIXELS + .01, lowBound, maxZoom);
        normalZoomFloor = Math.max(minFloor, Math.min(targetZoom, z100));
        if (initSpan < HERO_MIN_PIXELS + .01 && z100 > zoom) zoom = Math.min(maxZoom, z100);
        solve(zoom);
        if (!solved.smallX && !solved.smallZ && solved.outside > planOutsideLimit) {
          const zSmallGuard = findSmallGuard(lowBound, zoom);
          const zMinNormal = Math.min(zoom, Math.max(roomZoomFloor, zSmallGuard, z100));
          solve(zMinNormal);
          if (!solved.smallX && !solved.smallZ && solved.outside <= planOutsideLimit) {
            let low = zMinNormal, high = zoom;
            for (let pass = 0; pass < 14; pass++) {
              const mid = (low + high) * .5;
              solve(mid);
              if (!solved.smallX && !solved.smallZ && solved.outside <= planOutsideLimit &&
                playerSpan() >= HERO_MIN_PIXELS) low = mid;
              else high = mid;
            }
            zoom = low;
          } else if (!solved.smallX && !solved.smallZ && solved.outside <= applyLimit) {
            zoom = zMinNormal;
          } else {
            const z85 = findZoomForSpan(HERO_EMERGENCY_PIXELS + .01, lowBound, zMinNormal);
            const zMinEmerg = Math.min(zMinNormal, Math.max(roomZoomFloor, zSmallGuard, z85));
            solve(zMinEmerg);
            if (!solved.smallX && !solved.smallZ && solved.outside <= applyLimit) {
              let low = zMinEmerg, high = zMinNormal;
              for (let pass = 0; pass < 14; pass++) {
                const mid = (low + high) * .5;
                solve(mid);
                if (!solved.smallX && !solved.smallZ && solved.outside <= applyLimit &&
                  playerSpan() >= HERO_EMERGENCY_PIXELS) low = mid;
                else high = mid;
              }
              zoom = low;
            } else {
              zoom = zMinEmerg;
            }
          }
          solve(zoom);
        }
      }
      if (solved.smallX || solved.smallZ) {
        this.readBody(camera, playerX, playerZ, heroHeight, true);
        let candidate = zoom, bestZoom = zoom, bestViolation = this.verticalViolation();
        if (body.top > frame.top + 1e-6 || body.bottom < frame.bottom - 1e-6) {
          for (let pass = 0; pass < 10 && candidate < maxZoom; pass++) {
            candidate = Math.min(maxZoom, candidate * 1.025);
            solve(candidate);
            this.readBody(camera, playerX, playerZ, heroHeight, true);
            const violation = this.verticalViolation();
            if ((!solved.smallX && !solved.smallZ) || violation < bestViolation - 1e-6) {
              bestZoom = candidate;
              bestViolation = violation;
            }
            if ((!solved.smallX && !solved.smallZ) ||
              (body.top <= frame.top + 1e-6 && body.bottom >= frame.bottom - 1e-6)) break;
          }
          zoom = bestZoom;
          if (zoom !== candidate) solve(zoom);
        }
      }
      // Fit the group (or its priority pair) on a provisional camera. The
      // spring follows this legal room target, so attacks cannot snap the view.
      if (engagement?.hasEngagement) {
        engagement.refreshFit(camera,this.point,true);
        if (!engagement.diagnostics.fit || !engagement.attackingContactsVisible(camera,this.point)) {
          this.presentationFocus.set(solved.lookX,0,solved.lookZ);
          const minEngageZoom=Math.max(roomZoomFloor,HERO_EMERGENCY_PIXELS/refSpan);
          engagement.protectEngagement(camera,this.presentationFocus,playerX,playerZ,SAFE_WEAPON_RADIUS,
            heroHeight,this.point,this.target,minEngageZoom,true,4,false,true);
          const candZoom=Math.min(zoom,Math.max(minEngageZoom,camera.zoom));
          desiredWorldX+=this.presentationFocus.x-solved.lookX;
          desiredWorldZ+=this.presentationFocus.z-solved.lookZ;
          solve(candZoom);
          if ((!solved.smallX && !solved.smallZ && solved.outside <= applyLimit) || solved.smallX || solved.smallZ) {
            zoom = candZoom;
          } else {
            solve(zoom);
          }
        }
      }
      out.x = solved.lookX;
      out.z = solved.lookZ;
      out.zoom = zoom;
      out.zoomFloor = solved.smallX || solved.smallZ ? Math.min(zoomFloor, zoom) : Math.min(normalZoomFloor, zoom);
      out.fresh = fresh;
      out.smallX = solved.smallX;
      out.smallZ = solved.smallZ;
    } finally {
      camera.position.copy(this.savedPosition);
      camera.quaternion.copy(this.savedRotation);
      camera.zoom = originalZoom;
      camera.matrix.copy(this.savedMatrix);
      camera.matrixWorld.copy(this.savedWorld);
      camera.matrixWorldInverse.copy(this.savedWorldInverse);
      camera.projectionMatrix.copy(this.savedProjection);
      camera.projectionMatrixInverse.copy(this.savedProjectionInverse);
      camera.matrixWorldNeedsUpdate = worldNeedsUpdate;
    }
  }

  private solveForZoom(camera:Camera, distance:number, zoom:number, desiredX:number, desiredZ:number,
    x:number, z:number, height:number, viewport:CombatViewport, usableCap:number): void {
    this.setZoom(camera, zoom);
    this.pose(camera, distance, 0, 0);
    this.deckPoint(camera, viewport.centerX, viewport.centerY);
    const wantX = desiredX - this.point.x, wantZ = desiredZ - this.point.z;
    this.readDeck(camera, viewport);
    const room = this.room, deck = this.deck, solved = this.solved;
    const spanX = deck.right - deck.left, spanZ = deck.bottom - deck.top;
    solved.smallX = spanX > room.right - room.left;
    solved.smallZ = spanZ > room.bottom - room.top;
    const minX = solved.smallX ? (room.left+room.right-deck.left-deck.right)*.5 : room.left-deck.left;
    const minZ = solved.smallZ ? (room.top+room.bottom-deck.top-deck.bottom)*.5 : room.top-deck.top;
    const strictX = T.MathUtils.clamp(wantX, minX, solved.smallX ? minX : room.right-deck.right);
    const strictZ = T.MathUtils.clamp(wantZ, minZ, solved.smallZ ? minZ : room.bottom-deck.bottom);
    const maxX = spanX * usableCap, maxZ = spanZ * usableCap;
    const overX = !solved.smallX && maxX > 1e-4 ? maxX * Math.tanh((wantX-strictX)/maxX) : 0;
    const overZ = !solved.smallZ && maxZ > 1e-4 ? maxZ * Math.tanh((wantZ-strictZ)/maxZ) : 0;
    const focus = this.presentationFocus;
    focus.set(strictX, 0, strictZ);
    this.pose(camera, distance, focus.x, focus.z);
    this.protectBodyCylinder(camera, focus, x, z, height, solved.smallX, solved.smallZ);
    let out = this.outsideFraction(camera, 0, 0, viewport, this.boundsPolygon);
    const remCap = Math.max(0, usableCap - out);
    if ((overX !== 0 || overZ !== 0) && remCap > 1e-7 && usableCap > 1e-7) {
      const scale = remCap / usableCap;
      const sX = overX * scale, sZ = overZ * scale;
      const evalRaw = (fraction:number): number => {
        focus.set(strictX + sX * fraction, 0, strictZ + sZ * fraction);
        this.pose(camera, distance, focus.x, focus.z);
        return this.outsideFraction(camera, 0, 0, viewport, this.boundsPolygon);
      };
      const rawZero = evalRaw(0);
      const targetRaw = rawZero + remCap;
      if (evalRaw(1) > targetRaw) {
        let low = 0, high = 1;
        for (let pass = 0; pass < 14; pass++) {
          const middle = (low + high) * .5;
          if (evalRaw(middle) <= targetRaw) low = middle;
          else high = middle;
        }
        evalRaw(low);
      }
      this.protectBodyCylinder(camera, focus, x, z, height, solved.smallX, solved.smallZ);
      out = this.outsideFraction(camera, 0, 0, viewport, this.boundsPolygon);
    }
    solved.lookX = focus.x;
    solved.lookZ = focus.z;
    solved.outside = out;
  }

  apply(camera:Camera, focus:T.Vector3, x:number, z:number, radius:number, height:number,
    roomWidth:number, roomDepth:number, viewport:CombatViewport, cssHeight:number,
    dt:number, reducedMotion:boolean, boundary?:Boundary, engagement?:HudCombatFraming,
    bodyHeight=height, marineAngle=0, envelope?:DrawnMarineEnvelope,
    reconcileFocus?: (dx:number, dz:number) => void, impulseX=0, impulseZ=0, punchScale=1, zoomFloor=0): void {
    this.readRoom(roomWidth, roomDepth, boundary);
    const {left, top, right, bottom} = this.room;
    const d = this.diagnostics;
    d.outsideLimit = Math.max(ENGAGEMENT_OUTSIDE_LIMIT, this.overscanCap(cssHeight));
    d.emergencyPullback = false;
    this.heroFloor = HERO_MIN_PIXELS;
    this.heroHeight = bodyHeight;
    this.marineAngle = marineAngle;
    this.envelope = envelope;
    this.bodyPaddingY = MARINE_FRAME_MARGIN_CSS * 2 / Math.max(1, cssHeight);
    d.shallowZoomFloor = this.minimumShallowZoom(camera, viewport, bottom-top, height);
    this.setFrame(camera, viewport, this.bodyPaddingY);

    const scratch = this.presentationFocus.copy(focus);
    const incomingX=camera.position.x, incomingZ=camera.position.z;
    const incomingSpan = this.heroSpan(camera, x, z, bodyHeight);
    if (zoomFloor > 0 && camera.zoom >= zoomFloor - 1e-5 &&
      incomingSpan >= HERO_EMERGENCY_PIXELS - 1e-5 && incomingSpan < HERO_MIN_PIXELS) {
      this.heroFloor = HERO_EMERGENCY_PIXELS;
      if (!this.validPose(camera, x, z, viewport)) this.heroFloor = HERO_MIN_PIXELS;
    }
    if (!this.validPose(camera, x, z, viewport)) {
      this.readBody(camera, x, z, bodyHeight, true);
      if (!this.bodyFits()) {
        this.updateDeckDiagnostics(camera, viewport);
        this.protectBodyCylinder(camera, scratch, x, z, bodyHeight, d.smallX, d.smallZ);
        this.contain(camera, scratch, x, z, viewport, true);
      }
      if (!this.validPose(camera, x, z, viewport)) {
        this.fitApplyMargin(camera, scratch, x, z, bodyHeight, viewport);
        this.readBody(camera, x, z, bodyHeight, false);
        if (!this.bodyFits()) {
          const savedX = camera.position.x, savedZ = camera.position.z, savedZoom = camera.zoom;
          this.protectBody(camera, scratch, x, z, bodyHeight);
          this.updateDeckDiagnostics(camera, viewport);
          const span = this.heroSpan(camera, x, z, bodyHeight);
          if (!this.fitsRoomMargin(camera, viewport) || span < this.heroFloor - 1e-5 || span > HERO_MAX_PIXELS + 1e-5) {
            this.move(camera, scratch, savedX - camera.position.x, savedZ - camera.position.z);
            this.setZoom(camera, savedZoom);
            this.updateDeckDiagnostics(camera, viewport);
          }
        }
      }
    }

    if (engagement?.hasEngagement) {
      engagement.refreshFit(camera, this.point);
      if (!engagement.diagnostics.fit || !engagement.attackingContactsVisible(camera, this.point)) {
        let bestX = camera.position.x, bestZ = camera.position.z, bestZoom = camera.zoom;
        const savedFloor = this.heroFloor;
        for (let pass = 0; pass < 8; pass++) {
          if (pass >= 1) this.heroFloor = HERO_EMERGENCY_PIXELS;
          const spanNow = Math.max(.0001, this.heroSpan(camera, x, z, bodyHeight));
          const minZoom = Math.max(d.shallowZoomFloor, camera.zoom * (this.heroFloor + .02) / spanNow);
          if (pass >= 2 && camera.zoom > minZoom + 1e-5) {
            this.setZoom(camera, pass >= 4 ? minZoom : (camera.zoom + minZoom) * .5);
          }
          engagement.protectEngagement(camera, scratch, x, z, radius, bodyHeight, this.point, this.target,
            minZoom, true, pass > 0 ? MARINE_FRAME_MARGIN_CSS : undefined, pass >= 2);
          this.contain(camera, scratch, x, z, viewport, false);
          this.readBody(camera, x, z, bodyHeight, false);
          if (!d.smallX && !d.smallZ && this.fitsRoomMargin(camera, viewport) && !this.bodyFits()) {
            this.balanceCornerClip(camera, scratch, x, z, bodyHeight, viewport);
          }
          if (this.validPose(camera, x, z, viewport)) {
            bestX = camera.position.x; bestZ = camera.position.z; bestZoom = camera.zoom;
            engagement.refreshFit(camera, this.point);
            if (engagement.diagnostics.fit && engagement.attackingContactsVisible(camera, this.point)) break;
          } else {
            this.move(camera, scratch, bestX - camera.position.x, bestZ - camera.position.z);
            this.setZoom(camera, bestZoom);
          }
        }
        if (!this.validPose(camera, x, z, viewport)) {
          this.move(camera, scratch, bestX - camera.position.x, bestZ - camera.position.z);
          this.setZoom(camera, bestZoom);
        }
        this.heroFloor = this.heroSpan(camera, x, z, bodyHeight) < HERO_MIN_PIXELS - 1e-4
          ? HERO_EMERGENCY_PIXELS : savedFloor;
      }
    }

    // Commit the entire constrained clean pose. Shake and punch below remain
    // transient and never become the spring's origin.
    const dx=camera.position.x-incomingX, dz=camera.position.z-incomingZ;
    if (reconcileFocus) reconcileFocus(dx,dz);
    else { focus.x+=dx; focus.z+=dz; }
    this.rig?.reconcileZoom(camera.zoom);

    this.updateDeckDiagnostics(camera, viewport);
    const effImpulseX = d.smallX ? 0 : impulseX;
    const effImpulseZ = d.smallZ ? 0 : impulseZ;
    if (effImpulseX !== 0 || effImpulseZ !== 0 || punchScale < 1 - 1e-7) {
      const cleanX = camera.position.x, cleanZ = camera.position.z, cleanZoom = camera.zoom;
      const minPunchZoom = Math.max(zoomFloor, d.shallowZoomFloor, cleanZoom * this.heroFloor /
        Math.max(.0001, this.heroSpan(camera, x, z, bodyHeight)));
      const targetZoom = Math.min(cleanZoom, Math.max(minPunchZoom, cleanZoom * punchScale));
      const preserveEngage = !!engagement?.hasEngagement && (engagement.refreshFit(camera, this.point), engagement.diagnostics.fit && engagement.attackingContactsVisible(camera, this.point));
      const impulseValid = () => this.validPose(camera, x, z, viewport) && (!preserveEngage || (engagement!.refreshFit(camera, this.point), engagement!.diagnostics.fit && engagement!.attackingContactsVisible(camera, this.point)));
      const applyImpulse = (alpha:number) => {
        this.move(camera, scratch, cleanX + effImpulseX * alpha - camera.position.x,
          cleanZ + effImpulseZ * alpha - camera.position.z);
        this.setZoom(camera, cleanZoom + (targetZoom - cleanZoom) * alpha);
      };
      applyImpulse(1);
      if (!impulseValid()) {
        let low = 0, high = 1;
        for (let pass = 0; pass < 6; pass++) {
          const alpha = (low + high) * .5;
          applyImpulse(alpha);
          if (impulseValid()) low = alpha;
          else high = alpha;
        }
        applyImpulse(low);
      }
    }

    this.updateDeckDiagnostics(camera, viewport);
    // The span uses the 1080px reference height. Convert only for diagnostics.
    const finalHeroSpan = this.heroSpan(camera, x, z, bodyHeight);
    d.heroPixels = finalHeroSpan * cssHeight / 1080;
    d.emergencyPullback = finalHeroSpan < HERO_MIN_PIXELS - 1e-4;
    this.setRectangle(left, top, right, bottom);
    d.outside = this.outsideFraction(camera, roomWidth, roomDepth, viewport, this.boundsPolygon);
    d.hullOutside = this.outsideFraction(camera, roomWidth, roomDepth, viewport, boundary?.length ? boundary : undefined);
    this.readBody(camera, x, z, bodyHeight, false);
    d.heroBoundsPixels = (this.projected.top - this.projected.bottom) * cssHeight * .5;
    const deck = this.deck;
    this.setRectangle(left, deck.top-.001, right, deck.bottom+.001);
    d.outsideX = this.outsideFraction(camera, roomWidth, roomDepth, viewport, this.boundsPolygon);
    this.setRectangle(deck.left-.001, top, deck.right+.001, bottom);
    d.outsideZ = this.outsideFraction(camera, roomWidth, roomDepth, viewport, this.boundsPolygon);
  }

  private bodyViolation(camera:Camera): number {
    const b = this.projected, f = this.frame;
    const aspect = camera instanceof T.PerspectiveCamera
      ? camera.aspect : (camera.right - camera.left) / (camera.top - camera.bottom);
    const vL = Math.max(0, (f.left - b.left) * aspect);
    const vR = Math.max(0, (b.right - f.right) * aspect);
    const vT = Math.max(0, b.top - f.top);
    const vB = Math.max(0, f.bottom - b.bottom);
    return Math.max(vL, vR, vT, vB) + 1e-3 * (vL + vR + vT + vB);
  }

  private balanceCornerClip(camera:Camera, focus:T.Vector3, x:number, z:number, bodyHeight:number,
    viewport:CombatViewport): void {
    const d = this.diagnostics, room = this.room, deck = this.deck, b = this.projected, f = this.frame;
    this.updateDeckDiagnostics(camera, viewport);
    this.readBody(camera, x, z, bodyHeight, false);
    if (d.smallX || d.smallZ || !this.fitsRoomMargin(camera, viewport) || this.bodyFits()) return;
    const startZoom = camera.zoom;
    let bestX = camera.position.x, bestZ = camera.position.z, bestZoom = startZoom;
    let bestScore = this.bodyViolation(camera);
    const restoreBest = () => {
      this.move(camera, focus, bestX - camera.position.x, bestZ - camera.position.z);
      this.setZoom(camera, bestZoom);
      this.updateDeckDiagnostics(camera, viewport);
    };
    for (let pass = 0; pass < 8; pass++) {
      this.readBody(camera, x, z, bodyHeight, false);
      if (this.bodyFits() || !this.shiftBody(camera, focus, x, z, bodyHeight, false, false)) break;
    }
    const xOuter = camera.position.x, zOuter = camera.position.z;
    this.updateDeckDiagnostics(camera, viewport);
    if (d.smallX || d.smallZ) { restoreBest(); return; }
    const xInner = xOuter + Math.max(room.left - deck.left, Math.min(room.right - deck.right, 0));
    const zInner = zOuter + Math.max(room.top - deck.top, Math.min(room.bottom - deck.bottom, 0));
    if (Math.abs(xInner - xOuter) < 1e-4 || Math.abs(zInner - zOuter) < 1e-4) {
      restoreBest();
      return;
    }
    const aspect = camera instanceof T.PerspectiveCamera
      ? camera.aspect : (camera.right - camera.left) / (camera.top - camera.bottom);
    let lo = 0, hi = 1;
    for (let iter = 0; iter < 10; iter++) {
      const m = (lo + hi) * .5;
      const candX = xOuter + (xInner - xOuter) * m;
      this.setZoom(camera, startZoom);
      this.move(camera, focus, candX - camera.position.x, zInner - camera.position.z);
      this.updateDeckDiagnostics(camera, viewport);
      if (d.smallX || d.smallZ || !this.fitsRoomMargin(camera, viewport)) {
        lo = m;
        continue;
      }
      let hiZ = 1;
      this.move(camera, focus, candX - camera.position.x, zOuter - camera.position.z);
      this.updateDeckDiagnostics(camera, viewport);
      if (!d.smallX && !d.smallZ && this.fitsRoomMargin(camera, viewport)) {
        hiZ = 0;
      } else {
        let loZ = 0;
        for (let step = 0; step < 10; step++) {
          const midZ = (loZ + hiZ) * .5;
          this.move(camera, focus, candX - camera.position.x, zOuter + (zInner - zOuter) * midZ - camera.position.z);
          this.updateDeckDiagnostics(camera, viewport);
          if (!d.smallX && !d.smallZ && this.fitsRoomMargin(camera, viewport)) hiZ = midZ;
          else loZ = midZ;
        }
        this.move(camera, focus, candX - camera.position.x, zOuter + (zInner - zOuter) * hiZ - camera.position.z);
      }
      const sp = this.heroSpan(camera, x, z, bodyHeight);
      if (sp < this.heroFloor) {
        const candZoom = startZoom * (this.heroFloor + .01) / Math.max(.0001, sp);
        this.setZoom(camera, candZoom);
        this.updateDeckDiagnostics(camera, viewport);
        if (!d.smallX && !d.smallZ && !this.fitsRoomMargin(camera, viewport)) {
          let loZ = hiZ, hiAdjZ = 1;
          for (let step = 0; step < 6; step++) {
            const midZ = (loZ + hiAdjZ) * .5;
            this.move(camera, focus, candX - camera.position.x, zOuter + (zInner - zOuter) * midZ - camera.position.z);
            this.updateDeckDiagnostics(camera, viewport);
            if (!d.smallX && !d.smallZ && this.fitsRoomMargin(camera, viewport)) hiAdjZ = midZ;
            else loZ = midZ;
          }
          this.move(camera, focus, candX - camera.position.x, zOuter + (zInner - zOuter) * hiAdjZ - camera.position.z);
          this.updateDeckDiagnostics(camera, viewport);
        }
      } else {
        this.updateDeckDiagnostics(camera, viewport);
      }
      if (!d.smallX && !d.smallZ && this.fitsRoomMargin(camera, viewport)) {
        this.readBody(camera, x, z, bodyHeight, false);
        const score = this.bodyViolation(camera);
        const wX = Math.max(Math.max(0, (f.left - b.left) * aspect), Math.max(0, (b.right - f.right) * aspect));
        const wY = Math.max(Math.max(0, b.top - f.top), Math.max(0, f.bottom - b.bottom));
        const finalSp = this.heroSpan(camera, x, z, bodyHeight);
        if (finalSp >= this.heroFloor - 1e-5 && finalSp <= HERO_MAX_PIXELS + 1e-5 && score < bestScore - 1e-6) {
          bestScore = score;
          bestX = camera.position.x;
          bestZ = camera.position.z;
          bestZoom = camera.zoom;
        }
        if (wX > wY) hi = m;
        else lo = m;
      } else {
        lo = m;
      }
    }
    restoreBest();
  }

  private fitApplyMargin(camera:Camera, focus:T.Vector3, x:number, z:number, bodyHeight:number,
    viewport:CombatViewport): void {
    const {left, top, right, bottom} = this.room, d = this.diagnostics;
    this.heroFloor = HERO_MIN_PIXELS;
    this.contain(camera, focus, x, z, viewport);
    this.setRectangle(left, top, right, bottom);
    let initialOutside = this.outsideFraction(camera, 0, 0, viewport, this.boundsPolygon);
    let bestOver = Math.max(0, initialOutside - d.outsideLimit);
    this.readBody(camera, x, z, bodyHeight, false);
    if (!d.smallX && !d.smallZ && bestOver <= 0 && !this.bodyFits()) {
      this.balanceCornerClip(camera, focus, x, z, bodyHeight, viewport);
      this.setRectangle(left, top, right, bottom);
      initialOutside = this.outsideFraction(camera, 0, 0, viewport, this.boundsPolygon);
      bestOver = Math.max(0, initialOutside - d.outsideLimit);
      this.readBody(camera, x, z, bodyHeight, false);
    }
    let bestBody = this.bodyViolation(camera);
    let bestFits = bestOver <= 0 && this.bodyFits();
    if (!d.smallX && !d.smallZ && !bestFits) {
      const baseZoom = camera.zoom, baseX = camera.position.x, baseZ = camera.position.z;
      let bestZoom = baseZoom, bestX = baseX, bestZ = baseZ;
      this.heroFloor = HERO_EMERGENCY_PIXELS;
      const evalZoom = (candZoom:number) => {
        this.move(camera, focus, baseX - camera.position.x, baseZ - camera.position.z);
        this.setZoom(camera, candZoom);
        this.contain(camera, focus, x, z, viewport);
        let small = d.smallX || d.smallZ;
        this.setRectangle(left, top, right, bottom);
        let outside = this.outsideFraction(camera, 0, 0, viewport, this.boundsPolygon);
        let over = Math.max(0, outside - d.outsideLimit);
        this.readBody(camera, x, z, bodyHeight, false);
        if (!small && over <= 0 && !this.bodyFits()) {
          this.balanceCornerClip(camera, focus, x, z, bodyHeight, viewport);
          small = d.smallX || d.smallZ;
          this.setRectangle(left, top, right, bottom);
          outside = this.outsideFraction(camera, 0, 0, viewport, this.boundsPolygon);
          over = Math.max(0, outside - d.outsideLimit);
          this.readBody(camera, x, z, bodyHeight, false);
        }
        const body = this.bodyViolation(camera);
        const fits = !small && over <= 0 && this.bodyFits();
        return {small, over, body, fits, appliedZoom: camera.zoom, x: camera.position.x, z: camera.position.z};
      };
      const accept = (res:ReturnType<typeof evalZoom>) => {
        if (res.small) return;
        const betterFallback = !bestFits && (
          (res.over <= 1e-6 && bestOver > 1e-6) ||
          (res.over <= bestOver + 1e-6 && res.over + res.body < bestOver + bestBody - 1e-6)
        );
        if ((res.fits && !bestFits) ||
          (res.fits && bestFits && res.appliedZoom > bestZoom) ||
          betterFallback) {
          bestOver = res.over;
          bestBody = res.body;
          bestFits = res.fits;
          bestZoom = res.appliedZoom;
          bestX = res.x;
          bestZ = res.z;
        }
      };
      const emergencyFloor = baseZoom * (HERO_EMERGENCY_PIXELS * .90) /
        Math.max(.0001, this.heroSpan(camera, x, z, bodyHeight));
      const refineFit = (lowStart:number, highStart:number, steps:number) => {
        let low = lowStart, high = highStart;
        for (let refine = 0; refine < steps; refine++) {
          const middle = (low + high) * .5;
          const midRes = evalZoom(middle);
          if (!midRes.small && midRes.fits) {
            accept(midRes);
            low = middle;
          } else high = middle;
        }
      };
      const probeInterior = (lowZ:number) => {
        // Probe 4 interior points in case perspective makes an interior zoom fit or improve bodyViolation.
        let prevZ = baseZoom;
        for (let k = 1; k <= 4; k++) {
          const probeZ = baseZoom - (baseZoom - lowZ) * (k / 5);
          const res = evalZoom(probeZ);
          accept(res);
          if (!res.small && res.fits) {
            refineFit(res.appliedZoom, prevZ, 8);
            break;
          }
          prevZ = probeZ;
        }
      };
      if (emergencyFloor < baseZoom - 1e-6) {
        const floorRes = evalZoom(emergencyFloor);
        if (!floorRes.small) {
          accept(floorRes);
          if (floorRes.appliedZoom < baseZoom - 1e-6) {
            if (floorRes.fits) refineFit(floorRes.appliedZoom, baseZoom, 10);
            else probeInterior(floorRes.appliedZoom);
          }
        } else {
          // Find lowest non-small zoom in [emergencyFloor, baseZoom] via 10-step bisection.
          let lo = emergencyFloor, hi = baseZoom;
          let lowRes: ReturnType<typeof evalZoom> | undefined;
          for (let step = 0; step < 10; step++) {
            const middle = (lo + hi) * .5;
            const res = evalZoom(middle);
            if (res.small) lo = middle;
            else {
              hi = middle;
              lowRes = res;
              accept(res);
            }
          }
          if (lowRes && lowRes.appliedZoom < baseZoom - 1e-6) {
            if (lowRes.fits) refineFit(lowRes.appliedZoom, baseZoom, 8);
            else probeInterior(lowRes.appliedZoom);
          }
        }
      }
      if (!bestFits && bestOver > 0) {
        this.heroFloor = HERO_MIN_PIXELS;
        this.move(camera, focus, baseX - camera.position.x, baseZ - camera.position.z);
        this.setZoom(camera, baseZoom);
        this.updateDeckDiagnostics(camera, viewport);
        const maxZoom = baseZoom * HERO_MAX_PIXELS / Math.max(.0001, this.heroSpan(camera, x, z, bodyHeight));
        let candZoom = baseZoom;
        for (let pass = 0; pass < 16 && candZoom < maxZoom - 1e-6; pass++) {
          candZoom = Math.min(maxZoom, candZoom * 1.015);
          const res = evalZoom(candZoom);
          if (res.small) continue;
          accept(res);
          if (bestFits) break;
        }
      }
      this.move(camera, focus, bestX - camera.position.x, bestZ - camera.position.z);
      this.setZoom(camera, bestZoom);
      this.updateDeckDiagnostics(camera, viewport);
      this.heroFloor = this.heroSpan(camera, x, z, bodyHeight) < HERO_MIN_PIXELS - 1e-4
        ? HERO_EMERGENCY_PIXELS : HERO_MIN_PIXELS;
    }
    if (d.smallX || d.smallZ) this.protectShallowBody(camera, focus, x, z, bodyHeight, viewport);
  }

  private verticalViolation(): number {
    return Math.max(0, this.projected.top - this.frame.top) +
      Math.max(0, this.frame.bottom - this.projected.bottom);
  }

  private protectShallowBody(camera:Camera, focus:T.Vector3, x:number, z:number, height:number,
    viewport:CombatViewport): void {
    this.readBody(camera, x, z, height, false);
    let bestZoom = camera.zoom, bestX = camera.position.x, bestZ = camera.position.z;
    let bestViolation = this.verticalViolation();
    const d = this.diagnostics;
    for (let pass = 0; pass < 14 && (d.smallX || d.smallZ); pass++) {
      if (this.projected.top <= this.frame.top + 1e-6 && this.projected.bottom >= this.frame.bottom - 1e-6) break;
      const span = this.heroSpan(camera, x, z, height);
      if (span >= HERO_MAX_PIXELS - 1e-6) break;
      this.setZoom(camera, camera.zoom * Math.min(1.025, HERO_MAX_PIXELS / Math.max(.0001, span)));
      this.contain(camera, focus, x, z, viewport);
      this.readBody(camera, x, z, height, false);
      const violation = this.verticalViolation();
      if ((!d.smallX && !d.smallZ) || violation < bestViolation - 1e-6) {
        bestZoom = camera.zoom;
        bestX = camera.position.x;
        bestZ = camera.position.z;
        bestViolation = violation;
      }
    }
    this.move(camera, focus, bestX - camera.position.x, bestZ - camera.position.z);
    this.setZoom(camera, bestZoom);
  }

  private heroSpan(camera:Camera, x:number, z:number, height:number): number {
    this.point.set(x, 0, z).project(camera);
    this.target.set(x, height, z).project(camera);
    return Math.abs(this.target.y - this.point.y) * 540;
  }

  /** A shallow room that fits the normal hero view should keep that framing
   * through remote-threat changes. Derive its floor from deck-ray geometry,
   * leaving genuinely smaller rooms on their existing centered-axis path.
   * Cached inputs exclude translation/zoom, so live updates do no extra search. */
  private minimumShallowZoom(camera:Camera,viewport:CombatViewport,depth:number,heroHeight:number):number {
    const perspective=camera instanceof T.PerspectiveCamera;
    const projectionTop=perspective?camera.fov:camera.top;
    const projectionBottom=perspective?0:camera.bottom;
    const upY=camera.matrixWorld.elements[5],upZ=camera.matrixWorld.elements[6];
    if(this.floorDepth===depth&&this.floorHeroHeight===heroHeight&&Math.abs(this.floorCameraHeight-camera.position.y)<1e-8
      &&Math.abs(this.floorCameraUpY-upY)<1e-10&&Math.abs(this.floorCameraUpZ-upZ)<1e-10&&this.floorProjectionTop===projectionTop
      &&this.floorProjectionBottom===projectionBottom&&this.floorViewportTop===viewport.top
      &&this.floorViewportBottom===viewport.bottom)return this.shallowZoomFloor;
    this.floorDepth=depth;this.floorHeroHeight=heroHeight;this.floorCameraHeight=camera.position.y;
    this.floorCameraUpY=upY;this.floorCameraUpZ=upZ;this.floorProjectionTop=projectionTop;
    this.floorProjectionBottom=projectionBottom;this.floorViewportTop=viewport.top;this.floorViewportBottom=viewport.bottom;
    const originalZoom=camera.zoom;
    camera.zoom=1;camera.updateProjectionMatrix();
    this.deckPoint(camera,viewport.centerX,viewport.centerY);
    this.target.copy(this.point);this.target.y+=heroHeight;
    this.point.project(camera);this.target.project(camera);
    const referenceSpan=Math.max(.0001,Math.abs(this.target.y-this.point.y)*540);
    let low=this.heroFloor/referenceSpan,high=HERO_SHALLOW_MAX_PIXELS/referenceSpan;
    const targetDepth=depth*.96;
    this.shallowZoomFloor=0;
    camera.zoom=high;camera.updateProjectionMatrix();
    const fitsNormal=this.deckDepth(camera,viewport)<=targetDepth;
    if(fitsNormal){
      camera.zoom=low;camera.updateProjectionMatrix();
      if(this.deckDepth(camera,viewport)>targetDepth){
        for(let pass=0;pass<10;pass++){
          const middle=(low+high)*.5;
          camera.zoom=middle;camera.updateProjectionMatrix();
          if(this.deckDepth(camera,viewport)>targetDepth)low=middle;else high=middle;
        }
        this.shallowZoomFloor=high;
      }
    }
    camera.zoom=originalZoom;camera.updateProjectionMatrix();
    return this.shallowZoomFloor;
  }

  private deckDepth(camera:Camera,viewport:CombatViewport):number {
    this.deckPoint(camera,viewport.centerX,viewport.top);
    const top=this.point.z;
    this.deckPoint(camera,viewport.centerX,viewport.bottom);
    return Math.abs(this.point.z-top);
  }

  private updateDeckDiagnostics(camera:Camera, viewport:CombatViewport): void {
    this.readDeck(camera, viewport);
    const d = this.diagnostics, room = this.room, deck = this.deck;
    d.smallX = deck.right-deck.left > room.right-room.left;
    d.smallZ = deck.bottom-deck.top > room.bottom-room.top;
    d.centeredX = d.smallX && Math.abs((deck.left+deck.right-room.left-room.right)*.5)<1e-5;
    d.centeredZ = d.smallZ && Math.abs((deck.top+deck.bottom-room.top-room.bottom)*.5)<1e-5;
  }

  private validPose(camera:Camera, x:number, z:number, viewport:CombatViewport): boolean {
    const span = this.heroSpan(camera, x, z, this.heroHeight);
    this.readBody(camera, x, z, this.heroHeight, false);
    this.updateDeckDiagnostics(camera, viewport);
    return span >= this.heroFloor-1e-5 && span <= HERO_MAX_PIXELS+1e-5 &&
      this.bodyFits() && this.fitsRoomMargin(camera, viewport);
  }

  private deckPoint(camera:Camera,x:number,y:number):void {
    this.point.set(x,y,0).unproject(camera);
    if(camera instanceof T.PerspectiveCamera){
      this.point.sub(camera.position).multiplyScalar(-camera.position.y/this.point.y).add(camera.position);
    }else{
      this.target.set(0,0,-1).transformDirection(camera.matrixWorld);
      this.point.addScaledVector(this.target,-this.point.y/this.target.y);
    }
  }

  private setRectangle(left:number,top:number,right:number,bottom:number):void {
    const p=this.boundsPolygon;
    p[0].x=p[3].x=left*32;p[1].x=p[2].x=right*32;
    p[0].y=p[1].y=top*32;p[2].y=p[3].y=bottom*32;
  }

  private centerSmallAxes(camera:Camera, focus:T.Vector3, viewport:CombatViewport): void {
    this.updateDeckDiagnostics(camera, viewport);
    const room = this.room, deck = this.deck, d = this.diagnostics;
    const sx = d.smallX ? (room.left + room.right - deck.left - deck.right) * .5 : 0;
    const sz = d.smallZ ? (room.top + room.bottom - deck.top - deck.bottom) * .5 : 0;
    if (Math.abs(sx) + Math.abs(sz) > 1e-7) {
      this.move(camera, focus, sx, sz);
      this.updateDeckDiagnostics(camera, viewport);
    }
  }

  private pullAxisKeepingBody(camera:Camera, focus:T.Vector3, x:number, z:number, viewport:CombatViewport,
    moveX:number, moveZ:number): 0 | 1 | 2 {
    if (Math.abs(moveX) + Math.abs(moveZ) < 1e-7) return 0;
    const startX = camera.position.x, startZ = camera.position.z;
    this.move(camera, focus, moveX, moveZ);
    this.readBody(camera, x, z, this.heroHeight, false);
    let maxBodyT = 1;
    if (!this.bodyFits()) {
      let low = 0, high = 1;
      for (let step = 0; step < 10; step++) {
        const mid = (low + high) * .5;
        this.move(camera, focus, startX + moveX * mid - camera.position.x, startZ + moveZ * mid - camera.position.z);
        this.readBody(camera, x, z, this.heroHeight, false);
        if (this.bodyFits()) low = mid;
        else high = mid;
      }
      maxBodyT = low;
    }
    if (maxBodyT <= 1e-7) {
      this.move(camera, focus, startX - camera.position.x, startZ - camera.position.z);
      this.updateDeckDiagnostics(camera, viewport);
      return 0;
    }
    this.move(camera, focus, startX + moveX * maxBodyT - camera.position.x, startZ + moveZ * maxBodyT - camera.position.z);
    this.updateDeckDiagnostics(camera, viewport);
    if (this.fitsRoomMargin(camera, viewport)) {
      let low = 0, high = maxBodyT;
      for (let step = 0; step < 10; step++) {
        const mid = (low + high) * .5;
        this.move(camera, focus, startX + moveX * mid - camera.position.x, startZ + moveZ * mid - camera.position.z);
        this.updateDeckDiagnostics(camera, viewport);
        if (this.fitsRoomMargin(camera, viewport)) high = mid;
        else low = mid;
      }
      this.move(camera, focus, startX + moveX * high - camera.position.x, startZ + moveZ * high - camera.position.z);
      this.updateDeckDiagnostics(camera, viewport);
      return 2;
    }
    return 1;
  }

  private bisectRoomMargin(camera:Camera, focus:T.Vector3, viewport:CombatViewport,
    x=0, z=0, keepBody=false): boolean {
    const room = this.room, deck = this.deck, d = this.diagnostics;
    if (keepBody) {
      this.readBody(camera, x, z, this.heroHeight, false);
      if (this.bodyFits()) {
        const dz0 = d.smallZ ? 0 : Math.max(room.top - deck.top, Math.min(room.bottom - deck.bottom, 0));
        const rZ = this.pullAxisKeepingBody(camera, focus, x, z, viewport, 0, dz0);
        if (rZ === 2) return true;
        const dx1 = d.smallX ? 0 : Math.max(room.left - deck.left, Math.min(room.right - deck.right, 0));
        const rX = this.pullAxisKeepingBody(camera, focus, x, z, viewport, dx1, 0);
        if (rX === 2) return true;
        if (rX === 1) {
          const dz2 = d.smallZ ? 0 : Math.max(room.top - deck.top, Math.min(room.bottom - deck.bottom, 0));
          if (this.pullAxisKeepingBody(camera, focus, x, z, viewport, 0, dz2) === 2) return true;
        }
      }
    }
    const dx = d.smallX ? 0 : Math.max(room.left - deck.left, Math.min(room.right - deck.right, 0));
    const dz = d.smallZ ? 0 : Math.max(room.top - deck.top, Math.min(room.bottom - deck.bottom, 0));
    if (Math.abs(dx) + Math.abs(dz) < 1e-7) return false;
    const baseX = camera.position.x, baseZ = camera.position.z;
    let low = 0, high = 1;
    for (let step = 0; step < 12; step++) {
      const mid = (low + high) * .5;
      this.move(camera, focus, baseX + dx * mid - camera.position.x, baseZ + dz * mid - camera.position.z);
      this.updateDeckDiagnostics(camera, viewport);
      if (this.fitsRoomMargin(camera, viewport)) high = mid;
      else low = mid;
    }
    this.move(camera, focus, baseX + dx * high - camera.position.x, baseZ + dz * high - camera.position.z);
    return true;
  }

  private contain(camera:Camera, focus:T.Vector3, x:number, z:number,
    viewport:CombatViewport, cylinder=false): void {
    const floorTarget = this.heroFloor + .01, ceilTarget = HERO_MAX_PIXELS - .01;
    let prevEndX = NaN, prevEndZ = NaN, prevEndZoom = NaN;
    for (let pass = 0; pass < 12; pass++) {
      if (!cylinder) {
        const span = Math.max(.0001, this.heroSpan(camera, x, z, this.heroHeight));
        if (span < this.heroFloor) this.setZoom(camera, camera.zoom * floorTarget / span);
        else if (span > HERO_MAX_PIXELS) this.setZoom(camera, camera.zoom * ceilTarget / span);
        this.protectBody(camera, focus, x, z, this.heroHeight);
      }
      this.centerSmallAxes(camera, focus, viewport);
      if (this.fitsRoomMargin(camera, viewport)) {
        if (cylinder) break;
        const postSpan = this.heroSpan(camera, x, z, this.heroHeight);
        if (postSpan >= this.heroFloor && postSpan <= HERO_MAX_PIXELS) break;
        this.setZoom(camera, camera.zoom * (postSpan < this.heroFloor ? floorTarget : ceilTarget) / Math.max(.0001, postSpan));
        continue;
      }
      if (!this.bisectRoomMargin(camera, focus, viewport, x, z, !cylinder)) break;
      if (cylinder) {
        this.protectBodyCylinder(camera, focus, x, z, this.heroHeight, this.diagnostics.smallX, this.diagnostics.smallZ);
      } else {
        if (this.fitsRoomMargin(camera, viewport)) {
          this.readBody(camera, x, z, this.heroHeight, false);
          const postSpan = this.heroSpan(camera, x, z, this.heroHeight);
          if (this.bodyFits() && postSpan >= this.heroFloor && postSpan <= HERO_MAX_PIXELS) break;
        }
        if (Math.hypot(camera.position.x - prevEndX, camera.position.z - prevEndZ) < 1e-4 &&
          Math.abs(camera.zoom - prevEndZoom) < 1e-5) break;
        prevEndX = camera.position.x;
        prevEndZ = camera.position.z;
        prevEndZoom = camera.zoom;
      }
    }
    if (!cylinder) {
      for (let fix = 0; fix < 6; fix++) {
        const finalSpan = Math.max(.0001, this.heroSpan(camera, x, z, this.heroHeight));
        if (finalSpan >= this.heroFloor && finalSpan <= HERO_MAX_PIXELS) break;
        this.setZoom(camera, camera.zoom * (finalSpan < this.heroFloor ? floorTarget : ceilTarget) / finalSpan);
        this.centerSmallAxes(camera, focus, viewport);
        if (!this.fitsRoomMargin(camera, viewport)) this.bisectRoomMargin(camera, focus, viewport, x, z, true);
      }
    }
    this.updateDeckDiagnostics(camera, viewport);
  }

  private fitsRoomMargin(camera:Camera, viewport:CombatViewport): boolean {
    const d = this.diagnostics, room = this.room, deck = this.deck;
    if (d.smallX && !d.centeredX || d.smallZ && !d.centeredZ) return false;
    if (!d.smallX && !d.smallZ) {
      this.setRectangle(room.left, room.top, room.right, room.bottom);
      return this.outsideFraction(camera, 0, 0, viewport, this.boundsPolygon) <= d.outsideLimit;
    }
    if (!d.smallX) {
      this.setRectangle(room.left, deck.top-.001, room.right, deck.bottom+.001);
      return this.outsideFraction(camera, 0, 0, viewport, this.boundsPolygon) <= d.outsideLimit;
    }
    if (!d.smallZ) {
      this.setRectangle(deck.left-.001, room.top, deck.right+.001, room.bottom);
      return this.outsideFraction(camera, 0, 0, viewport, this.boundsPolygon) <= d.outsideLimit;
    }
    return true;
  }

  private move(camera:Camera,focus:T.Vector3,dx:number,dz:number):void {
    camera.position.x+=dx;camera.position.z+=dz;focus.x+=dx;focus.z+=dz;camera.updateMatrixWorld();
  }

  private deckCorners(camera:Camera,v:CombatViewport):void {
    for(let n=0;n<4;n++){
      this.deckPoint(camera,n<2?v.left:v.right,n%2?v.top:v.bottom);
      this.corners[n*2]=this.point.x;this.corners[n*2+1]=this.point.z;
    }
  }

  private readBody(camera:Camera, x:number, z:number, height:number, cylinder:boolean): void {
    const b = this.projected;
    b.left = b.bottom = Infinity;
    b.right = b.top = -Infinity;
    const count = cylinder ? 24 : this.envelope?.count || MARINE_ENVELOPE_POINTS;
    for (let n = 0; n < count; n++) {
      if (cylinder) {
        // Circumscribe three rotation-invariant body tiers (feet, rifle/shoulders, head).
        const tier = n >> 3;
        const angle = (n & 7) * Math.PI / 4;
        const baseRadius = tier === 0 ? SAFE_FEET_RADIUS : tier === 1 ? SAFE_WEAPON_RADIUS : SAFE_HEAD_RADIUS;
        const radius = baseRadius / Math.cos(Math.PI / 8);
        const y = tier === 0 ? 0 : tier === 1 ? height * .56 : height + .08;
        this.point.set(x + Math.cos(angle)*radius, y, z + Math.sin(angle)*radius);
      } else if (this.envelope?.count) this.envelope.point(this.point, n);
      else marineEnvelopePoint(this.point, n, x, z, this.marineAngle);
      this.point.project(camera);
      b.left = Math.min(b.left, this.point.x);
      b.right = Math.max(b.right, this.point.x);
      b.top = Math.max(b.top, this.point.y);
      b.bottom = Math.min(b.bottom, this.point.y);
    }
  }

  private bodyFits(): boolean {
    const b = this.projected, f = this.frame;
    return b.left >= f.left-1e-6 && b.right <= f.right+1e-6 &&
      b.top <= f.top+1e-6 && b.bottom >= f.bottom-1e-6;
  }

  private protectBodyCylinder(camera:Camera, focus:T.Vector3, x:number, z:number, height:number,
    smallX=false, smallZ=false): void {
    for (let pass = 0; pass < 6; pass++) {
      this.readBody(camera, x, z, height, true);
      if (this.bodyFits() || !this.shiftBody(camera, focus, x, z, height, smallX, smallZ)) break;
    }
  }

  private protectBody(camera:Camera, focus:T.Vector3, x:number, z:number, height:number): void {
    for (let pass = 0; pass < 16; pass++) {
      this.readBody(camera, x, z, height, false);
      if (this.bodyFits()) break;
      const b = this.projected, f = this.frame;
      const fit = Math.min((f.right-f.left)/Math.max(.0001,b.right-b.left),
        (f.top-f.bottom)/Math.max(.0001,b.top-b.bottom));
      if (fit < 1 - 1e-7) {
        let nextZoom = camera.zoom * Math.max(.01, fit * .999);
        const span = Math.max(.0001, this.heroSpan(camera, x, z, height));
        const minZoom = camera.zoom * this.heroFloor / span;
        const scaleAtMin = minZoom / camera.zoom;
        if ((b.right - b.left) * scaleAtMin <= f.right - f.left + 1e-6 &&
          (b.top - b.bottom) * scaleAtMin <= f.top - f.bottom + 1e-6) nextZoom = Math.max(nextZoom, minZoom);
        this.setZoom(camera, nextZoom);
      } else if (!this.shiftBody(camera, focus, x, z, height, false, false)) break;
    }
  }

  private shiftBody(camera:Camera, focus:T.Vector3, x:number, z:number, height:number, smallX:boolean, smallZ:boolean): boolean {
    const b = this.projected, f = this.frame;
    const dx = b.left < f.left ? b.left-f.left : Math.max(0, b.right-f.right);
    const dy = b.top > f.top ? b.top-f.top : Math.min(0, b.bottom-f.bottom);
    this.point.set(x, height*.5, z).project(camera);
    this.target.copy(this.point);
    this.target.x -= dx;
    this.target.y -= dy;
    this.point.unproject(camera);
    this.target.unproject(camera);
    if (camera instanceof T.PerspectiveCamera) {
      const denominator = this.target.y-camera.position.y;
      if (Math.abs(denominator)<1e-5) return false;
      const amount = (this.point.y-camera.position.y)/denominator;
      this.target.sub(camera.position).multiplyScalar(amount).add(camera.position);
    } else {
      this.target.z -= (this.target.y-this.point.y)*camera.matrixWorld.elements[10]/camera.matrixWorld.elements[9];
    }
    const moveX = smallX ? 0 : this.point.x-this.target.x;
    const moveZ = smallZ ? 0 : this.point.z-this.target.z;
    const length = Math.hypot(moveX, moveZ);
    if (!Number.isFinite(length) || length < 1e-7) return false;
    this.move(camera, focus, moveX, moveZ);
    return true;
  }

  /** Exact screen-area receipt of the projected deck rectangle, clipped to HUD. */
  outsideFraction(camera:Camera,width:number,depth:number,v:CombatViewport,boundary?:Boundary):number {
    let source=this.polygonA,dest=this.polygonB,count=boundary?.length??4;
    for(let n=0;n<count;n++){this.point.set(boundary?boundary[n].x/32:n===1||n===2?width:0,0,boundary?boundary[n].y/32:n>=2?depth:0).project(camera);source[n*2]=this.point.x;source[n*2+1]=this.point.y;}
    for(let edge=0;edge<4;edge++){
      const axis=edge<2?0:1,bound=edge===0?v.left:edge===1?v.right:edge===2?v.bottom:v.top,sign=edge%2===0?1:-1;
      let next=0;
      for(let n=0;n<count;n++){
        const p=(n+count-1)%count,a=source[p*2+axis],b=source[n*2+axis],insideA=(a-bound)*sign>=0,insideB=(b-bound)*sign>=0;
        if(insideA!==insideB){const t=(bound-a)/(b-a);dest[next*2]=source[p*2]+(source[n*2]-source[p*2])*t;dest[next*2+1]=source[p*2+1]+(source[n*2+1]-source[p*2+1])*t;next++;}
        if(insideB){dest[next*2]=source[n*2];dest[next*2+1]=source[n*2+1];next++;}
      }
      count=next;const swap=source;source=dest;dest=swap;
    }
    let area=0;for(let n=0;n<count;n++){const p=(n+1)%count;area+=source[n*2]*source[p*2+1]-source[p*2]*source[n*2+1];}
    return Math.max(0,Math.min(1,1-Math.abs(area)*.5/((v.right-v.left)*(v.top-v.bottom))));
  }
}
