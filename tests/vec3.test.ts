import { describe, expect, it } from 'vitest';
import { Vec3 } from '../src/math/Vec3';

describe('Vec3', () => {
  it('adds, subtracts, scales', () => {
    const a = new Vec3(1, 2, 3);
    const b = new Vec3(4, -5, 6);
    expect(a.add(b).toArray()).toEqual([5, -3, 9]);
    expect(a.sub(b).toArray()).toEqual([-3, 7, -3]);
    expect(a.scale(2).toArray()).toEqual([2, 4, 6]);
  });

  it('addScaled implements P(t) = O + tD', () => {
    const o = new Vec3(1, 0, 0);
    const d = new Vec3(0, 0, -1);
    expect(o.addScaled(d, 5).toArray()).toEqual([1, 0, -5]);
  });

  it('dot and cross follow right-hand rule', () => {
    const x = new Vec3(1, 0, 0);
    const y = new Vec3(0, 1, 0);
    const z = new Vec3(0, 0, 1);
    expect(x.dot(y)).toBe(0);
    expect(x.cross(y).equalsApprox(z)).toBe(true);
    expect(y.cross(z).equalsApprox(x)).toBe(true);
    expect(z.cross(x).equalsApprox(y)).toBe(true);
  });

  it('length and normalize', () => {
    const v = new Vec3(3, 4, 0);
    expect(v.length()).toBe(5);
    const n = v.normalize();
    expect(n.equalsApprox(new Vec3(0.6, 0.8, 0))).toBe(true);
    expect(n.length()).toBeCloseTo(1, 12);
  });

  it('immutability of arithmetic methods', () => {
    const a = new Vec3(1, 2, 3);
    a.add(new Vec3(1, 1, 1));
    a.normalize();
    expect(a.toArray()).toEqual([1, 2, 3]);
  });
});
