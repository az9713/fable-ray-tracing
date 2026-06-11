/**
 * Single source of truth for engine tuning constants (CLAUDE.md rule).
 * WGSL-side values are injected from these via wgslConstants() — never
 * re-typed as literals in shader code.
 */

/** Internal render resolution as a fraction of canvas resolution (PLAN.md §6.8). */
export const RENDER_SCALE_DEFAULT = 0.75;

/** Device pixel ratio cap (PLAN.md §6.8). */
export const MAX_DPR = 2;

/** Ping-pong accumulation texture format (PLAN.md §9). */
export const ACCUM_FORMAT: GPUTextureFormat = 'rgba16float';

/** Compute workgroup edge size; raytrace.wgsl uses @workgroup_size(8, 8). */
export const WORKGROUP_SIZE = 8;

/**
 * Ray epsilon (PLAN.md §6.3): minimum hit distance, and the offset applied
 * along the normal when spawning bounce rays, preventing self-intersection.
 * MUST be identical in TS and WGSL — R6 mitigation.
 */
export const EPS = 1e-3;

/** Default maximum ray distance (PLAN.md §6.3). */
export const T_MAX = 100;

/** Hard primitive ceiling — fixed-size GPU buffer (PLAN.md §6.8). */
export const MAX_PRIMITIVES = 64;

/** Primitive kind tags, shared by ScenePacker (TS) and intersect.wgsl (GPU). */
export const PRIM_KIND = {
  plane: 0,
  quad: 1,
  sphere: 2,
  box: 3,
  capsule: 4,
} as const;
export type PrimKindName = keyof typeof PRIM_KIND;

/** GPU Primitive struct layout (PLAN.md §10): 16 B header + 3 × vec4f. */
export const PRIM_STRIDE_FLOATS = 16;
export const PRIM_STRIDE_BYTES = PRIM_STRIDE_FLOATS * 4;

/** Material table cap and GPU stride (3 × vec4f, PLAN.md §10). */
export const MAX_MATERIALS = 16;
export const MAT_STRIDE_FLOATS = 12;
export const MAT_STRIDE_BYTES = MAT_STRIDE_FLOATS * 4;

/** Light cap and GPU stride (3 × vec4f, PLAN.md §9). */
export const MAX_LIGHTS = 8;
export const LIGHT_STRIDE_FLOATS = 12;
export const LIGHT_STRIDE_BYTES = LIGHT_STRIDE_FLOATS * 4;

/** FrameUniforms flag bits (injected into WGSL via wgslConstants()). */
export const FLAG_DEBUG_NORMALS = 1;
export const FLAG_ACCUMULATE = 2;
/** Perf mode (§6.8): 1 shadow ray, no roughness jitter. */
export const FLAG_PERF_MODE = 4;

/** Default reflection bounce cap for the visual tracer (PLAN.md §6.4). */
export const MAX_BOUNCES_DEFAULT = 3;

/** Gameplay beam bounce cap (PLAN.md §6.4) — cheap on CPU, generous for design. */
export const MAX_BEAM_BOUNCES = 8;

/** Visual radius of beam capsules (world units). */
export const BEAM_RADIUS = 0.05;

/** Beam capsule cap (PLAN.md §6.8): maxBeamBounces + 1 segments fits inside. */
export const MAX_BEAM_CAPSULES = 16;

/** Mirror rotation step (decision log: yaw-only, 15° detents). */
export const MIRROR_DETENT_DEG = 15;

/** Exponential lerp rate for mirror visual yaw (1/s); higher = snappier. */
export const MIRROR_LERP_RATE = 14;

/** Visual yaw snaps to logical yaw below this delta (degrees). */
export const MIRROR_SNAP_EPS_DEG = 0.05;

/** Win debounce (PLAN.md §7): beam must hold the receiver this long. */
export const WIN_HOLD_MS_DEFAULT = 200;

/** Receiver core emissive ramp duration on win (PLAN.md §7). */
export const RECEIVER_RAMP_MS = 600;

/** Door slide duration on win (PLAN.md §7). */
export const DOOR_SLIDE_MS = 1200;

/** Door slides its full width plus this margin (world units). */
export const DOOR_SLIDE_EXTRA = 0.2;

/** Slow cinematic auto-orbit during the win state (deg/s, PLAN.md §7). */
export const AUTO_ORBIT_DEG_PER_S = 5;

/** Performance mode knobs (PLAN.md §6.8: scale 0.5, 2 bounces, 1 shadow ray). */
export const PERF_RENDER_SCALE = 0.5;
export const PERF_MAX_BOUNCES = 2;

/** FPS watchdog (§6.8): below this rolling average for this long ⇒ suggest. */
export const WATCHDOG_FPS_THRESHOLD = 50;
export const WATCHDOG_WINDOW_MS = 3000;

/** PerformanceMonitor rolling window size (frames). */
export const PERF_WINDOW_FRAMES = 60;

/** Bloom (PLAN.md §9, M8): quarter-res chain, HDR threshold, composite gain. */
export const BLOOM_SCALE_DIV = 4;
export const BLOOM_THRESHOLD = 1.0;
export const BLOOM_STRENGTH = 0.85;

/** Near-miss feedback (PLAN.md §7): receiver flickers when the beam dies this close. */
export const NEAR_MISS_DISTANCE = 1.0;

/** Absorbed-beam hot spot: a stubby emissive capsule at the death point (§7). */
export const HOTSPOT_RADIUS = 0.1;
export const HOTSPOT_LENGTH = 0.02;

/** Accumulation stops (and the GPU idles) after this many samples (§6.6). */
export const SAMPLE_CAP = 256;

/** FrameUniforms size in bytes (PLAN.md §9): 4 × vec4 camera + 2 × 16 B. */
export const FRAME_UNIFORMS_BYTES = 96;
