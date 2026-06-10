/**
 * Level definition types (PLAN.md §11, minimal M2 subset).
 * Levels are TypeScript modules exporting a LevelDef; tuples keep defs
 * JSON-compatible (the shared test vectors reuse PrimitiveDef shapes).
 */

export type Vec3Tuple = [number, number, number];

export type PrimitiveDef =
  | { kind: 'plane'; normal: Vec3Tuple; d: number }
  | {
      kind: 'quad';
      center: Vec3Tuple;
      normal: Vec3Tuple;
      up: Vec3Tuple;
      halfW: number;
      halfH: number;
    }
  | { kind: 'sphere'; center: Vec3Tuple; radius: number }
  | { kind: 'box'; center: Vec3Tuple; halfExtents: Vec3Tuple; yawDeg: number };

export interface CameraDef {
  target: Vec3Tuple;
  distance: number;
  yawDeg: number;
  pitchDeg: number;
  fovYDeg: number;
}

export interface LevelDef {
  name: string;
  camera: CameraDef;
  primitives: PrimitiveDef[];
}
