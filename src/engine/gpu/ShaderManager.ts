/**
 * Compiles WGSL modules and surfaces compiler diagnostics loudly.
 * Warnings are treated as errors (CLAUDE.md shader rules).
 */
export class ShaderManager {
  constructor(private readonly device: GPUDevice) {}

  async createModule(label: string, code: string): Promise<GPUShaderModule> {
    const module = this.device.createShaderModule({ label, code });
    const info = await module.getCompilationInfo();
    const problems = info.messages.filter((m) => m.type === 'error' || m.type === 'warning');
    if (problems.length > 0) {
      const report = problems
        .map((m) => `[${m.type}] ${label}:${m.lineNum}:${m.linePos} ${m.message}`)
        .join('\n');
      throw new Error(`WGSL compilation failed for '${label}':\n${report}`);
    }
    return module;
  }

  /**
   * WGSL has no #include — multi-file shaders are concatenated in declared
   * order (PLAN.md §9). M1 shaders are single-file; this seam is used from M2.
   */
  compose(...chunks: string[]): string {
    return chunks.join('\n');
  }
}
