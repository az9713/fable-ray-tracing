import { MAX_PRIMITIVES, PRIM_KIND, PRIM_STRIDE_BYTES, PRIM_STRIDE_FLOATS } from '../../math/constants';
import type { Prim } from '../../math/intersect';

/**
 * Packs runtime primitives into the GPU Primitive struct layout. This module
 * is the ONLY owner of the byte layout; intersect.wgsl decodes the same
 * layout and tests/packer.test.ts locks the offsets (PLAN.md §10, risk R3).
 *
 * Per 64-byte primitive (16 floats / 16 uints, overlaid):
 *   u32[0] kind   u32[1] materialIdx   u32[2] flags   u32[3] pad
 *   f32[4..7]   p0:  plane [nx,ny,nz,d] | quad [cx,cy,cz,0]
 *               | sphere [cx,cy,cz,r]   | box [cx,cy,cz,0]
 *   f32[8..11]  p1:  quad [e1x,e1y,e1z,halfW] | box [hx,hy,hz,0]
 *   f32[12..15] p2:  quad [e2x,e2y,e2z,halfH] | box [cosYaw,sinYaw,0,0]
 */
export class ScenePacker {
  readonly buffer = new ArrayBuffer(MAX_PRIMITIVES * PRIM_STRIDE_BYTES);
  private readonly f32 = new Float32Array(this.buffer);
  private readonly u32 = new Uint32Array(this.buffer);
  count = 0;

  /** Bytes that actually need uploading after pack(). */
  get usedBytes(): number {
    return this.count * PRIM_STRIDE_BYTES;
  }

  pack(prims: readonly Prim[]): void {
    if (prims.length > MAX_PRIMITIVES) {
      throw new Error(`ScenePacker: ${prims.length} primitives exceeds cap ${MAX_PRIMITIVES}`);
    }
    this.f32.fill(0);
    for (let i = 0; i < prims.length; i++) {
      const base = i * PRIM_STRIDE_FLOATS;
      const prim = prims[i];
      this.u32[base] = PRIM_KIND[prim.kind];
      this.u32[base + 1] = 0; // materialIdx — materials arrive in M3
      this.u32[base + 2] = 0; // flags
      this.u32[base + 3] = 0;
      const f = this.f32;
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
      }
    }
    this.count = prims.length;
  }
}
