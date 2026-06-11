import { describe, expect, it } from 'vitest';
import { pickObject } from '../src/engine/input/Picking';
import { loadLevel } from '../src/engine/scene/LevelLoader';
import { Vec3 } from '../src/math/Vec3';

/**
 * Picking accuracy spot-check (PLAN.md §13 M5): the pick ray is
 * Camera.rayThrough — the same function the GPU mirrors — so a center-screen
 * click must land on the object rendered at center screen.
 */
describe('pickObject', () => {
  const level = loadLevel({
    name: 'pick-fixture',
    camera: { target: [0, 0, 0], distance: 5, yawDeg: 0, pitchDeg: 0, fovYDeg: 60 },
    primitives: [
      { kind: 'sphere', center: [0, 0, 0], radius: 1 },
      {
        kind: 'quad', center: [3, 0, 0], normal: [0, 0, 1], up: [0, 1, 0],
        halfW: 0.5, halfH: 0.5, mirror: { id: 'M', rotatable: true },
      },
      { kind: 'capsule', a: [0, -2, 2], b: [0, 2, 2], radius: 0.5 },
    ],
  });

  it('center click hits the centered sphere', () => {
    // Camera sits at (0,0,5) looking down −z; pixel center of a 100×100 view.
    expect(level.camera.basis().position.equalsApprox(new Vec3(0, 0, 5), 1e-6)).toBe(true);
    const idx = pickObject(level.camera, level.scene, 49.5, 49.5, 100, 100);
    expect(idx).toBe(0);
    expect(level.scene.objects[0].prim.kind).toBe('sphere');
  });

  it('background click returns null', () => {
    const idx = pickObject(level.camera, level.scene, 0.5, 0.5, 100, 100);
    expect(idx).toBeNull();
  });

  it('never picks beam capsules, even when they are in front', () => {
    // The capsule at z=2 sits between the camera and the sphere dead-center —
    // the pick must pass through it to the sphere behind.
    const idx = pickObject(level.camera, level.scene, 49.5, 49.5, 100, 100);
    expect(level.scene.objects[2].prim.kind).toBe('capsule');
    expect(idx).toBe(0);
  });
});
