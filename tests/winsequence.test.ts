import { describe, expect, it } from 'vitest';
import { loadLevel } from '../src/engine/scene/LevelLoader';
import { chamber01 } from '../src/game/levels/chamber01';
import { WinSequence } from '../src/game/WinSequence';
import type { QuadPrim } from '../src/math/intersect';
import { DOOR_SLIDE_EXTRA } from '../src/math/constants';

describe('WinSequence', () => {
  const make = () => {
    const level = loadLevel(chamber01);
    if (!level.game) throw new Error('chamber01 must define rules');
    return { ...level, game: level.game, seq: new WinSequence(level.scene, level.camera, level.game) };
  };

  it('start() floods the chamber: win light enabled', () => {
    const { scene, game, seq } = make();
    seq.start();
    expect(scene.lights[game.winLightIndex as number].enabled).toBe(true);
  });

  it('ramps the receiver emissive to lit and slides the door fully open', () => {
    const { scene, game, seq } = make();
    const door = scene.objects[game.doorIndex as number].prim as QuadPrim;
    const restX = door.center.x;
    const matIdx = scene.objects[game.receiverIndex as number].materialIdx;
    seq.start();
    seq.update(2000); // beyond both animation windows
    expect(scene.materials[matIdx].emissiveStrength).toBeCloseTo(
      game.receiverLitEmissive as number,
      6,
    );
    expect(door.center.x).toBeCloseTo(restX + door.halfW * 2 + DOOR_SLIDE_EXTRA, 6);
  });

  it('auto-orbits the camera while solved', () => {
    const { camera, seq } = make();
    const yaw0 = camera.yawDeg;
    seq.start();
    seq.update(1000);
    expect(camera.yawDeg).not.toBe(yaw0);
  });

  it('reset() restores receiver, door, and win light exactly', () => {
    const { scene, game, seq } = make();
    const door = scene.objects[game.doorIndex as number].prim as QuadPrim;
    const restX = door.center.x;
    const matIdx = scene.objects[game.receiverIndex as number].materialIdx;
    const darkEmissive = scene.materials[matIdx].emissiveStrength;
    seq.start();
    seq.update(2000);
    seq.reset();
    expect(scene.materials[matIdx].emissiveStrength).toBe(darkEmissive);
    expect(door.center.x).toBe(restX);
    expect(scene.lights[game.winLightIndex as number].enabled).toBe(false);
  });

  it('does not corrupt the module-level level def across loads', () => {
    const a = make();
    a.seq.start();
    a.seq.update(2000);
    // A fresh load must see the authored dark emissive, not the lit value.
    const b = make();
    const matIdx = b.scene.objects[b.game.receiverIndex as number].materialIdx;
    expect(b.scene.materials[matIdx].emissiveStrength).toBeLessThan(1);
  });
});
