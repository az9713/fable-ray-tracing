import { describe, expect, it } from 'vitest';
import { ScenePacker } from '../src/engine/gpu/ScenePacker';
import { primFromDef } from '../src/engine/scene/Geometry';
import { lightFromDef } from '../src/engine/scene/Light';
import type { MaterialDef } from '../src/engine/scene/LevelTypes';
import type { SceneObject } from '../src/engine/scene/Scene';
import {
  LIGHT_STRIDE_BYTES,
  MAT_STRIDE_BYTES,
  MAX_LIGHTS,
  MAX_MATERIALS,
  MAX_PRIMITIVES,
  PRIM_KIND,
  PRIM_STRIDE_BYTES,
  PRIM_STRIDE_FLOATS,
} from '../src/math/constants';
import type { PrimitiveDef } from '../src/engine/scene/LevelTypes';

const obj = (def: PrimitiveDef, materialIdx = 0): SceneObject => ({
  prim: primFromDef(def),
  materialIdx,
});

/**
 * Locks the GPU struct layouts (risk R3): any change to the WGSL structs must
 * update ScenePacker AND these offsets in one commit.
 */
describe('ScenePacker primitive layout', () => {
  it('strides are 64/48/48 bytes and buffers hold the caps', () => {
    expect(PRIM_STRIDE_BYTES).toBe(64);
    expect(MAT_STRIDE_BYTES).toBe(48);
    expect(LIGHT_STRIDE_BYTES).toBe(48);
    const packer = new ScenePacker();
    expect(packer.primBuffer.byteLength).toBe(MAX_PRIMITIVES * 64);
    expect(packer.materialBuffer.byteLength).toBe(MAX_MATERIALS * 48);
    expect(packer.lightBuffer.byteLength).toBe(MAX_LIGHTS * 48);
  });

  it('packs a plane: kind header + materialIdx + [nx,ny,nz,d] in p0', () => {
    const packer = new ScenePacker();
    packer.packPrimitives([obj({ kind: 'plane', normal: [0, 1, 0], d: 2.5 }, 3)]);
    const u32 = new Uint32Array(packer.primBuffer);
    const f32 = new Float32Array(packer.primBuffer);
    expect(u32[0]).toBe(PRIM_KIND.plane);
    expect(u32[1]).toBe(3); // materialIdx
    expect(f32[4]).toBe(0);
    expect(f32[5]).toBe(1);
    expect(f32[6]).toBe(0);
    expect(f32[7]).toBe(2.5);
    expect(packer.primCount).toBe(1);
    expect(packer.usedPrimBytes).toBe(64);
  });

  it('packs a quad: center in p0, e1+halfW in p1, e2+halfH in p2', () => {
    const packer = new ScenePacker();
    packer.packPrimitives([
      obj({
        kind: 'quad',
        center: [1, 2, 3],
        normal: [0, 0, 1],
        up: [0, 1, 0],
        halfW: 1.5,
        halfH: 0.75,
      }),
    ]);
    const u32 = new Uint32Array(packer.primBuffer);
    const f32 = new Float32Array(packer.primBuffer);
    expect(u32[0]).toBe(PRIM_KIND.quad);
    expect([f32[4], f32[5], f32[6]]).toEqual([1, 2, 3]);
    expect([f32[8], f32[9], f32[10]]).toEqual([1, 0, 0]); // e1
    expect(f32[11]).toBe(1.5); // halfW
    expect([f32[12], f32[13], f32[14]]).toEqual([0, 1, 0]); // e2
    expect(f32[15]).toBe(0.75); // halfH
  });

  it('packs a capsule: [a, r] in p0, [b, 0] in p1', () => {
    const packer = new ScenePacker();
    packer.packPrimitives([obj({ kind: 'capsule', a: [1, 2, 3], b: [4, 5, 6], radius: 0.25 })]);
    const u32 = new Uint32Array(packer.primBuffer);
    const f32 = new Float32Array(packer.primBuffer);
    expect(u32[0]).toBe(PRIM_KIND.capsule);
    expect([f32[4], f32[5], f32[6]]).toEqual([1, 2, 3]);
    expect(f32[7]).toBe(0.25); // radius rides p0.w
    expect([f32[8], f32[9], f32[10]]).toEqual([4, 5, 6]);
    expect(f32[11]).toBe(0);
  });

  it('packs a sphere and a box at the correct slots', () => {
    const packer = new ScenePacker();
    packer.packPrimitives([
      obj({ kind: 'sphere', center: [5, 6, 7], radius: 2 }),
      obj({ kind: 'box', center: [1, 1, 1], halfExtents: [2, 3, 4], yawDeg: 90 }),
    ]);
    const u32 = new Uint32Array(packer.primBuffer);
    const f32 = new Float32Array(packer.primBuffer);
    expect(u32[0]).toBe(PRIM_KIND.sphere);
    expect(f32[7]).toBe(2);
    const b = PRIM_STRIDE_FLOATS;
    expect(u32[b]).toBe(PRIM_KIND.box);
    expect([f32[b + 8], f32[b + 9], f32[b + 10]]).toEqual([2, 3, 4]);
    expect(f32[b + 12]).toBeCloseTo(0, 6); // cos 90°
    expect(f32[b + 13]).toBeCloseTo(1, 6); // sin 90°
  });

  it('repacking clears stale slots and throws above the cap', () => {
    const packer = new ScenePacker();
    const sphere = obj({ kind: 'sphere', center: [5, 6, 7], radius: 2 });
    packer.packPrimitives([sphere, sphere, sphere]);
    packer.packPrimitives([sphere]);
    const f32 = new Float32Array(packer.primBuffer);
    expect(packer.primCount).toBe(1);
    expect(f32[PRIM_STRIDE_FLOATS + 4]).toBe(0);
    const tooMany = new Array<SceneObject>(MAX_PRIMITIVES + 1).fill(sphere);
    expect(() => packer.packPrimitives(tooMany)).toThrow(/cap/);
  });
});

describe('ScenePacker material layout', () => {
  const mat: MaterialDef = {
    id: 'test',
    albedo: [0.1, 0.2, 0.3],
    roughness: 0.4,
    metallic: 0.5,
    emissive: [0.6, 0.7, 0.8],
    emissiveStrength: 9,
    reflectivity: 0.9,
  };

  it('packs albedo+roughness, emissive+strength, metallic+reflectivity', () => {
    const packer = new ScenePacker();
    packer.packMaterials([mat]);
    const f = new Float32Array(packer.materialBuffer);
    expect(f[0]).toBeCloseTo(0.1, 6);
    expect(f[1]).toBeCloseTo(0.2, 6);
    expect(f[2]).toBeCloseTo(0.3, 6);
    expect(f[3]).toBeCloseTo(0.4, 6); // roughness rides albedo.w
    expect(f[4]).toBeCloseTo(0.6, 6);
    expect(f[5]).toBeCloseTo(0.7, 6);
    expect(f[6]).toBeCloseTo(0.8, 6);
    expect(f[7]).toBe(9); // emissiveStrength rides emissive.w
    expect(f[8]).toBeCloseTo(0.5, 6); // metallic
    expect(f[9]).toBeCloseTo(0.9, 6); // reflectivity
    expect(packer.materialCount).toBe(1);
  });

  it('second material lands at float offset 12', () => {
    const packer = new ScenePacker();
    packer.packMaterials([mat, { ...mat, albedo: [1, 0, 0] }]);
    const f = new Float32Array(packer.materialBuffer);
    expect(f[12]).toBe(1);
    expect(f[13]).toBe(0);
  });
});

describe('ScenePacker light layout', () => {
  it('point light: position, kind=1, premultiplied color, falloff/radius/enabled', () => {
    const packer = new ScenePacker();
    packer.packLights([
      lightFromDef({
        kind: 'point',
        position: [1, 2, 3],
        color: [1, 0.5, 0.25],
        intensity: 4,
        falloffK: 0.05,
        radius: 0.3,
      }),
    ]);
    const f = new Float32Array(packer.lightBuffer);
    expect([f[0], f[1], f[2]]).toEqual([1, 2, 3]);
    expect(f[3]).toBe(1); // kind point
    expect(f[4]).toBe(4); // color premultiplied by intensity
    expect(f[5]).toBe(2);
    expect(f[6]).toBe(1);
    expect(f[8]).toBeCloseTo(0.05, 6);
    expect(f[9]).toBeCloseTo(0.3, 6);
    expect(f[10]).toBe(1); // enabled
  });

  it('directional light: normalized direction, kind=0', () => {
    const packer = new ScenePacker();
    packer.packLights([
      lightFromDef({ kind: 'directional', direction: [0, -2, 0], color: [1, 1, 1], intensity: 0.5 }),
    ]);
    const f = new Float32Array(packer.lightBuffer);
    expect([f[0], f[1], f[2]]).toEqual([0, -1, 0]); // normalized at load
    expect(f[3]).toBe(0); // kind directional
    expect(f[4]).toBe(0.5);
  });
});
