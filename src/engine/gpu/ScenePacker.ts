import {
  LIGHT_STRIDE_BYTES,
  LIGHT_STRIDE_FLOATS,
  MAT_STRIDE_BYTES,
  MAT_STRIDE_FLOATS,
  MAX_LIGHTS,
  MAX_MATERIALS,
  MAX_PRIMITIVES,
  PRIM_KIND,
  PRIM_STRIDE_BYTES,
  PRIM_STRIDE_FLOATS,
} from '../../math/constants';
import type { LightRuntime } from '../scene/Light';
import type { MaterialDef } from '../scene/LevelTypes';
import type { SceneObject } from '../scene/Scene';

/**
 * Packs scene data into the GPU struct layouts. This module is the ONLY
 * owner of the byte layouts; the WGSL structs decode the same layouts and
 * tests/packer.test.ts locks the offsets (PLAN.md §10, risk R3).
 *
 * Primitive, 64 B (16 floats / 16 uints overlaid):
 *   u32[0] kind   u32[1] materialIdx   u32[2] flags   u32[3] pad
 *   f32[4..7]   p0:  plane [nx,ny,nz,d] | quad [cx,cy,cz,0]
 *               | sphere [cx,cy,cz,r]   | box [cx,cy,cz,0] | capsule [ax,ay,az,r]
 *   f32[8..11]  p1:  quad [e1x,e1y,e1z,halfW] | box [hx,hy,hz,0] | capsule [bx,by,bz,0]
 *   f32[12..15] p2:  quad [e2x,e2y,e2z,halfH] | box [cosYaw,sinYaw,0,0]
 *
 * Material, 48 B (12 floats):
 *   f32[0..2] albedo rgb   f32[3] roughness
 *   f32[4..6] emissive rgb f32[7] emissiveStrength
 *   f32[8] metallic        f32[9] reflectivity   f32[10..11] pad
 *
 * Light, 48 B (12 floats):
 *   f32[0..2] position (point) or direction (directional)   f32[3] kind (0 dir, 1 point)
 *   f32[4..6] color * intensity (premultiplied)              f32[7] pad
 *   f32[8] falloffK   f32[9] radius   f32[10] enabled        f32[11] pad
 */
export class ScenePacker {
  readonly primBuffer = new ArrayBuffer(MAX_PRIMITIVES * PRIM_STRIDE_BYTES);
  readonly materialBuffer = new ArrayBuffer(MAX_MATERIALS * MAT_STRIDE_BYTES);
  readonly lightBuffer = new ArrayBuffer(MAX_LIGHTS * LIGHT_STRIDE_BYTES);

  private readonly primF32 = new Float32Array(this.primBuffer);
  private readonly primU32 = new Uint32Array(this.primBuffer);
  private readonly matF32 = new Float32Array(this.materialBuffer);
  private readonly lightF32 = new Float32Array(this.lightBuffer);

  primCount = 0;
  materialCount = 0;
  lightCount = 0;

  get usedPrimBytes(): number {
    return this.primCount * PRIM_STRIDE_BYTES;
  }
  get usedMaterialBytes(): number {
    return this.materialCount * MAT_STRIDE_BYTES;
  }
  get usedLightBytes(): number {
    return this.lightCount * LIGHT_STRIDE_BYTES;
  }

  packPrimitives(objects: readonly SceneObject[]): void {
    if (objects.length > MAX_PRIMITIVES) {
      throw new Error(`ScenePacker: ${objects.length} primitives exceeds cap ${MAX_PRIMITIVES}`);
    }
    this.primF32.fill(0);
    for (let i = 0; i < objects.length; i++) {
      const base = i * PRIM_STRIDE_FLOATS;
      const { prim, materialIdx } = objects[i];
      this.primU32[base] = PRIM_KIND[prim.kind];
      this.primU32[base + 1] = materialIdx;
      this.primU32[base + 2] = 0; // flags — gameplay roles arrive in M5
      this.primU32[base + 3] = 0;
      const f = this.primF32;
      switch (prim.kind) {
        case 'plane':
          f[base + 4] = prim.normal.x;
          f[base + 5] = prim.normal.y;
          f[base + 6] = prim.normal.z;
          f[base + 7] = prim.d;
          break;
        case 'quad':
          f[base + 4] = prim.center.x;
          f[base + 5] = prim.center.y;
          f[base + 6] = prim.center.z;
          f[base + 8] = prim.e1.x;
          f[base + 9] = prim.e1.y;
          f[base + 10] = prim.e1.z;
          f[base + 11] = prim.halfW;
          f[base + 12] = prim.e2.x;
          f[base + 13] = prim.e2.y;
          f[base + 14] = prim.e2.z;
          f[base + 15] = prim.halfH;
          break;
        case 'sphere':
          f[base + 4] = prim.center.x;
          f[base + 5] = prim.center.y;
          f[base + 6] = prim.center.z;
          f[base + 7] = prim.radius;
          break;
        case 'box':
          f[base + 4] = prim.center.x;
          f[base + 5] = prim.center.y;
          f[base + 6] = prim.center.z;
          f[base + 8] = prim.half.x;
          f[base + 9] = prim.half.y;
          f[base + 10] = prim.half.z;
          f[base + 12] = prim.cosYaw;
          f[base + 13] = prim.sinYaw;
          break;
        case 'capsule':
          f[base + 4] = prim.a.x;
          f[base + 5] = prim.a.y;
          f[base + 6] = prim.a.z;
          f[base + 7] = prim.radius;
          f[base + 8] = prim.b.x;
          f[base + 9] = prim.b.y;
          f[base + 10] = prim.b.z;
          break;
      }
    }
    this.primCount = objects.length;
  }

  packMaterials(materials: readonly MaterialDef[]): void {
    if (materials.length > MAX_MATERIALS) {
      throw new Error(`ScenePacker: ${materials.length} materials exceeds cap ${MAX_MATERIALS}`);
    }
    this.matF32.fill(0);
    materials.forEach((m, i) => {
      const base = i * MAT_STRIDE_FLOATS;
      const f = this.matF32;
      f[base] = m.albedo[0];
      f[base + 1] = m.albedo[1];
      f[base + 2] = m.albedo[2];
      f[base + 3] = m.roughness;
      f[base + 4] = m.emissive[0];
      f[base + 5] = m.emissive[1];
      f[base + 6] = m.emissive[2];
      f[base + 7] = m.emissiveStrength;
      f[base + 8] = m.metallic;
      f[base + 9] = m.reflectivity;
    });
    this.materialCount = materials.length;
  }

  packLights(lights: readonly LightRuntime[]): void {
    if (lights.length > MAX_LIGHTS) {
      throw new Error(`ScenePacker: ${lights.length} lights exceeds cap ${MAX_LIGHTS}`);
    }
    this.lightF32.fill(0);
    lights.forEach((l, i) => {
      const base = i * LIGHT_STRIDE_FLOATS;
      const f = this.lightF32;
      f[base] = l.vec.x;
      f[base + 1] = l.vec.y;
      f[base + 2] = l.vec.z;
      f[base + 3] = l.kind === 'point' ? 1 : 0;
      f[base + 4] = l.color.x * l.intensity;
      f[base + 5] = l.color.y * l.intensity;
      f[base + 6] = l.color.z * l.intensity;
      f[base + 8] = l.falloffK;
      f[base + 9] = l.radius;
      f[base + 10] = l.enabled ? 1 : 0;
    });
    this.lightCount = lights.length;
  }
}
