import * as T from 'three';

/** Shared deck framing tilt. Keep room clamping and safety correction in sync. */
export const CAMERA_OFFSET_Y = 26;
export const CAMERA_OFFSET_Z = 19;
export const CAMERA_DISTANCE = Math.hypot(CAMERA_OFFSET_Y, CAMERA_OFFSET_Z);

/** Render-only camera response. No clock reads, randomness or gameplay decisions. */
export class CameraRig {
  readonly focus = new T.Vector3();
  private aimOffset = new T.Vector2();
  private zoom = 1;
  private zoomVelocity = 0;
  private zoomReady = false;

  get currentZoom(): number { return this.zoom; }
  get currentAimOffset(): Readonly<{ x: number; y: number }> { return this.aimOffset; }

  private velocity = new T.Vector2();
  private shake = new T.Vector2();
  private recoil = new T.Vector2();
  private trauma = 0;
  private zoomImpulse = 0;
  private zoomLife = 0;
  private zoomDuration = 0;
  private time = 0;
  private ready = false;

  /** Snap on room transitions so a previous room never drags the camera. */
  reset(x: number, z: number, zoom?: number) {
    this.focus.set(x, 0, z);
    this.velocity.set(0, 0);
    this.shake.set(0, 0);
    this.recoil.set(0, 0);
    this.trauma = this.zoomImpulse = this.zoomLife = this.zoomDuration = this.time = 0;
    this.aimOffset.set(0, 0);
    this.zoomVelocity = 0;
    this.zoomReady = zoom !== undefined && Number.isFinite(zoom) && zoom > 0;
    if (this.zoomReady && zoom !== undefined) this.zoom = zoom;
    this.ready = true;
  }

  /** Add bounded trauma; squared amplitude keeps small shots quiet. */
  addTrauma(amount: number) {
    this.trauma = T.MathUtils.clamp(this.trauma + Math.max(0, amount), 0, 1);
  }

  setRumbleFloor(amount:number){this.trauma=Math.max(this.trauma,T.MathUtils.clamp(amount,0,1));}

  /** Recoil follows the shot direction in world space. */
  kick(angle: number, amount: number) {
    this.recoil.x -= Math.cos(angle) * Math.min(.25, Math.max(0, amount));
    this.recoil.y -= Math.sin(angle) * Math.min(.25, Math.max(0, amount));
    this.recoil.clampLength(0, .35);
  }

  /** A short zoom-out impulse retains space around an explosion. */
  punch(amount: number, ms: number) {
    const duration = T.MathUtils.clamp(ms / 1000, 0, 1);
    if (duration === 0) return;
    this.zoomImpulse = Math.max(this.currentPunch(), T.MathUtils.clamp(amount, 0, .055));
    this.zoomLife = this.zoomDuration = Math.max(this.zoomLife, duration);
  }

  updateAimOffset(dt: number, targetX: number, targetZ: number, reducedMotion: boolean): void {
    if (reducedMotion) {
      this.aimOffset.set(0, 0);
      return;
    }
    const step = Math.min(.05, Math.max(0, dt));
    if (step === 0) return;
    const alpha = 1 - Math.exp(-7 * step);
    this.aimOffset.x += (targetX - this.aimOffset.x) * alpha;
    this.aimOffset.y += (targetZ - this.aimOffset.y) * alpha;
  }

  reconcileZoom(zoom:number):void {
    if (zoom === this.zoom) return;
    if ((zoom - this.zoom) * this.zoomVelocity < 0) this.zoomVelocity = 0;
    this.zoom = zoom;
  }

  reconcileFocus(dx: number, dz: number): void {
    this.focus.x += dx;
    this.focus.z += dz;
    if (dx !== 0 && Math.sign(this.velocity.x) !== Math.sign(dx)) this.velocity.x = 0;
    if (dz !== 0 && Math.sign(this.velocity.y) !== Math.sign(dz)) this.velocity.y = 0;
  }

  /** Critically damped, analytic spring: stable across frame rates and pause. */
  update(dt: number, x: number, z: number, strength: number, reducedMotion: boolean, targetZoom?: number, smallX = false, smallZ = false) {
    if (!this.ready) this.reset(x, z, targetZoom);
    const validZoom = targetZoom !== undefined && Number.isFinite(targetZoom) && targetZoom > 0;
    if (validZoom && !this.zoomReady) {
      this.zoom = targetZoom;
      this.zoomVelocity = 0;
      this.zoomReady = true;
    }
    // Settings can change while paused. Clear all residual impulses before the
    // zero-delta return so enabling motion later cannot replay a hidden hit.
    if (reducedMotion || strength <= 0) {
      this.trauma = this.zoomImpulse = this.zoomLife = this.zoomDuration = 0;
      this.shake.set(0, 0);
      this.recoil.set(0, 0);
    }
    dt = Math.min(.05, Math.max(0, dt));
    if (dt === 0) return;
    this.time += dt;
    const omega = reducedMotion ? 11 : 14, decay = Math.exp(-omega * dt);
    const dx = this.focus.x - x, dz = this.focus.z - z;
    const tx = (this.velocity.x + omega * dx) * dt;
    const tz = (this.velocity.y + omega * dz) * dt;
    this.focus.x = x + (dx + tx) * decay;
    this.focus.z = z + (dz + tz) * decay;
    this.velocity.set((this.velocity.x - omega * tx) * decay, (this.velocity.y - omega * tz) * decay);
    if (smallX && Math.abs(this.focus.x - x) < .002) {
      this.focus.x = x;
      this.velocity.x = 0;
    }
    if (smallZ && Math.abs(this.focus.z - z) < .002) {
      this.focus.z = z;
      this.velocity.y = 0;
    }
    if (validZoom) {
      const zOmega = reducedMotion ? 6 : 8;
      const zDecay = Math.exp(-zOmega * dt);
      const delta = this.zoom - targetZoom;
      const term = (this.zoomVelocity + zOmega * delta) * dt;
      this.zoom = targetZoom + (delta + term) * zDecay;
      this.zoomVelocity = (this.zoomVelocity - zOmega * term) * zDecay;
    }
    this.trauma = Math.max(0, this.trauma - dt * 1.8);
    this.recoil.multiplyScalar(Math.exp(-dt * 18));
    this.zoomLife = Math.max(0, this.zoomLife - dt);
    const amplitude = this.trauma ** 2 * .18;
    this.shake.set(Math.sin(this.time * 79) * amplitude, Math.sin(this.time * 103 + .7) * amplitude * .7);
  }

  private currentPunch() {
    return this.zoomDuration > 0 ? this.zoomImpulse * (this.zoomLife / this.zoomDuration) ** 2 : 0;
  }

  applyClean(camera: T.OrthographicCamera | T.PerspectiveCamera, baseZoom: number, viewHeight: number): void {
    const distance = camera instanceof T.PerspectiveCamera
      ? viewHeight / (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2))) : CAMERA_DISTANCE;
    camera.position.set(this.focus.x, CAMERA_OFFSET_Y / CAMERA_DISTANCE * distance,
      this.focus.z + CAMERA_OFFSET_Z / CAMERA_DISTANCE * distance);
    camera.lookAt(this.focus.x, 0, this.focus.z);
    if (camera.zoom !== baseZoom) {
      camera.zoom = baseZoom;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  }

  getImpulseOffset(strength: number, out: T.Vector2): T.Vector2 {
    const scale = T.MathUtils.clamp(strength, 0, 1);
    return out.set((this.shake.x + this.recoil.x) * scale, (this.shake.y + this.recoil.y) * scale);
  }

  getPunchScale(strength: number): number {
    const scale = T.MathUtils.clamp(strength, 0, 1);
    return 1 - this.currentPunch() * scale;
  }

  /** Apply motion without roll; mouse projection uses the same rendered camera. */
  apply(camera: T.OrthographicCamera | T.PerspectiveCamera, baseZoom: number, viewHeight: number, strength = 1, zoomFloor = 0) {
    const scale = T.MathUtils.clamp(strength, 0, 1);
    const x = this.focus.x + (this.shake.x + this.recoil.x) * scale;
    const z = this.focus.z + (this.shake.y + this.recoil.y) * scale;
    const distance = camera instanceof T.PerspectiveCamera
      ? viewHeight / (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2))) : CAMERA_DISTANCE;
    camera.position.set(x, CAMERA_OFFSET_Y / CAMERA_DISTANCE * distance, z + CAMERA_OFFSET_Z / CAMERA_DISTANCE * distance);
    camera.lookAt(x, 0, z);
    const zoom = Math.max(zoomFloor, baseZoom * (1 - this.currentPunch() * scale));
    if (camera.zoom !== zoom) { camera.zoom = zoom; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
  }
}
