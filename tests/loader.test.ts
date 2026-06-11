import { describe, expect, it } from 'vitest';
import { loadLevel } from '../src/engine/scene/LevelLoader';
import type { LevelDef } from '../src/engine/scene/LevelTypes';
import { devScene } from '../src/game/levels/devScene';

const base: LevelDef = {
  name: 'test',
  camera: { target: [0, 0, 0], distance: 5, yawDeg: 0, pitchDeg: 0, fovYDeg: 60 },
  primitives: [],
};

describe('LevelLoader material resolution', () => {
  it('injects a default material when the level defines none', () => {
    const { scene } = loadLevel({
      ...base,
      primitives: [{ kind: 'sphere', center: [0, 0, 0], radius: 1 }],
    });
    expect(scene.materials).toHaveLength(1);
    expect(scene.materials[0].id).toBe('default');
    expect(scene.objects[0].materialIdx).toBe(0);
  });

  it('resolves material references to indices', () => {
    const { scene } = loadLevel(devScene);
    const ids = scene.materials.map((m) => m.id);
    const emberIdx = ids.indexOf('ember');
    const emberSphere = scene.objects.find((o) => o.materialIdx === emberIdx);
    expect(emberIdx).toBeGreaterThan(-1);
    expect(emberSphere).toBeDefined();
    expect(emberSphere?.prim.kind).toBe('sphere');
  });

  it('throws on unknown material references, naming the primitive', () => {
    expect(() =>
      loadLevel({
        ...base,
        materials: [
          { id: 'a', albedo: [1, 1, 1], roughness: 1, metallic: 0, emissive: [0, 0, 0], emissiveStrength: 0, reflectivity: 0 },
        ],
        primitives: [{ kind: 'sphere', center: [0, 0, 0], radius: 1, material: 'nope' }],
      }),
    ).toThrow(/primitives\[0\].*nope/);
  });

  it('throws on duplicate material ids', () => {
    const m = { id: 'dup', albedo: [1, 1, 1] as [number, number, number], roughness: 1, metallic: 0, emissive: [0, 0, 0] as [number, number, number], emissiveStrength: 0, reflectivity: 0 };
    expect(() => loadLevel({ ...base, materials: [m, m] })).toThrow(/duplicate/);
  });

  it('loads the dev scene with lights and validates it', () => {
    const { scene, camera } = loadLevel(devScene);
    expect(scene.objects).toHaveLength(devScene.primitives.length);
    expect(scene.lights).toHaveLength(devScene.lights?.length ?? 0);
    expect(scene.lights[1].vec.length()).toBeCloseTo(1, 6); // directional normalized
    expect(camera.distance).toBe(8);
  });

  it('rejects negative light intensity', () => {
    expect(() =>
      loadLevel({
        ...base,
        lights: [{ kind: 'directional', direction: [0, -1, 0], color: [1, 1, 1], intensity: -1 }],
      }),
    ).toThrow(/intensity/);
  });
});
