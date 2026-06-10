import type { Prim, QuadPrim } from '../../math/intersect';
import { Vec3 } from '../../math/Vec3';
import type { PrimitiveDef } from './LevelTypes';

/**
 * Converts level-format primitive definitions into the runtime forms the
 * intersection library and ScenePacker consume (precomputed quad edge axes,
 * box yaw rotation).
 */

const DEG_TO_RAD = Math.PI / 180;

/**
 * Quad edge axes from normal + up hint:
 *   e1 = normalize(cross(up, normal)), e2 = cross(normal, e1)
 * giving a right-handed frame with cross(e1, e2) = normal.
 */
export function quadFromDef(def: Extract<PrimitiveDef, { kind: 'quad' }>): QuadPrim {
  const normal = Vec3.fromTuple(def.normal).normalize();
  const up = Vec3.fromTuple(def.up);
  const e1 = up.cross(normal).normalize();
  const e2 = normal.cross(e1);
  return {
    kind: 'quad',
    center: Vec3.fromTuple(def.center),
    e1,
    e2,
    normal,
    halfW: def.halfW,
    halfH: def.halfH,
  };
}

export function primFromDef(def: PrimitiveDef): Prim {
  switch (def.kind) {
    case 'plane':
      return { kind: 'plane', normal: Vec3.fromTuple(def.normal).normalize(), d: def.d };
    case 'quad':
      return quadFromDef(def);
    case 'sphere':
      return { kind: 'sphere', center: Vec3.fromTuple(def.center), radius: def.radius };
    case 'box': {
      const yaw = def.yawDeg * DEG_TO_RAD;
      return {
        kind: 'box',
        center: Vec3.fromTuple(def.center),
        half: Vec3.fromTuple(def.halfExtents),
        cosYaw: Math.cos(yaw),
        sinYaw: Math.sin(yaw),
      };
    }
  }
}
