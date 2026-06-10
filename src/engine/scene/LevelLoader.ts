import { MAX_PRIMITIVES } from '../../math/constants';
import { Vec3 } from '../../math/Vec3';
import { Camera } from './Camera';
import { primFromDef } from './Geometry';
import type { LevelDef, PrimitiveDef, Vec3Tuple } from './LevelTypes';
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

  const scene = new Scene();
  def.primitives.forEach((p, i) => {
    validatePrimitive(p, i);
    scene.addPrimitive(primFromDef(p));
  });

  const c = def.camera;
  assertTuple('camera.target', c.target);
  assertFinite('camera', c.distance, c.yawDeg, c.pitchDeg, c.fovYDeg);
  const camera = new Camera(Vec3.fromTuple(c.target), c.distance, c.yawDeg, c.pitchDeg, c.fovYDeg);

  return { scene, camera };
}
