import { describe, expect, it } from 'vitest';
import { ScenePacker } from '../src/engine/gpu/ScenePacker';
import { primFromDef } from '../src/engine/scene/Geometry';
import {
  MAX_PRIMITIVES,
  PRIM_KIND,
  PRIM_STRIDE_BYTES,
  PRIM_STRIDE_FLOATS,
} from '../src/math/constants';
import type { Prim } from '../src/math/intersect';

/**
 * Locks the GPU struct layout (risk R3): any change to the Primitive struct
 * in intersect.wgsl must update ScenePacker AND these offsets in one commit.
 */
describe('ScenePacker layout', () => {
  it('stride is 64 bytes / 16 floats and the buffer holds the cap', () => {
    expect(PRIM_STRIDE_BYTES).toBe(64);
    expect(PRIM_STRIDE_FLOATS).toBe(16);
    const packer = new ScenePacker();
    expect(packer.buffer.byteLength).toBe(MAX_PRIMITIVES * 64);
  });

  it('packs a plane: kind header + [nx,ny,nz,d] in p0', () => {
    const packer = new ScenePacker();
    packer.pack([primFromDef({ kind: 'plane', normal: [0, 1, 0], d: 2.5 })]);
    const u32 = new Uint32Array(packer.buffer);
    const f32 = new Float32Array(packer.buffer);
    expect(u32[0]).toBe(PRIM_KIND.plane);
    expect(f32[4]).toBe(0);
    expect(f32[5]).toBe(1);
    expect(f32[6]).toBe(0);
    expect(f32[7]).toBe(2.5);
    expect(packer.count).toBe(1);
    expect(packer.usedBytes).toBe(64);
  });

  it('packs a quad: center in p0, e1+halfW in p1, e2+halfH in p2', () => {
    const packer = new ScenePacker();
    packer.pack([
      primFromDef({
        kind: 'quad',
        center: [1, 2, 3],
        normal: [0, 0, 1],
        up: [0, 1, 0],
        halfW: 1.5,
        halfH: 0.75,
      }),
    ]);
    const u32 = new Uint32Array(packer.buffer);
    const f32 = new Float32Array(packer.buffer);
    expect(u32[0]).toBe(PRIM_KIND.quad);
    expect([f32[4], f32[5], f32[6]]).toEqual([1, 2, 3]);
    expect([f32[8], f32[9], f32[10]]).toEqual([1, 0, 0]); // e1
    expect(f32[11]).toBe(1.5); // halfW
    expect([f32[12], f32[13], f32[14]]).toEqual([0, 1, 0]); // e2
    expect(f32[15]).toBe(0.75); // halfH
  });

  it('packs a sphere and a box at the correct slots', () => {
    const packer = new ScenePacker();
    packer.pack([
      primFromDef({ kind: 'sphere', center: [5, 6, 7], radius: 2 }),
      primFromDef({ kind: 'box', center: [1, 1, 1], halfExtents: [2, 3, 4], yawDeg: 90 }),
    ]);
    const u32 = new Uint32Array(packer.buffer);
    const f32 = new Float32Array(packer.buffer);
    // Slot 0: sphere.
    expect(u32[0]).toBe(PRIM_KIND.sphere);
    expect(f32[7]).toBe(2);
    // Slot 1: box at float offset 16.
    const b = PRIM_STRIDE_FLOATS;
    expect(u32[b]).toBe(PRIM_KIND.box);
    expect([f32[b + 8], f32[b + 9], f32[b + 10]]).toEqual([2, 3, 4]);
    expect(f32[b + 12]).toBeCloseTo(0, 6); // cos 90°
    expect(f32[b + 13]).toBeCloseTo(1, 6); // sin 90°
  });

  it('repacking clears stale slots', () => {
    const packer = new ScenePacker();
    const sphere = primFromDef({ kind: 'sphere', center: [5, 6, 7], radius: 2 }) as Prim;
    packer.pack([sphere, sphere, sphere]);
    packer.pack([sphere]);
    const f32 = new Float32Array(packer.buffer);
    expect(packer.count).toBe(1);
    expect(f32[PRIM_STRIDE_FLOATS + 4]).toBe(0); // old slot 1 zeroed
  });

  it('throws above the primitive cap', () => {
    const packer = new ScenePacker();
    const sphere = primFromDef({ kind: 'sphere', center: [0, 0, 0], radius: 1 }) as Prim;
    const tooMany = new Array<Prim>(MAX_PRIMITIVES + 1).fill(sphere);
    expect(() => packer.pack(tooMany)).toThrow(/cap/);
  });
});
