/**
 * Single source of truth for engine tuning constants (CLAUDE.md rule).
 * WGSL-side values must be injected/derived from these — never re-typed as literals.
 */

/** Internal render resolution as a fraction of canvas resolution (PLAN.md §6.8). */
export const RENDER_SCALE_DEFAULT = 0.75;

/** Device pixel ratio cap (PLAN.md §6.8). */
export const MAX_DPR = 2;

/** Ping-pong accumulation texture format (PLAN.md §9). */
export const ACCUM_FORMAT: GPUTextureFormat = 'rgba16float';

/** Compute workgroup edge size; raytrace.wgsl uses @workgroup_size(8, 8). */
export const WORKGROUP_SIZE = 8;
