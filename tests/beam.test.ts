import { describe, expect, it } from 'vitest';
import { loadLevel } from '../src/engine/scene/LevelLoader';
import type { LevelDef, PrimitiveDef } from '../src/engine/scene/LevelTypes';
import { traceBeam, type Emitter } from '../src/game/BeamSimulator';
import { devScene } from '../src/game/levels/devScene';
import { EPS, MAX_BEAM_BOUNCES, T_MAX } from '../src/math/constants';
import { Vec3 } from '../src/math/Vec3';

/**
 * Milestone 5 beam suite (PLAN.md §13/§14): straight-line miss, 1-bounce,
 * 2-bounce, absorb, receiver, escape, maxBounces, EPS self-intersection
 * regression, capsule exclusion, and logical-vs-visual yaw.
 */

const fixture = (primitives: PrimitiveDef[]): ReturnType<typeof loadLevel> =>
  loadLevel({
    name: 'beam-fixture',
    camera: { target: [0, 0, 0], distance: 5, yawDeg: 0, pitchDeg: 0, fovYDeg: 60 },
    primitives,
  } as LevelDef);

const emitter = (pos: [number, number, number], dir: [number, number, number]): Emitter => ({
  position: Vec3.fromTuple(pos),
  direction: Vec3.fromTuple(dir).normalize(),
});

// Mirror facing yaw 135°: reflects an incoming +x beam to +z (hand-checked:
// N = (√2/2, 0, −√2/2), R = D − 2·dot(D,N)·N = (0,0,1)).
const mirror135: PrimitiveDef = {
  kind: 'quad',
  center: [3, 1, 0],
  normal: [Math.SQRT1_2, 0, -Math.SQRT1_2],
  up: [0, 1, 0],
  halfW: 1,
  halfH: 1,
  mirror: { id: 'M1', rotatable: true },
};

describe('BeamSimulator', () => {
  it('escapes into empty space with a single T_MAX segment', () => {
    const { scene } = fixture([]);
    const r = traceBeam(scene, emitter([0, 1, 0], [1, 0, 0]));
    expect(r.terminationReason).toBe('escaped');
    expect(r.hitReceiver).toBe(false);
    expect(r.bounces).toBe(0);
    expect(r.segments).toHaveLength(1);
    expect(r.segments[0].b.equalsApprox(new Vec3(T_MAX, 1, 0), 1e-6)).toBe(true);
  });

  it('is absorbed by an unmarked wall', () => {
    const { scene } = fixture([
      { kind: 'quad', center: [4, 1, 0], normal: [1, 0, 0], up: [0, 1, 0], halfW: 2, halfH: 2 },
    ]);
    const r = traceBeam(scene, emitter([0, 1, 0], [1, 0, 0]));
    expect(r.terminationReason).toBe('absorbed');
    expect(r.segments).toHaveLength(1);
    expect(r.segments[0].b.equalsApprox(new Vec3(4, 1, 0), 1e-6)).toBe(true);
  });

  it('reflects once off a mirror into an absorbing wall (1-bounce)', () => {
    const { scene } = fixture([
      mirror135,
      { kind: 'quad', center: [3, 1, 5], normal: [0, 0, 1], up: [0, 1, 0], halfW: 2, halfH: 2 },
    ]);
    const r = traceBeam(scene, emitter([0, 1, 0], [1, 0, 0]));
    expect(r.terminationReason).toBe('absorbed');
    expect(r.bounces).toBe(1);
    expect(r.segments).toHaveLength(2);
    expect(r.segments[0].b.equalsApprox(new Vec3(3, 1, 0), 1e-4)).toBe(true);
    expect(r.segments[1].b.equalsApprox(new Vec3(3, 1, 5), 1e-3)).toBe(true);
  });

  it('chains two mirrors into the receiver (2-bounce win)', () => {
    const { scene } = fixture([
      mirror135,
      // Faces yaw −45°: reflects the incoming +z beam to +x.
      {
        kind: 'quad',
        center: [3, 1, 4],
        normal: [-Math.SQRT1_2, 0, Math.SQRT1_2],
        up: [0, 1, 0],
        halfW: 1,
        halfH: 1,
        mirror: { id: 'M2', rotatable: true },
      },
      { kind: 'sphere', center: [7, 1, 4], radius: 0.5, receiver: true },
    ]);
    const r = traceBeam(scene, emitter([0, 1, 0], [1, 0, 0]));
    expect(r.terminationReason).toBe('receiver');
    expect(r.hitReceiver).toBe(true);
    expect(r.bounces).toBe(2);
    expect(r.segments).toHaveLength(3);
    // Each bounce nudges the origin EPS off the mirror (§6.3), so after two
    // bounces the endpoint carries up to ~2×EPS of deliberate drift.
    expect(r.segments[2].b.equalsApprox(new Vec3(6.5, 1, 4), 3 * EPS)).toBe(true);
  });

  it('hits the receiver directly with zero bounces', () => {
    const { scene } = fixture([{ kind: 'sphere', center: [5, 1, 0], radius: 1, receiver: true }]);
    const r = traceBeam(scene, emitter([0, 1, 0], [1, 0, 0]));
    expect(r.terminationReason).toBe('receiver');
    expect(r.hitReceiver).toBe(true);
    expect(r.bounces).toBe(0);
    expect(r.segments).toHaveLength(1);
  });

  it('terminates at maxBounces between two facing mirrors', () => {
    const { scene } = fixture([
      {
        kind: 'quad', center: [2, 1, 0], normal: [1, 0, 0], up: [0, 1, 0],
        halfW: 1, halfH: 1, mirror: { id: 'L', rotatable: true },
      },
      {
        kind: 'quad', center: [-2, 1, 0], normal: [-1, 0, 0], up: [0, 1, 0],
        halfW: 1, halfH: 1, mirror: { id: 'R', rotatable: true },
      },
    ]);
    const r = traceBeam(scene, emitter([0, 1, 0], [1, 0, 0]));
    expect(r.terminationReason).toBe('maxBounces');
    expect(r.hitReceiver).toBe(false);
    expect(r.bounces).toBe(MAX_BEAM_BOUNCES);
    expect(r.segments).toHaveLength(MAX_BEAM_BOUNCES + 1);
  });

  it('EPS regression: a beam leaving a mirror never re-hits it', () => {
    // Mirror alone in the scene: after the bounce the beam must escape with a
    // full-length segment, not terminate at t ≈ EPS on the same quad.
    const { scene } = fixture([mirror135]);
    const r = traceBeam(scene, emitter([0, 1, 0], [1, 0, 0]));
    expect(r.terminationReason).toBe('escaped');
    expect(r.bounces).toBe(1);
    expect(r.segments).toHaveLength(2);
    const second = r.segments[1];
    expect(second.b.sub(second.a).length()).toBeCloseTo(T_MAX, 3);
    // The bounce origin is nudged off the surface along the normal (§6.3).
    expect(second.a.sub(r.segments[0].b).length()).toBeCloseTo(EPS, 6);
  });

  it('ignores beam capsules (never gameplay-intersectable)', () => {
    const { scene } = fixture([
      { kind: 'capsule', a: [2, 0, 0], b: [2, 2, 0], radius: 0.5 },
    ]);
    const r = traceBeam(scene, emitter([0, 1, 0], [1, 0, 0]));
    expect(r.terminationReason).toBe('escaped');
    expect(r.segments).toHaveLength(1);
  });

  it('uses the LOGICAL mirror yaw, not the lerping visual yaw', () => {
    const { scene } = fixture([mirror135]);
    const before = traceBeam(scene, emitter([0, 1, 0], [1, 0, 0]));
    // Rotate one detent; do NOT run the visual lerp (updateMirrors).
    scene.rotateMirror(0, 1);
    const after = traceBeam(scene, emitter([0, 1, 0], [1, 0, 0]));
    expect(after.bounces).toBe(1);
    const dirBefore = before.segments[1].b.sub(before.segments[1].a).normalize();
    const dirAfter = after.segments[1].b.sub(after.segments[1].a).normalize();
    // 15° mirror detent ⇒ 30° beam deflection (angle doubles on reflection).
    const angleDeg = (Math.acos(Math.min(1, dirBefore.dot(dirAfter))) * 180) / Math.PI;
    expect(angleDeg).toBeCloseTo(30, 3);
    // Visual quad in the scene is untouched until updateMirrors runs.
    expect(scene.mirrors[0].visualYawDeg).not.toBe(scene.mirrors[0].yawDeg);
  });

  it('re-trace is deterministic: identical scene state ⇒ identical beam', () => {
    const { scene } = fixture([mirror135]);
    const e = emitter([0, 1, 0], [1, 0, 0]);
    const a = traceBeam(scene, e);
    const b = traceBeam(scene, e);
    expect(a.segments.length).toBe(b.segments.length);
    a.segments.forEach((s, i) => {
      expect(s.a.equalsApprox(b.segments[i].a, 0)).toBe(true);
      expect(s.b.equalsApprox(b.segments[i].b, 0)).toBe(true);
    });
  });

  it('dev scene: emitter fires, bounces off mirror A, and is absorbed', () => {
    const { scene, emitter: devEmitter } = loadLevel(devScene);
    expect(devEmitter).toBeDefined();
    const r = traceBeam(scene, devEmitter as Emitter);
    expect(r.segments.length).toBeGreaterThanOrEqual(2);
    expect(r.bounces).toBeGreaterThanOrEqual(1);
    expect(r.terminationReason).toBe('absorbed');
  });
});
