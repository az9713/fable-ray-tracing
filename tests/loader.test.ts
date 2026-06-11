import { describe, expect, it } from 'vitest';
import { loadLevel } from '../src/engine/scene/LevelLoader';
import type { LevelDef, PrimitiveDef } from '../src/engine/scene/LevelTypes';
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

describe('LevelLoader gameplay roles (M5)', () => {
  it('builds MirrorState for tagged quads with yaw from the normal', () => {
    const { scene } = loadLevel(devScene);
    expect(scene.mirrors).toHaveLength(2);
    const a = scene.mirrors[0];
    expect(a.id).toBe('A');
    expect(a.rotatable).toBe(true);
    expect(a.yawDeg).toBeCloseTo(0, 4); // normal [0,0,1] ⇒ yaw 0
    expect(a.visualYawDeg).toBe(a.yawDeg);
    expect(scene.objects[a.objectIndex].role).toBe('mirror');
    expect(scene.objects[a.objectIndex].mirrorIndex).toBe(0);
  });

  it('marks the receiver and resolves the beam material', () => {
    const { scene, emitter } = loadLevel(devScene);
    const receiver = scene.objects.find((o) => o.role === 'receiver');
    expect(receiver?.prim.kind).toBe('sphere');
    expect(scene.materials[scene.beamMaterialIdx].id).toBe('beam');
    expect(emitter).toBeDefined();
    expect(emitter?.direction.length()).toBeCloseTo(1, 6); // normalized
  });

  it('rejects a rotatable mirror with a non-horizontal normal', () => {
    expect(() =>
      loadLevel({
        ...base,
        primitives: [
          {
            kind: 'quad', center: [0, 1, 0], normal: [0, 0.5, 1], up: [0, 1, 0],
            halfW: 1, halfH: 1, mirror: { id: 'bad', rotatable: true },
          },
        ],
      }),
    ).toThrow(/horizontal/);
  });

  it('rejects duplicate mirror ids', () => {
    const quad = (id: string): PrimitiveDef => ({
      kind: 'quad', center: [0, 1, 0], normal: [0, 0, 1], up: [0, 1, 0],
      halfW: 1, halfH: 1, mirror: { id, rotatable: true },
    });
    expect(() => loadLevel({ ...base, primitives: [quad('X'), quad('X')] })).toThrow(/duplicate mirror/);
  });

  it('rejects an emitter whose beam material does not exist', () => {
    expect(() =>
      loadLevel({
        ...base,
        emitter: { position: [0, 1, 0], direction: [1, 0, 0], beamMaterial: 'nope' },
      }),
    ).toThrow(/beamMaterial/);
  });
});
