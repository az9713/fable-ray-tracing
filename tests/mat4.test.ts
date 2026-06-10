import { describe, expect, it } from 'vitest';
import { Mat4 } from '../src/math/Mat4';
import { Vec3 } from '../src/math/Vec3';

describe('Mat4', () => {
  it('identity leaves points unchanged', () => {
    const p = new Vec3(1, -2, 3);
    expect(Mat4.identity().transformPoint(p).equalsApprox(p)).toBe(true);
  });

  it('perspective maps near plane to ndc z=0 and far plane to z=1 (WebGPU convention)', () => {
    const near = 0.1;
    const far = 100;
    const proj = Mat4.perspective(Math.PI / 3, 16 / 9, near, far);
    const [, , zn, wn] = proj.transformVec4(0, 0, -near, 1);
    const [, , zf, wf] = proj.transformVec4(0, 0, -far, 1);
    expect(zn / wn).toBeCloseTo(0, 5);
    expect(zf / wf).toBeCloseTo(1, 5);
    expect(wn).toBeCloseTo(near, 6);
    expect(wf).toBeCloseTo(far, 4);
  });

  it('lookAt places the eye at the view-space origin looking down -Z', () => {
    const view = Mat4.lookAt(new Vec3(0, 0, 5), new Vec3(0, 0, 0), new Vec3(0, 1, 0));
    expect(view.transformPoint(new Vec3(0, 0, 5)).equalsApprox(new Vec3(0, 0, 0))).toBe(true);
    expect(view.transformPoint(new Vec3(0, 0, 0)).equalsApprox(new Vec3(0, 0, -5))).toBe(true);
  });

  it('invert round-trips a composite transform', () => {
    const view = Mat4.lookAt(new Vec3(3, 4, 5), new Vec3(0, 1, 0), new Vec3(0, 1, 0));
    const proj = Mat4.perspective(1.0, 1.5, 0.1, 50);
    const vp = Mat4.multiply(proj, view);
    const inv = vp.invert();
    expect(inv).not.toBeNull();
    const round = Mat4.multiply(vp, inv as Mat4);
    const id = Mat4.identity();
    for (let i = 0; i < 16; i++) {
      expect(round.m[i]).toBeCloseTo(id.m[i], 4);
    }
  });

  it('invert returns null for a singular matrix', () => {
    const singular = new Mat4(new Array(16).fill(0));
    expect(singular.invert()).toBeNull();
  });

  it('transformDirection ignores translation', () => {
    const view = Mat4.lookAt(new Vec3(10, 20, 30), new Vec3(10, 20, 0), new Vec3(0, 1, 0));
    const d = view.transformDirection(new Vec3(0, 0, -1));
    expect(d.length()).toBeCloseTo(1, 6);
  });
});
