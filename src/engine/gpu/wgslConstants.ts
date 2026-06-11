import {
  BLOOM_THRESHOLD,
  EPS,
  FLAG_ACCUMULATE,
  FLAG_DEBUG_NORMALS,
  FLAG_PERF_MODE,
  T_MAX,
} from '../../math/constants';

/**
 * Generates the WGSL constants preamble from the TypeScript constants module,
 * keeping one source of truth across CPU and GPU (CLAUDE.md rule, R6).
 * ShaderManager.compose() places this chunk first.
 */
export function wgslConstants(): string {
  return [
    '// Generated from src/math/constants.ts — do not edit by hand.',
    `const EPS: f32 = ${EPS};`,
    `const T_MAX: f32 = ${T_MAX};`,
    `const FLAG_DEBUG_NORMALS: u32 = ${FLAG_DEBUG_NORMALS}u;`,
    `const FLAG_ACCUMULATE: u32 = ${FLAG_ACCUMULATE}u;`,
    `const FLAG_PERF_MODE: u32 = ${FLAG_PERF_MODE}u;`,
    `const BLOOM_THRESHOLD: f32 = ${BLOOM_THRESHOLD};`,
    '',
  ].join('\n');
}
