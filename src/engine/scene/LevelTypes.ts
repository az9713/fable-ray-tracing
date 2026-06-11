/**
 * Level definition types (PLAN.md §11, minimal M2 subset).
 * Levels are TypeScript modules exporting a LevelDef; tuples keep defs
 * JSON-compatible (the shared test vectors reuse PrimitiveDef shapes).
 */

export type Vec3Tuple = [number, number, number];

/** Optional `material` references a MaterialDef id; defaults to material 0. */
interface WithMaterial {
  material?: string;
}

/** Gameplay roles (M5): mirrors reflect the beam, the receiver wins, beams
 *  are runtime-generated visuals. Anything unmarked absorbs. */
export interface WithGameplay {
  /** Marks this quad as a player mirror; requires a horizontal normal and up = [0,1,0].
   *  `yawDeg` carries the authored yaw exactly (avoids atan2 round-trip error);
   *  when omitted it is recovered from the normal. */
  mirror?: { id: string; rotatable: boolean; yawDeg?: number };
  /** Marks this primitive as the beam receiver (win target). */
  receiver?: boolean;
}

export type PrimitiveDef =
  | ({ kind: 'plane'; normal: Vec3Tuple; d: number } & WithMaterial)
  | ({
      kind: 'quad';
      center: Vec3Tuple;
      normal: Vec3Tuple;
      up: Vec3Tuple;
      halfW: number;
      halfH: number;
    } & WithMaterial &
      WithGameplay)
  | ({ kind: 'sphere'; center: Vec3Tuple; radius: number } & WithMaterial & WithGameplay)
  | ({ kind: 'box'; center: Vec3Tuple; halfExtents: Vec3Tuple; yawDeg: number } & WithMaterial)
  /** Visual beam segments only (PLAN.md §6.3); authored use is test vectors. */
  | ({ kind: 'capsule'; a: Vec3Tuple; b: Vec3Tuple; radius: number } & WithMaterial);

/** PLAN.md §10 material model: Lambert + emissive now, mirror params used from M4. */
export interface MaterialDef {
  id: string;
  albedo: Vec3Tuple;
  roughness: number;
  metallic: number;
  emissive: Vec3Tuple;
  emissiveStrength: number;
  /** F0-style reflectance scale for the M4 bounce loop. */
  reflectivity: number;
}

export type LightDef =
  | { kind: 'directional'; direction: Vec3Tuple; color: Vec3Tuple; intensity: number }
  | {
      kind: 'point';
      position: Vec3Tuple;
      color: Vec3Tuple;
      intensity: number;
      /** Physically inspired falloff 1 / (1 + k·d²) (PLAN.md §6.5). */
      falloffK: number;
      /** Emitter disc radius for M4 soft shadows; 0 = hard point light. */
      radius?: number;
    };

export interface CameraDef {
  target: Vec3Tuple;
  distance: number;
  yawDeg: number;
  pitchDeg: number;
  fovYDeg: number;
}

/** Beam source (M5). Direction is normalized at load. */
export interface EmitterDef {
  position: Vec3Tuple;
  direction: Vec3Tuple;
  /** Material id used for the generated beam capsules. */
  beamMaterial: string;
}

/** First-class mirror (PLAN.md §11): quad built from yaw (+ optional pitch
 *  for FIXED mirrors; rotatable mirrors are yaw-only per the decision log). */
export interface MirrorDef {
  id: string;
  center: Vec3Tuple;
  yawDeg: number;
  /** Tilt of the normal above the horizon; fixed mirrors only. */
  pitchDeg?: number;
  rotatable: boolean;
  halfW: number;
  halfH: number;
  material?: string;
}

/** Win target (PLAN.md §11): emissive ramps to `litEmissiveStrength` on win. */
export interface ReceiverDef {
  center: Vec3Tuple;
  radius: number;
  material?: string;
  litEmissiveStrength: number;
}

/** Door panel (PLAN.md §11): a quad that slides open along `slideAxis` on win. */
export interface DoorDef {
  center: Vec3Tuple;
  normal: Vec3Tuple;
  up: Vec3Tuple;
  halfW: number;
  halfH: number;
  slideAxis: 'x' | 'y';
  material?: string;
}

/** Gameplay tuning + the solvability contract (PLAN.md §11). */
export interface RulesDef {
  maxBeamBounces: number;
  winHoldMs: number;
  /** Mirror id → solving yawDeg; tests prove these angles win (sacred). */
  solutionHint: Record<string, number>;
}

/** Point light enabled by the win sequence (PLAN.md §7 light-flood). */
export interface WinLightDef {
  position: Vec3Tuple;
  color: Vec3Tuple;
  intensity: number;
  falloffK: number;
  radius?: number;
}

export interface LevelDef {
  name: string;
  camera: CameraDef;
  materials?: MaterialDef[];
  lights?: LightDef[];
  emitter?: EmitterDef;
  mirrors?: MirrorDef[];
  receiver?: ReceiverDef;
  door?: DoorDef;
  winLight?: WinLightDef;
  rules?: RulesDef;
  primitives: PrimitiveDef[];
}
