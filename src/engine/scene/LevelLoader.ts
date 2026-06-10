import { MAX_LIGHTS, MAX_MATERIALS, MAX_PRIMITIVES } from '../../math/constants';
import { Vec3 } from '../../math/Vec3';
import { Camera } from './Camera';
import { primFromDef } from './Geometry';
import { lightFromDef } from './Light';
import type { LevelDef, LightDef, MaterialDef, PrimitiveDef, Vec3Tuple } from './LevelTypes';
import { DEFAULT_MATERIAL } from './Material';
import { Scene } from './Scene';

/**
 * Validates a LevelDef and instantiates the Scene + Camera (PLAN.md §11).
 * Errors fail loudly at load time with a named field.
 */

function assertFinite(name: string, ...values: number[]): void {
  for (const v of values) {
    if (!Number.isFinite(v)) {
      throw new Error(`LevelLoader: '${name}' contains a non-finite number`);
    }
  }
}

function assertTuple(name: string, t: Vec3Tuple): void {
  assertFinite(name, t[0], t[1], t[2]);
}

function validatePrimitive(def: PrimitiveDef, index: number): void {
  const where = `primitives[${index}] (${def.kind})`;
  switch (def.kind) {
    case 'plane':
      assertTuple(`${where}.normal`, def.normal);
      assertFinite(`${where}.d`, def.d);
      if (Vec3.fromTuple(def.normal).lengthSq() < 1e-12) {
        throw new Error(`LevelLoader: ${where}.normal is zero-length`);
      }
      break;
    case 'quad':
      assertTuple(`${where}.center`, def.center);
      assertTuple(`${where}.normal`, def.normal);
      assertTuple(`${where}.up`, def.up);
      assertFinite(`${where}.halfW/halfH`, def.halfW, def.halfH);
      if (def.halfW <= 0 || def.halfH <= 0) {
        throw new Error(`LevelLoader: ${where} half-extents must be positive`);
      }
      break;
    case 'sphere':
      assertTuple(`${where}.center`, def.center);
      assertFinite(`${where}.radius`, def.radius);
      if (def.radius <= 0) {
        throw new Error(`LevelLoader: ${where}.radius must be positive`);
      }
      break;
    case 'box':
      assertTuple(`${where}.center`, def.center);
      assertTuple(`${where}.halfExtents`, def.halfExtents);
      assertFinite(`${where}.yawDeg`, def.yawDeg);
      if (def.halfExtents.some((h) => h <= 0)) {
        throw new Error(`LevelLoader: ${where}.halfExtents must be positive`);
      }
      break;
  }
}

function validateMaterial(def: MaterialDef, index: number): void {
  const where = `materials[${index}] ('${def.id}')`;
  assertTuple(`${where}.albedo`, def.albedo);
  assertTuple(`${where}.emissive`, def.emissive);
  assertFinite(
    `${where} scalars`,
    def.roughness,
    def.metallic,
    def.emissiveStrength,
    def.reflectivity,
  );
  if (def.emissiveStrength < 0) {
    throw new Error(`LevelLoader: ${where}.emissiveStrength must be >= 0`);
  }
}

function validateLight(def: LightDef, index: number): void {
  const where = `lights[${index}] (${def.kind})`;
  assertTuple(`${where}.color`, def.color);
  assertFinite(`${where}.intensity`, def.intensity);
  if (def.intensity < 0) {
    throw new Error(`LevelLoader: ${where}.intensity must be >= 0`);
  }
  if (def.kind === 'directional') {
    assertTuple(`${where}.direction`, def.direction);
    if (Vec3.fromTuple(def.direction).lengthSq() < 1e-12) {
      throw new Error(`LevelLoader: ${where}.direction is zero-length`);
    }
  } else {
    assertTuple(`${where}.position`, def.position);
    assertFinite(`${where}.falloffK`, def.falloffK);
    if (def.falloffK < 0) {
      throw new Error(`LevelLoader: ${where}.falloffK must be >= 0`);
    }
  }
}

export interface LoadedLevel {
  scene: Scene;
  camera: Camera;
}

export function loadLevel(def: LevelDef): LoadedLevel {
  if (def.primitives.length > MAX_PRIMITIVES) {
    throw new Error(
      `LevelLoader: level '${def.name}' has ${def.primitives.length} primitives ` +
        `(cap is ${MAX_PRIMITIVES}, PLAN.md §6.8)`,
    );
  }

  // Material table: index 0 is always a valid fallback.
  const materialDefs = def.materials && def.materials.length > 0 ? def.materials : [DEFAULT_MATERIAL];
  if (materialDefs.length > MAX_MATERIALS) {
    throw new Error(`LevelLoader: ${materialDefs.length} materials exceeds cap ${MAX_MATERIALS}`);
  }
  const materialIndex = new Map<string, number>();
  materialDefs.forEach((m, i) => {
    validateMaterial(m, i);
    if (materialIndex.has(m.id)) {
      throw new Error(`LevelLoader: duplicate material id '${m.id}'`);
    }
    materialIndex.set(m.id, i);
  });

  const lightDefs = def.lights ?? [];
  if (lightDefs.length > MAX_LIGHTS) {
    throw new Error(`LevelLoader: ${lightDefs.length} lights exceeds cap ${MAX_LIGHTS}`);
  }

  const scene = new Scene();
  materialDefs.forEach((m) => scene.materials.push(m));
  lightDefs.forEach((l, i) => {
    validateLight(l, i);
    scene.lights.push(lightFromDef(l));
  });

  def.primitives.forEach((p, i) => {
    validatePrimitive(p, i);
    let matIdx = 0;
    if (p.material !== undefined) {
      const resolved = materialIndex.get(p.material);
      if (resolved === undefined) {
        throw new Error(
          `LevelLoader: primitives[${i}] references unknown material '${p.material}'`,
        );
      }
      matIdx = resolved;
    }
    scene.addObject(primFromDef(p), matIdx);
  });

  const c = def.camera;
  assertTuple('camera.target', c.target);
  assertFinite('camera', c.distance, c.yawDeg, c.pitchDeg, c.fovYDeg);
  const camera = new Camera(Vec3.fromTuple(c.target), c.distance, c.yawDeg, c.pitchDeg, c.fovYDeg);

  return { scene, camera };
}
