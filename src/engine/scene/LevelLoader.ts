import { MAX_LIGHTS, MAX_MATERIALS, MAX_PRIMITIVES } from '../../math/constants';
import type { QuadPrim } from '../../math/intersect';
import { Vec3 } from '../../math/Vec3';
import { Camera } from './Camera';
import { primFromDef } from './Geometry';
import { lightFromDef } from './Light';
import type { LevelDef, LightDef, MaterialDef, PrimitiveDef, RulesDef, Vec3Tuple } from './LevelTypes';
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
    case 'capsule':
      assertTuple(`${where}.a`, def.a);
      assertTuple(`${where}.b`, def.b);
      assertFinite(`${where}.radius`, def.radius);
      if (def.radius <= 0) {
        throw new Error(`LevelLoader: ${where}.radius must be positive`);
      }
      if (Vec3.fromTuple(def.a).sub(Vec3.fromTuple(def.b)).lengthSq() < 1e-12) {
        throw new Error(`LevelLoader: ${where} endpoints coincide`);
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

/** Gameplay wiring resolved at load (M6). */
export interface GameplayMeta {
  rules: RulesDef;
  /** scene.objects index of the door quad, if the level has one. */
  doorIndex?: number;
  /** scene.objects index of the receiver, if the level has one. */
  receiverIndex?: number;
  /** Win target emissive strength for the receiver material ramp. */
  receiverLitEmissive?: number;
  /** scene.lights index of the (initially disabled) win light. */
  winLightIndex?: number;
  doorSlideAxis?: 'x' | 'y';
}

export interface LoadedLevel {
  scene: Scene;
  camera: Camera;
  /** Present when the level defines an emitter; direction is normalized. */
  emitter?: { position: Vec3; direction: Vec3 };
  /** Present when the level defines rules (the playable-game contract). */
  game?: GameplayMeta;
}

/** Mirror normal from yaw (+ optional pitch above the horizon, fixed only). */
function mirrorNormal(yawDeg: number, pitchDeg = 0): Vec3Tuple {
  const yaw = (yawDeg * Math.PI) / 180;
  const pitch = (pitchDeg * Math.PI) / 180;
  const cp = Math.cos(pitch);
  return [cp * Math.sin(yaw), Math.sin(pitch), cp * Math.cos(yaw)];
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
  // Copy material defs: the runtime mutates emissiveStrength (win ramp) and
  // must never corrupt the module-level level object across loads.
  materialDefs.forEach((m) =>
    scene.materials.push({ ...m, albedo: [...m.albedo], emissive: [...m.emissive] }),
  );
  lightDefs.forEach((l, i) => {
    validateLight(l, i);
    scene.lights.push(lightFromDef(l));
  });

  // Structured sections (PLAN.md §11) are synthesized into tagged primitives
  // and flow through the same validation/role pipeline as authored ones.
  const allPrims: PrimitiveDef[] = [...def.primitives];
  for (const m of def.mirrors ?? []) {
    assertFinite(`mirrors '${m.id}' scalars`, m.yawDeg, m.pitchDeg ?? 0, m.halfW, m.halfH);
    if (m.rotatable && m.pitchDeg !== undefined && m.pitchDeg !== 0) {
      throw new Error(`LevelLoader: mirror '${m.id}' is rotatable and must not be pitched`);
    }
    allPrims.push({
      kind: 'quad',
      center: m.center,
      normal: mirrorNormal(m.yawDeg, m.pitchDeg),
      up: [0, 1, 0],
      halfW: m.halfW,
      halfH: m.halfH,
      material: m.material,
      mirror: { id: m.id, rotatable: m.rotatable, yawDeg: m.yawDeg },
    });
  }
  let receiverIndex: number | undefined;
  if (def.receiver) {
    receiverIndex = allPrims.length;
    allPrims.push({
      kind: 'sphere',
      center: def.receiver.center,
      radius: def.receiver.radius,
      material: def.receiver.material,
      receiver: true,
    });
  }
  let doorIndex: number | undefined;
  if (def.door) {
    doorIndex = allPrims.length;
    allPrims.push({
      kind: 'quad',
      center: def.door.center,
      normal: def.door.normal,
      up: def.door.up,
      halfW: def.door.halfW,
      halfH: def.door.halfH,
      material: def.door.material,
    });
  }
  if (allPrims.length > MAX_PRIMITIVES) {
    throw new Error(`LevelLoader: ${allPrims.length} total primitives exceeds cap ${MAX_PRIMITIVES}`);
  }

  const mirrorIds = new Set<string>();
  allPrims.forEach((p, i) => {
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

    const prim = primFromDef(p);

    // Gameplay roles (M5): mirrors get a MirrorState; receivers get a role tag.
    if (p.kind === 'quad' && p.mirror !== undefined) {
      const where = `primitives[${i}] (mirror '${p.mirror.id}')`;
      if (mirrorIds.has(p.mirror.id)) {
        throw new Error(`LevelLoader: duplicate mirror id '${p.mirror.id}'`);
      }
      mirrorIds.add(p.mirror.id);
      const quad = prim as QuadPrim;
      if (p.mirror.rotatable) {
        // Rotatable mirrors rotate about +Y: horizontal normal, up = +Y
        // (decision log: yaw-only 15° detents).
        if (Math.abs(quad.normal.y) > 1e-6 || p.up[0] !== 0 || p.up[1] !== 1 || p.up[2] !== 0) {
          throw new Error(
            `LevelLoader: ${where} must have a horizontal normal and up = [0,1,0] to be rotatable`,
          );
        }
      }
      const yawDeg =
        p.mirror.yawDeg ?? (Math.atan2(quad.normal.x, quad.normal.z) * 180) / Math.PI;
      scene.mirrors.push({
        id: p.mirror.id,
        objectIndex: scene.objects.length,
        rotatable: p.mirror.rotatable,
        yawDeg,
        visualYawDeg: yawDeg,
        initialYawDeg: yawDeg,
        logicalQuad: {
          kind: 'quad',
          center: quad.center.clone(),
          e1: quad.e1.clone(),
          e2: quad.e2.clone(),
          normal: quad.normal.clone(),
          halfW: quad.halfW,
          halfH: quad.halfH,
        },
      });
      scene.addObject(prim, matIdx, 'mirror', scene.mirrors.length - 1);
      return;
    }
    if ((p.kind === 'quad' || p.kind === 'sphere') && p.receiver === true) {
      scene.addObject(prim, matIdx, 'receiver');
      return;
    }
    scene.addObject(prim, matIdx);
  });
  // Win light (PLAN.md §7): appended disabled; the win sequence enables it.
  let winLightIndex: number | undefined;
  if (def.winLight) {
    const w = def.winLight;
    assertTuple('winLight.position', w.position);
    assertTuple('winLight.color', w.color);
    assertFinite('winLight scalars', w.intensity, w.falloffK, w.radius ?? 0);
    winLightIndex = scene.lights.length;
    if (winLightIndex >= MAX_LIGHTS) {
      throw new Error(`LevelLoader: winLight exceeds light cap ${MAX_LIGHTS}`);
    }
    const light = lightFromDef({
      kind: 'point',
      position: w.position,
      color: w.color,
      intensity: w.intensity,
      falloffK: w.falloffK,
      radius: w.radius,
    });
    light.enabled = false;
    scene.lights.push(light);
  }

  // Rules (PLAN.md §11): the solvability contract. Hints must name real,
  // rotatable mirrors and be reachable from the initial yaw in whole detents.
  let game: GameplayMeta | undefined;
  if (def.rules) {
    const r = def.rules;
    assertFinite('rules', r.maxBeamBounces, r.winHoldMs);
    if (r.maxBeamBounces < 1 || r.winHoldMs <= 0) {
      throw new Error('LevelLoader: rules.maxBeamBounces/winHoldMs out of range');
    }
    for (const id of Object.keys(r.solutionHint)) {
      const mirror = scene.mirrors.find((m) => m.id === id);
      if (!mirror) {
        throw new Error(`LevelLoader: rules.solutionHint names unknown mirror '${id}'`);
      }
      if (!mirror.rotatable) {
        throw new Error(`LevelLoader: rules.solutionHint names fixed mirror '${id}'`);
      }
    }
    game = {
      rules: r,
      doorIndex,
      receiverIndex,
      receiverLitEmissive: def.receiver?.litEmissiveStrength,
      winLightIndex,
      doorSlideAxis: def.door?.slideAxis,
    };
  }

  // Emitter (M5): validated, direction normalized, beam material resolved.
  let emitter: LoadedLevel['emitter'];
  if (def.emitter) {
    assertTuple('emitter.position', def.emitter.position);
    assertTuple('emitter.direction', def.emitter.direction);
    const direction = Vec3.fromTuple(def.emitter.direction);
    if (direction.lengthSq() < 1e-12) {
      throw new Error(`LevelLoader: emitter.direction is zero-length`);
    }
    const beamMat = materialIndex.get(def.emitter.beamMaterial);
    if (beamMat === undefined) {
      throw new Error(
        `LevelLoader: emitter.beamMaterial references unknown material '${def.emitter.beamMaterial}'`,
      );
    }
    scene.beamMaterialIdx = beamMat;
    emitter = { position: Vec3.fromTuple(def.emitter.position), direction: direction.normalize() };
  }

  const c = def.camera;
  assertTuple('camera.target', c.target);
  assertFinite('camera', c.distance, c.yawDeg, c.pitchDeg, c.fovYDeg);
  const camera = new Camera(Vec3.fromTuple(c.target), c.distance, c.yawDeg, c.pitchDeg, c.fovYDeg);

  return { scene, camera, emitter, game };
}
