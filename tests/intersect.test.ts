import { describe, expect, it } from 'vitest';
import { primFromDef } from '../src/engine/scene/Geometry';
import type { PrimitiveDef } from '../src/engine/scene/LevelTypes';
import { EPS, T_MAX } from '../src/math/constants';
import { hitPrimitive, nearestHit } from '../src/math/intersect';
import { Ray } from '../src/math/Ray';
import { reflect } from '../src/math/reflect';
import { Vec3 } from '../src/math/Vec3';
import vectors from './vectors/intersections.json';

interface VectorCase {
  name: string;
  prim: PrimitiveDef;
  ray: { origin: [number, number, number]; dir: [number, number, number] };
  expect: {
    hit: boolean;
    t?: number;
    point?: [number, number, number];
    normal?: [number, number, number];
  };
}

const TOL = 1e-4;

describe('shared intersection vectors (TS side of the R6 parity contract)', () => {
  for (const c of vectors.cases as VectorCase[]) {
    it(c.name, () => {
      const prim = primFromDef(c.prim);
      const ray = new Ray(Vec3.fromTuple(c.ray.origin), Vec3.fromTuple(c.ray.dir));
      const hit = hitPrimitive(ray, prim, EPS, T_MAX);
      if (!c.expect.hit) {
        expect(hit).toBeNull();
        return;
      }
      expect(hit).not.toBeNull();
      const h = hit as NonNullable<typeof hit>;
      expect(Math.abs(h.t - (c.expect.t as number))).toBeLessThanOrEqual(TOL);
      const expPoint = Vec3.fromTuple(c.expect.point as [number, number, number]);
      const expNormal = Vec3.fromTuple(c.expect.normal as [number, number, number]);
      expect(h.point.equalsApprox(expPoint, TOL)).toBe(true);
      expect(h.normal.equalsApprox(expNormal, TOL)).toBe(true);
      expect(h.normal.length()).toBeCloseTo(1, 4);
      // Normals always face the incoming ray (equality only on exact tangents,
      // where the normal is perpendicular to the ray).
      expect(h.normal.dot(ray.dir)).toBeLessThanOrEqual(0);
    });
  }
});

describe('nearestHit', () => {
  const defs: PrimitiveDef[] = [
    { kind: 'sphere', center: [0, 0, -10], radius: 1 },
    { kind: 'sphere', center: [0, 0, -5], radius: 1 },
    { kind: 'plane', normal: [0, 0, 1], d: -20 },
  ];
  const prims = defs.map(primFromDef);
  const ray = new Ray(new Vec3(0, 0, 0), new Vec3(0, 0, -1));

  it('selects the closest of several hits and reports its index', () => {
    const h = nearestHit(ray, prims, EPS, T_MAX);
    expect(h).not.toBeNull();
    expect(h?.t).toBeCloseTo(4, 6);
    expect(h?.primIndex).toBe(1);
  });

  it('respects tMax as a hard ray budget', () => {
    expect(nearestHit(ray, prims, EPS, 3)).toBeNull();
    expect(nearestHit(ray, prims, EPS, 4.5)?.primIndex).toBe(1);
  });

  it('respects tMin (epsilon offset against self-intersection)', () => {
    // Origin exactly on the near sphere's surface, pointing away from it.
    const onSurface = new Ray(new Vec3(0, 0, -4), new Vec3(0, 0, -1));
    const h = nearestHit(onSurface, prims, EPS, T_MAX);
    // Must skip the t≈0 self-hit and continue through the sphere (exit at t=2).
    expect(h).not.toBeNull();
    expect(h?.t).toBeCloseTo(2, 5);
  });
});

describe('reflect (law of reflection)', () => {
  it('45° incidence onto the floor flips the vertical component', () => {
    const d = new Vec3(1, -1, 0).normalize();
    const r = reflect(d, new Vec3(0, 1, 0));
    expect(r.equalsApprox(new Vec3(1, 1, 0).normalize(), 1e-6)).toBe(true);
  });

  it('normal incidence reflects straight back', () => {
    const d = new Vec3(0, 0, -1);
    const r = reflect(d, new Vec3(0, 0, 1));
    expect(r.equalsApprox(new Vec3(0, 0, 1), 1e-6)).toBe(true);
  });

  it('preserves length and the angle of incidence', () => {
    const n = new Vec3(0.6, 0.8, 0);
    const d = new Vec3(0.36, -0.48, 0.8).normalize();
    const r = reflect(d, n);
    expect(r.length()).toBeCloseTo(1, 6);
    // angle in == angle out: dot(D, N) == -dot(R, N)
    expect(d.dot(n)).toBeCloseTo(-r.dot(n), 6);
  });
});
