import * as T from 'three';

/** Owns one room-local PMREM, captured only after all asynchronous room preparation settles. */
export class RoomReflectionCapture {
  private target: T.WebGLRenderTarget | null = null;
  private generator: T.PMREMGenerator | null = null;
  private captured = false;
  private readonly programProxies = new T.Group();
  private readonly programMaterials = new Map<T.Material, T.Material>();

  releasePrograms() {
    for (const material of this.programMaterials.values()) material.dispose();
    this.programMaterials.clear();
    this.programProxies.clear();
  }

  constructor(private readonly renderer: T.WebGLRenderer, private readonly scene: T.Scene) {}
  /** Drop the old room texture; reset the retained filter on graphics context loss. */
  invalidate(resetGenerator = false) {
    if (this.target) {
      if (this.scene.environment === this.target.texture) this.scene.environment = null;
      this.target.dispose(); this.target = null;
    }
    this.captured = false;
    if (resetGenerator) {
      this.releasePrograms();
      this.generator?.dispose();
      this.generator = null;
    }
  }
  /** Returns false after the first successful capture. Exclude actors/VFX/atmosphere roots. */
  capture(x: number, y: number, z: number, excluded: readonly T.Object3D[] = [], warmup?: T.Group): boolean {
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
      if (warmup) this.retainPrograms(warmup, cube, camera.children[0] as T.Camera);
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
  private retainPrograms(warmup: T.Group, cube: T.WebGLCubeRenderTarget, camera: T.Camera) {
    // Borrow the warmup library's input layouts and samplers. Only the
    // cloned materials own program references for the capture pass.
    const cloneMaterial = (source: T.Material) => {
      let material = this.programMaterials.get(source);
      if (!material) {
        material = source.clone();
        material.onBeforeCompile = source.onBeforeCompile;
        const cacheKey = source.customProgramCacheKey();
        material.customProgramCacheKey = () => cacheKey;
        const defines = (source as T.ShaderMaterial).defines;
        if (defines) (material as T.ShaderMaterial).defines = { ...defines };
        this.programMaterials.set(source, material);
      }
      return material;
    };
    for (let i = this.programProxies.children.length; i < warmup.children.length; i++) {
      const source = warmup.children[i] as T.Mesh;
      const proxy = source.clone(false);
      proxy.material = Array.isArray(source.material) ? source.material.map(cloneMaterial) : cloneMaterial(source.material);
      this.programProxies.add(proxy);
    }

    const target = this.renderer.getRenderTarget();
    const face = this.renderer.getActiveCubeFace();
    const mip = this.renderer.getActiveMipmapLevel();
    try {
      this.renderer.setRenderTarget(cube);
      this.renderer.compile(this.programProxies, camera, this.scene);
    } finally {
      this.renderer.setRenderTarget(target, face, mip);
    }
  }
  get texture() { return this.target?.texture ?? null; }
  dispose() { this.invalidate(true); }
}
