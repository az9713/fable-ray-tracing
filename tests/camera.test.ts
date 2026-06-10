import { describe, expect, it } from 'vitest';
import { Camera } from '../src/engine/scene/Camera';
import { Vec3 } from '../src/math/Vec3';

describe('Camera (orbit)', () => {
  it('yaw=0 pitch=0 sits on +Z looking down -Z', () => {
    const cam = new Camera(new Vec3(0, 0, 0), 5, 0, 0, 60);
    const { position, forward } = cam.basis();
    expect(position.equalsApprox(new Vec3(0, 0, 5))).toBe(true);
    expect(forward.equalsApprox(new Vec3(0, 0, -1))).toBe(true);
  });

  it('basis is orthonormal at arbitrary orientation', () => {
    const cam = new Camera(new Vec3(1, 2, 3), 7, 123, -34, 60);
    const { forward, right, up } = cam.basis();
    expect(forward.length()).toBeCloseTo(1, 6);
    expect(right.length()).toBeCloseTo(1, 6);
    expect(up.length()).toBeCloseTo(1, 6);
    expect(Math.abs(forward.dot(right))).toBeLessThan(1e-6);
    expect(Math.abs(forward.dot(up))).toBeLessThan(1e-6);
    expect(Math.abs(right.dot(up))).toBeLessThan(1e-6);
  });

  it('center pixel ray equals forward (CPU/GPU ray-gen anchor)', () => {
    const cam = new Camera(new Vec3(0, 1, 0), 8, 35, 18, 60);
    const { forward } = cam.basis();
    // Pixel center at (W-1)/2 makes (px + 0.5)/W exactly 0.5 -> NDC 0.
    const ray = cam.rayThrough((640 - 1) / 2, (360 - 1) / 2, 640, 360);
    expect(ray.dir.equalsApprox(forward, 1e-6)).toBe(true);
  });

  it('left half of the screen tilts rays against the right vector, top along up', () => {
    const cam = new Camera(new Vec3(0, 0, 0), 5, 40, 10, 60);
    const { right, up } = cam.basis();
    const left = cam.rayThrough(0, 180, 640, 360);
    const top = cam.rayThrough(320, 0, 640, 360);
    expect(left.dir.dot(right)).toBeLessThan(0);
    expect(top.dir.dot(up)).toBeGreaterThan(0);
  });

  it('pitch clamps at ±85° and zoom clamps distance', () => {
    const cam = new Camera(new Vec3(0, 0, 0), 5, 0, 0, 60);
    cam.orbit(0, 500);
    expect(cam.pitchDeg).toBe(85);
    cam.orbit(0, -1000);
    expect(cam.pitchDeg).toBe(-85);
    cam.zoom(1e9);
    expect(cam.distance).toBe(40);
    cam.zoom(1e-9);
    expect(cam.distance).toBe(2);
  });

  it('rays stay normalized across the frustum', () => {
    const cam = new Camera(new Vec3(0, 1, 0), 8, 35, 18, 60);
    for (const [px, py] of [
      [0, 0],
      [639, 0],
      [0, 359],
      [639, 359],
      [200, 100],
    ]) {
      expect(cam.rayThrough(px, py, 640, 360).dir.length()).toBeCloseTo(1, 6);
    }
  });
});
