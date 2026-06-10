import { EPS, T_MAX } from '../../math/constants';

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
    '',
  ].join('\n');
}
