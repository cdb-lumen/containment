import * as T from 'three';

/** Owns one room-local PMREM, captured only after all asynchronous room preparation settles. */
export class RoomReflectionCapture {
  private target: T.WebGLRenderTarget | null = null;
  private generator: T.PMREMGenerator | null = null;
  private captured = false;
  constructor(private readonly renderer: T.WebGLRenderer, private readonly scene: T.Scene) {}
  /** Drop the old room texture; reset the retained filter on graphics context loss. */
  invalidate(resetGenerator = false) {
    if (this.target) {
      if (this.scene.environment === this.target.texture) this.scene.environment = null;
      this.target.dispose(); this.target = null;
    }
    this.captured = false;
    if (resetGenerator) { this.generator?.dispose(); this.generator = null; }
  }
  /** Returns false after the first successful capture. Exclude actors/VFX/atmosphere roots. */
  capture(x: number, y: number, z: number, excluded: readonly T.Object3D[] = [], retainedMaterials?: T.Group): boolean {
    if (this.captured) return false;
    const cube = new T.WebGLCubeRenderTarget(64, { type: T.HalfFloatType, generateMipmaps: false });
    const camera = new T.CubeCamera(.1, 100, cube);
    // Retain the filter's shader programs and scratch buffers across room loads.
    const pmrem = this.generator ??= new T.PMREMGenerator(this.renderer);
    const environment = this.scene.environment;
    // A room capture precedes the first shadow draw. Sampling an unallocated
    // comparison shadow texture is invalid on WebGL2; the blurred reflection
    // needs room radiance, and does not need six extra shadow renders.
    const shadowEnabled = this.renderer.shadowMap?.enabled;
    const visibility = excluded.map(object => object.visible);
    try {
      this.scene.environment = null;
      if (this.renderer.shadowMap) this.renderer.shadowMap.enabled = false;
      for (const object of excluded) object.visible = false;
      if (retainedMaterials) {
        // Keep the unshadowed HDR programs alive when the current room's
        // materials are disposed. Submit the variants before the first face
        // asks the driver to resolve shader uniforms.
        const previousTarget = this.renderer.getRenderTarget();
        const previousFace = this.renderer.getActiveCubeFace();
        const previousMip = this.renderer.getActiveMipmapLevel();
        try {
          this.renderer.setRenderTarget(cube);
          this.renderer.compile(retainedMaterials, camera.children[0] as T.Camera, this.scene);
        } finally {
          this.renderer.setRenderTarget(previousTarget, previousFace, previousMip);
        }
      }
      camera.position.set(x, y, z); camera.update(this.renderer, this.scene);
      this.target = pmrem.fromCubemap(cube.texture);
      this.scene.environment = this.target.texture;
      this.captured = true;
      return true;
    } finally {
      if (!this.captured) this.scene.environment = environment;
      if (this.renderer.shadowMap) this.renderer.shadowMap.enabled = shadowEnabled!;
      for (let i = 0; i < excluded.length; i++) excluded[i].visible = visibility[i];
      cube.dispose();
    }
  }
  get texture() { return this.target?.texture ?? null; }
  dispose() { this.invalidate(true); }
}
