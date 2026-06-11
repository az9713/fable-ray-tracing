import { describe, expect, it } from 'vitest';
import { loadLevel } from '../src/engine/scene/LevelLoader';
import { traceBeam, type Emitter } from '../src/game/BeamSimulator';
import { chamber01 } from '../src/game/levels/chamber01';
import { MIRROR_DETENT_DEG } from '../src/math/constants';

/**
 * THE SACRED LEVEL TEST (CLAUDE.md): proves Chamber 01 is solvable at the
 * solutionHint angles, NOT solved at the initial angles, and that the hint
 * is reachable through 15° detents. If a tuning change breaks this suite,
 * the change is wrong — not the test.
 */

const load = () => {
  const level = loadLevel(chamber01);
  if (!level.emitter || !level.game) throw new Error('chamber01 must define emitter + rules');
  return { ...level, emitter: level.emitter as Emitter, game: level.game };
};

/** Apply the solution hint via detent rotations (the player's only verb). */
const applyHint = (level: ReturnType<typeof load>): void => {
  for (const [id, yaw] of Object.entries(level.game.rules.solutionHint)) {
    const idx = level.scene.mirrors.findIndex((m) => m.id === id);
    const steps = (yaw - level.scene.mirrors[idx].initialYawDeg) / MIRROR_DETENT_DEG;
    level.scene.rotateMirror(idx, steps);
  }
};

describe('Chamber 01 (level contract)', () => {
  it('loads with 3 mirrors (A/B rotatable, C fixed), receiver, door, win light', () => {
    const { scene, game } = load();
    expect(scene.mirrors.map((m) => m.id)).toEqual(['A', 'B', 'C']);
    expect(scene.mirrors[0].rotatable).toBe(true);
    expect(scene.mirrors[1].rotatable).toBe(true);
    expect(scene.mirrors[2].rotatable).toBe(false);
    expect(game.receiverIndex).toBeDefined();
    expect(scene.objects[game.receiverIndex as number].role).toBe('receiver');
    expect(game.doorIndex).toBeDefined();
    expect(game.winLightIndex).toBeDefined();
    expect(scene.lights[game.winLightIndex as number].enabled).toBe(false);
  });

  it('solution hint angles are reachable in whole 15° detents', () => {
    const { scene, game } = load();
    for (const [id, yaw] of Object.entries(game.rules.solutionHint)) {
      const mirror = scene.mirrors.find((m) => m.id === id);
      expect(mirror, `hint mirror '${id}' exists`).toBeDefined();
      expect(mirror?.rotatable, `hint mirror '${id}' rotatable`).toBe(true);
      const delta = yaw - (mirror?.initialYawDeg ?? 0);
      // Math.abs: a negative delta yields -0, which Object.is rejects vs +0.
      expect(Math.abs(delta % MIRROR_DETENT_DEG), `'${id}' reachable by detents`).toBe(0);
    }
  });

  it('initial angles do NOT solve: the beam escapes skyward off fixed mirror C', () => {
    const level = load();
    const r = traceBeam(level.scene, level.emitter, level.game.rules.maxBeamBounces);
    expect(r.hitReceiver).toBe(false);
    expect(r.terminationReason).toBe('escaped');
    expect(r.bounces).toBe(2); // A then C, then out the open top
    // It really leaves through the open top: final segment climbs in +y.
    const last = r.segments[r.segments.length - 1];
    expect(last.b.y).toBeGreaterThan(10);
  });

  it('solution hint angles DO solve: 2-bounce chain into the receiver', () => {
    const level = load();
    applyHint(level);
    const r = traceBeam(level.scene, level.emitter, level.game.rules.maxBeamBounces);
    expect(r.hitReceiver).toBe(true);
    expect(r.terminationReason).toBe('receiver');
    expect(r.bounces).toBe(2);
  });

  it('anti-cheese: the pillar blocks the would-be 1-bounce solve (A:-60)', () => {
    const level = load();
    const idxA = level.scene.mirrors.findIndex((m) => m.id === 'A');
    const steps = (-60 - level.scene.mirrors[idxA].initialYawDeg) / MIRROR_DETENT_DEG;
    level.scene.rotateMirror(idxA, steps);
    const r = traceBeam(level.scene, level.emitter, level.game.rules.maxBeamBounces);
    expect(r.hitReceiver).toBe(false);
    expect(r.terminationReason).toBe('absorbed');
  });

  it('reset restores the unsolved state', () => {
    const level = load();
    applyHint(level);
    expect(traceBeam(level.scene, level.emitter).hitReceiver).toBe(true);
    level.scene.resetMirrors();
    const r = traceBeam(level.scene, level.emitter);
    expect(r.hitReceiver).toBe(false);
    expect(r.terminationReason).toBe('escaped');
    for (const m of level.scene.mirrors) {
      expect(m.yawDeg).toBe(m.initialYawDeg);
      expect(m.visualYawDeg).toBe(m.initialYawDeg);
    }
  });
});
