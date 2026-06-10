import type { Pipelines } from './PipelineManager';
import type { WebGPUDeviceManager } from './WebGPUDeviceManager';
import { ACCUM_FORMAT, RENDER_SCALE_DEFAULT, WORKGROUP_SIZE } from '../../math/constants';

/**
 * Frame orchestration (PLAN.md §9): upload frame uniforms, run the compute
 * pass into the ping-pong accumulation textures, blit the freshly written
 * texture to the swap chain. One encoder, one submit per frame. No per-frame
 * allocations (CLAUDE.md rule) — uniform scratch and bind groups are reused.
 */
export class Renderer {
  private readonly device: GPUDevice;
  private readonly uniformBuffer: GPUBuffer;
  private readonly uniformScratch = new ArrayBuffer(16);
  private readonly uniformF32: Float32Array;
  private readonly uniformU32: Uint32Array;
  private readonly sampler: GPUSampler;
  private readonly frameBindGroup: GPUBindGroup;
  private readonly emptySceneBindGroup: GPUBindGroup;

  private accumTextures: [GPUTexture, GPUTexture] | null = null;
  private accumBindGroups: [GPUBindGroup, GPUBindGroup] | null = null;
  private blitBindGroups: [GPUBindGroup, GPUBindGroup] | null = null;

  /** parity p: compute reads tex[p], writes tex[1-p]; blit samples tex[1-p]. */
  private parity = 0;
  private lastWritten = 0;
  private internalWidth = 0;
  private internalHeight = 0;
  private frameIndex = 0;

  readonly renderScale = RENDER_SCALE_DEFAULT;

  constructor(
    private readonly dm: WebGPUDeviceManager,
    private readonly pipelines: Pipelines,
  ) {
    this.device = dm.device;
    this.uniformF32 = new Float32Array(this.uniformScratch);
    this.uniformU32 = new Uint32Array(this.uniformScratch);
    this.uniformBuffer = this.device.createBuffer({
      label: 'frame-uniforms',
      size: this.uniformScratch.byteLength,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    this.sampler = this.device.createSampler({
      label: 'blit-sampler',
      magFilter: 'linear',
      minFilter: 'linear',
    });
    this.frameBindGroup = this.device.createBindGroup({
      label: 'frame-bg',
      layout: pipelines.frameBGL,
      entries: [{ binding: 0, resource: { buffer: this.uniformBuffer } }],
    });
    this.emptySceneBindGroup = this.device.createBindGroup({
      label: 'scene-bg-placeholder',
      layout: pipelines.sceneBGL,
      entries: [],
    });
  }

  get frameCount(): number {
    return this.frameIndex;
  }

  get internalResolution(): { width: number; height: number } {
    return { width: this.internalWidth, height: this.internalHeight };
  }

  /** Recreates internal render targets; called on boot and window resize. */
  setSize(canvasWidth: number, canvasHeight: number): void {
    const w = Math.max(1, Math.floor(canvasWidth * this.renderScale));
    const h = Math.max(1, Math.floor(canvasHeight * this.renderScale));
    if (w === this.internalWidth && h === this.internalHeight) return;
    this.internalWidth = w;
    this.internalHeight = h;
    this.createTargets();
  }

  private createTargets(): void {
    if (this.accumTextures) {
      for (const tex of this.accumTextures) tex.destroy();
    }
    const make = (label: string): GPUTexture =>
      this.device.createTexture({
        label,
        size: { width: this.internalWidth, height: this.internalHeight },
        format: ACCUM_FORMAT,
        usage:
          GPUTextureUsage.TEXTURE_BINDING |
          GPUTextureUsage.STORAGE_BINDING |
          GPUTextureUsage.COPY_SRC,
      });
    const texA = make('accum-a');
    const texB = make('accum-b');
    this.accumTextures = [texA, texB];
    const viewA = texA.createView({ label: 'accum-a-view' });
    const viewB = texB.createView({ label: 'accum-b-view' });

    this.accumBindGroups = [
      this.device.createBindGroup({
        label: 'accum-bg-parity0',
        layout: this.pipelines.accumBGL,
        entries: [
          { binding: 0, resource: viewA },
          { binding: 1, resource: viewB },
        ],
      }),
      this.device.createBindGroup({
        label: 'accum-bg-parity1',
        layout: this.pipelines.accumBGL,
        entries: [
          { binding: 0, resource: viewB },
          { binding: 1, resource: viewA },
        ],
      }),
    ];
    this.blitBindGroups = [
      this.device.createBindGroup({
        label: 'blit-bg-parity0',
        layout: this.pipelines.blitBGL,
        entries: [
          { binding: 0, resource: viewB },
          { binding: 1, resource: this.sampler },
        ],
      }),
      this.device.createBindGroup({
        label: 'blit-bg-parity1',
        layout: this.pipelines.blitBGL,
        entries: [
          { binding: 0, resource: viewA },
          { binding: 1, resource: this.sampler },
        ],
      }),
    ];
    this.parity = 0;
    this.lastWritten = 1;
  }

  renderFrame(): void {
    if (!this.accumBindGroups || !this.blitBindGroups) return;

    this.uniformF32[0] = this.internalWidth;
    this.uniformF32[1] = this.internalHeight;
    this.uniformU32[2] = this.frameIndex;
    this.uniformU32[3] = 0; // sampleCount — accumulation logic arrives at M4
    this.device.queue.writeBuffer(this.uniformBuffer, 0, this.uniformScratch);

    const encoder = this.device.createCommandEncoder({ label: 'frame-encoder' });

    const computePass = encoder.beginComputePass({ label: 'raytrace-pass' });
    computePass.setPipeline(this.pipelines.compute);
    computePass.setBindGroup(0, this.frameBindGroup);
    computePass.setBindGroup(1, this.emptySceneBindGroup);
    computePass.setBindGroup(2, this.accumBindGroups[this.parity]);
    computePass.dispatchWorkgroups(
      Math.ceil(this.internalWidth / WORKGROUP_SIZE),
      Math.ceil(this.internalHeight / WORKGROUP_SIZE),
    );
    computePass.end();

    const renderPass = encoder.beginRenderPass({
      label: 'blit-pass',
      colorAttachments: [
        {
          view: this.dm.context.getCurrentTexture().createView(),
          loadOp: 'clear',
          storeOp: 'store',
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
        },
      ],
    });
    renderPass.setPipeline(this.pipelines.blit);
    renderPass.setBindGroup(0, this.blitBindGroups[this.parity]);
    renderPass.draw(3);
    renderPass.end();

    this.device.queue.submit([encoder.finish()]);

    this.lastWritten = 1 - this.parity;
    this.parity = 1 - this.parity;
    this.frameIndex += 1;
  }

  /**
   * Selftest support (PLAN.md §14): copies the center texel of the most
   * recently written accumulation texture and reports whether it is non-black.
   * Dev-time only — never called in the per-frame path.
   */
  async readCenterPixelNonBlack(): Promise<boolean> {
    if (!this.accumTextures) return false;
    const tex = this.accumTextures[this.lastWritten];
    const x = Math.floor(this.internalWidth / 2);
    const y = Math.floor(this.internalHeight / 2);
    const staging = this.device.createBuffer({
      label: 'selftest-staging',
      size: 8, // one rgba16float texel
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    const encoder = this.device.createCommandEncoder({ label: 'selftest-readback' });
    encoder.copyTextureToBuffer(
      { texture: tex, origin: { x, y } },
      { buffer: staging },
      { width: 1, height: 1 },
    );
    this.device.queue.submit([encoder.finish()]);
    await staging.mapAsync(GPUMapMode.READ);
    const bytes = new Uint8Array(staging.getMappedRange());
    const nonBlack = bytes.some((b) => b !== 0);
    staging.unmap();
    staging.destroy();
    return nonBlack;
  }
}
