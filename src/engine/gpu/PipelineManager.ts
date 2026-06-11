import type { ShaderManager } from './ShaderManager';
import { ACCUM_FORMAT } from '../../math/constants';
import { wgslConstants } from './wgslConstants';
import randSrc from '../../shaders/rand.wgsl?raw';
import intersectSrc from '../../shaders/intersect.wgsl?raw';
import shadingSrc from '../../shaders/shading.wgsl?raw';
import raytraceSrc from '../../shaders/raytrace.wgsl?raw';
import bloomSrc from '../../shaders/bloom.wgsl?raw';
import blitSrc from '../../shaders/blit.wgsl?raw';

/**
 * Pipelines + explicit bind group layouts (PLAN.md §9 bind group table):
 *   group 0 — per-frame uniforms
 *   group 1 — scene storage buffers (placeholder/empty until Milestone 2)
 *   group 2 — accumulation ping-pong (sampled prev + storage next)
 * Explicit layouts (not 'auto') so the group numbering stays stable as the
 * shaders grow.
 */
export interface Pipelines {
  compute: GPUComputePipeline;
  blit: GPURenderPipeline;
  bloomBright: GPUComputePipeline;
  bloomBlurH: GPUComputePipeline;
  bloomBlurV: GPUComputePipeline;
  frameBGL: GPUBindGroupLayout;
  sceneBGL: GPUBindGroupLayout;
  accumBGL: GPUBindGroupLayout;
  blitBGL: GPUBindGroupLayout;
  bloomBGL: GPUBindGroupLayout;
}

export class PipelineManager {
  async build(
    device: GPUDevice,
    shaders: ShaderManager,
    canvasFormat: GPUTextureFormat,
  ): Promise<Pipelines> {
    const frameBGL = device.createBindGroupLayout({
      label: 'frame-bgl',
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
      ],
    });

    const sceneBGL = device.createBindGroupLayout({
      label: 'scene-bgl',
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
        { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
        { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
      ],
    });

    const accumBGL = device.createBindGroupLayout({
      label: 'accum-bgl',
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, texture: { sampleType: 'float' } },
        {
          binding: 1,
          visibility: GPUShaderStage.COMPUTE,
          storageTexture: { access: 'write-only', format: ACCUM_FORMAT },
        },
      ],
    });

    const blitBGL = device.createBindGroupLayout({
      label: 'blit-bgl',
      entries: [
        { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
      ],
    });

    // Bloom passes share one shape: sampled source + storage destination.
    const bloomBGL = device.createBindGroupLayout({
      label: 'bloom-bgl',
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, texture: { sampleType: 'float' } },
        {
          binding: 1,
          visibility: GPUShaderStage.COMPUTE,
          storageTexture: { access: 'write-only', format: ACCUM_FORMAT },
        },
      ],
    });

    // WGSL has no #include: constants (generated from TS) + rand + intersect
    // + shading + raytrace are concatenated in declared order (PLAN.md §9).
    const raytraceModule = await shaders.createModule(
      'raytrace(composed)',
      shaders.compose(wgslConstants(), randSrc, intersectSrc, shadingSrc, raytraceSrc),
    );
    const compute = device.createComputePipeline({
      label: 'raytrace-pipeline',
      layout: device.createPipelineLayout({
        label: 'raytrace-layout',
        bindGroupLayouts: [frameBGL, sceneBGL, accumBGL],
      }),
      compute: { module: raytraceModule, entryPoint: 'main' },
    });

    const bloomModule = await shaders.createModule(
      'bloom(composed)',
      shaders.compose(wgslConstants(), bloomSrc),
    );
    const bloomLayout = device.createPipelineLayout({
      label: 'bloom-layout',
      bindGroupLayouts: [bloomBGL],
    });
    const bloomPipeline = (entryPoint: string): GPUComputePipeline =>
      device.createComputePipeline({
        label: `bloom-${entryPoint}`,
        layout: bloomLayout,
        compute: { module: bloomModule, entryPoint },
      });
    const bloomBright = bloomPipeline('bright_pass');
    const bloomBlurH = bloomPipeline('blur_h');
    const bloomBlurV = bloomPipeline('blur_v');

    const blitModule = await shaders.createModule('blit.wgsl', blitSrc);
    const blit = device.createRenderPipeline({
      label: 'blit-pipeline',
      layout: device.createPipelineLayout({
        label: 'blit-layout',
        bindGroupLayouts: [blitBGL],
      }),
      vertex: { module: blitModule, entryPoint: 'vs' },
      fragment: { module: blitModule, entryPoint: 'fs', targets: [{ format: canvasFormat }] },
      primitive: { topology: 'triangle-list' },
    });

    return {
      compute,
      blit,
      bloomBright,
      bloomBlurH,
      bloomBlurV,
      frameBGL,
      sceneBGL,
      accumBGL,
      blitBGL,
      bloomBGL,
    };
  }
}
