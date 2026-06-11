import type { Pipelines } from './PipelineManager';
import type { WebGPUDeviceManager } from './WebGPUDeviceManager';
import { ScenePacker } from './ScenePacker';
import type { Camera } from '../scene/Camera';
import type { Scene } from '../scene/Scene';
import {
  ACCUM_FORMAT,
  BLOOM_SCALE_DIV,
  BLOOM_STRENGTH,
  FLAG_ACCUMULATE,
  FLAG_DEBUG_NORMALS,
  FLAG_PERF_MODE,
  FRAME_UNIFORMS_BYTES,
  LIGHT_STRIDE_BYTES,
  MAT_STRIDE_BYTES,
  MAX_BOUNCES_DEFAULT,
  MAX_LIGHTS,
  MAX_MATERIALS,
  MAX_PRIMITIVES,
  PERF_MAX_BOUNCES,
  PERF_RENDER_SCALE,
  PRIM_STRIDE_BYTES,
  RENDER_SCALE_DEFAULT,
  SAMPLE_CAP,
  WORKGROUP_SIZE,
} from '../../math/constants';

/**
 * Frame orchestration (PLAN.md §9): upload dirty scene + frame uniforms, run
 * the compute pass into the ping-pong accumulation textures, blit the freshly
 * written texture to the swap chain. One encoder, one submit per frame. No
 * per-frame allocations in steady state (CLAUDE.md rule).
 *
 * FrameUniforms layout (96 B, mirrored by raytrace.wgsl):
 *   f32[0..2] camPos      f32[3]  pad
 *   f32[4..6] camFwd      f32[7]  tanHalfFov
 *   f32[8..10] camRight   f32[11] aspect
 *   f32[12..14] camUp     f32[15] pad
 *   f32[16..17] resolution  u32[18] frameIndex  u32[19] sampleCount
 *   u32[20] maxBounces   u32[21] primCount   u32[22] lightCount   u32[23] flags
 */
export class Renderer {
  private readonly device: GPUDevice;
  private readonly uniformBuffer: GPUBuffer;
  private readonly uniformScratch = new ArrayBuffer(FRAME_UNIFORMS_BYTES);
  private readonly uniformF32: Float32Array;
  private readonly uniformU32: Uint32Array;
  private readonly sampler: GPUSampler;
  private readonly frameBindGroup: GPUBindGroup;
  private readonly primBuffer: GPUBuffer;
  private readonly materialBuffer: GPUBuffer;
  private readonly lightBuffer: GPUBuffer;
  private readonly blitUniformBuffer: GPUBuffer;
  private readonly blitScratch = new Float32Array(4);
  private readonly sceneBindGroup: GPUBindGroup;
  private readonly packer = new ScenePacker();

  private accumTextures: [GPUTexture, GPUTexture] | null = null;
  private accumBindGroups: [GPUBindGroup, GPUBindGroup] | null = null;
  private blitBindGroups: [GPUBindGroup, GPUBindGroup] | null = null;
  private bloomTextures: [GPUTexture, GPUTexture] | null = null;
  /** Per accum parity: bright-pass reads the freshly written accum texture. */
  private bloomBrightBindGroups: [GPUBindGroup, GPUBindGroup] | null = null;
  private bloomBlurHBindGroup: GPUBindGroup | null = null;
  private bloomBlurVBindGroup: GPUBindGroup | null = null;
  private bloomWidth = 0;
  private bloomHeight = 0;

  /** parity p: compute reads tex[p], writes tex[1-p]; blit samples tex[1-p]. */
  private parity = 0;
  private lastWritten = 0;
  private internalWidth = 0;
  private internalHeight = 0;
  private frameIndex = 0;
  private uploadedSceneVersion = -1;
  private lastCameraVersion = -1;
  /** Samples accumulated in the current convergence run (PLAN.md §6.6). */
  private samples = 0;

  private scale = RENDER_SCALE_DEFAULT;
  private canvasWidth = 0;
  private canvasHeight = 0;
  private perfMode = false;

  /** Tonemap exposure (linear multiplier ahead of Reinhard). */
  exposure = 1.0;
  /** Bloom toggle (B); perf mode force-disables the chain (§6.8 ladder ③). */
  bloomEnabled = true;
  /** Debug view: render world-space normals instead of shading (R2). */
  debugNormals = false;
  /** Reflection bounce cap; performance mode lowers this (PLAN.md §6.8). */
  maxBounces = MAX_BOUNCES_DEFAULT;

  constructor(
    private readonly dm: WebGPUDeviceManager,
    private readonly pipelines: Pipelines,
  ) {
    this.device = dm.device;
    this.uniformF32 = new Float32Array(this.uniformScratch);
    this.uniformU32 = new Uint32Array(this.uniformScratch);
    this.uniformBuffer = this.device.createBuffer({
      label: 'frame-uniforms',
      size: FRAME_UNIFORMS_BYTES,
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
    this.primBuffer = this.device.createBuffer({
      label: 'scene-primitives',
      size: MAX_PRIMITIVES * PRIM_STRIDE_BYTES,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    this.materialBuffer = this.device.createBuffer({
      label: 'scene-materials',
      size: MAX_MATERIALS * MAT_STRIDE_BYTES,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    this.lightBuffer = this.device.createBuffer({
      label: 'scene-lights',
      size: MAX_LIGHTS * LIGHT_STRIDE_BYTES,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    this.blitUniformBuffer = this.device.createBuffer({
      label: 'blit-uniforms',
      size: 16,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    this.sceneBindGroup = this.device.createBindGroup({
      label: 'scene-bg',
      layout: pipelines.sceneBGL,
      entries: [
        { binding: 0, resource: { buffer: this.primBuffer } },
        { binding: 1, resource: { buffer: this.materialBuffer } },
        { binding: 2, resource: { buffer: this.lightBuffer } },
      ],
    });
  }

  get frameCount(): number {
    return this.frameIndex;
  }

  get sampleCount(): number {
    return this.samples;
  }

  /** True when accumulation is converged and the GPU is idle (§6.8). */
  get accumulationPaused(): boolean {
    return this.samples >= SAMPLE_CAP;
  }

  get internalResolution(): { width: number; height: number } {
    return { width: this.internalWidth, height: this.internalHeight };
  }

  get renderScale(): number {
    return this.scale;
  }

  get performanceMode(): boolean {
    return this.perfMode;
  }

  /**
   * Performance mode (PLAN.md §6.8): scale 0.5, 2 bounces, 1 shadow ray,
   * no roughness jitter. Off restores the standard knobs.
   */
  setPerformanceMode(on: boolean): void {
    if (on === this.perfMode) return;
    this.perfMode = on;
    this.maxBounces = on ? PERF_MAX_BOUNCES : MAX_BOUNCES_DEFAULT;
    this.setRenderScale(on ? PERF_RENDER_SCALE : RENDER_SCALE_DEFAULT);
  }

  /** Toggle bloom; restarts accumulation so the change shows while paused. */
  setBloomEnabled(on: boolean): void {
    if (on === this.bloomEnabled) return;
    this.bloomEnabled = on;
    this.samples = 0;
  }

  /** The #1 knob (§6.8): cost is linear in pixel count. Recreates targets. */
  setRenderScale(scale: number): void {
    this.scale = scale;
    if (this.canvasWidth > 0) this.setSize(this.canvasWidth, this.canvasHeight);
  }

  /** Recreates internal render targets; called on boot, resize, scale change. */
  setSize(canvasWidth: number, canvasHeight: number): void {
    this.canvasWidth = canvasWidth;
    this.canvasHeight = canvasHeight;
    const w = Math.max(1, Math.floor(canvasWidth * this.scale));
    const h = Math.max(1, Math.floor(canvasHeight * this.scale));
    if (w === this.internalWidth && h === this.internalHeight) return;
    this.internalWidth = w;
    this.internalHeight = h;
    this.createTargets();
  }

  private createTargets(): void {
    if (this.accumTextures) {
      for (const tex of this.accumTextures) tex.destroy();
    }
    if (this.bloomTextures) {
      for (const tex of this.bloomTextures) tex.destroy();
    }
    const make = (label: string, w = this.internalWidth, h = this.internalHeight): GPUTexture =>
      this.device.createTexture({
        label,
        size: { width: w, height: h },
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

    // Quarter-res bloom chain targets (PLAN.md §9, M8).
    this.bloomWidth = Math.max(1, Math.floor(this.internalWidth / BLOOM_SCALE_DIV));
    this.bloomHeight = Math.max(1, Math.floor(this.internalHeight / BLOOM_SCALE_DIV));
    const bloomA = make('bloom-a', this.bloomWidth, this.bloomHeight);
    const bloomB = make('bloom-b', this.bloomWidth, this.bloomHeight);
    this.bloomTextures = [bloomA, bloomB];
    const bloomViewA = bloomA.createView({ label: 'bloom-a-view' });
    const bloomViewB = bloomB.createView({ label: 'bloom-b-view' });
    const bloomBG = (label: string, src: GPUTextureView, dst: GPUTextureView): GPUBindGroup =>
      this.device.createBindGroup({
        label,
        layout: this.pipelines.bloomBGL,
        entries: [
          { binding: 0, resource: src },
          { binding: 1, resource: dst },
        ],
      });
    // Bright-pass source = the accum texture written this frame (per parity).
    this.bloomBrightBindGroups = [
      bloomBG('bloom-bright-parity0', viewB, bloomViewA),
      bloomBG('bloom-bright-parity1', viewA, bloomViewA),
    ];
    this.bloomBlurHBindGroup = bloomBG('bloom-blur-h', bloomViewA, bloomViewB);
    this.bloomBlurVBindGroup = bloomBG('bloom-blur-v', bloomViewB, bloomViewA);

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
          { binding: 2, resource: { buffer: this.blitUniformBuffer } },
          { binding: 3, resource: bloomViewA },
        ],
      }),
      this.device.createBindGroup({
        label: 'blit-bg-parity1',
        layout: this.pipelines.blitBGL,
        entries: [
          { binding: 0, resource: viewA },
          { binding: 1, resource: this.sampler },
          { binding: 2, resource: { buffer: this.blitUniformBuffer } },
          { binding: 3, resource: bloomViewA },
        ],
      }),
    ];
    this.parity = 0;
    this.lastWritten = 1;
    this.samples = 0;
  }

  renderFrame(camera: Camera, scene: Scene): void {
    if (!this.accumBindGroups || !this.blitBindGroups) return;

    // Any change resets accumulation (PLAN.md §6.6: reset on camera/scene dirty).
    const sceneDirty = scene.version !== this.uploadedSceneVersion;
    const cameraDirty = camera.version !== this.lastCameraVersion;
    if (sceneDirty || cameraDirty) {
      this.samples = 0;
      this.lastCameraVersion = camera.version;
    }

    // Converged and nothing changed: skip the frame entirely — the canvas
    // retains its last presented image and the GPU idles (PLAN.md §6.8).
    if (this.samples >= SAMPLE_CAP) {
      return;
    }

    // Upload scene data only when it changed (PLAN.md §10 dirty model).
    if (sceneDirty) {
      this.packer.packPrimitives(scene.objects);
      this.packer.packMaterials(scene.materials);
      this.packer.packLights(scene.lights);
      if (this.packer.usedPrimBytes > 0) {
        this.device.queue.writeBuffer(this.primBuffer, 0, this.packer.primBuffer, 0, this.packer.usedPrimBytes);
      }
      if (this.packer.usedMaterialBytes > 0) {
        this.device.queue.writeBuffer(this.materialBuffer, 0, this.packer.materialBuffer, 0, this.packer.usedMaterialBytes);
      }
      if (this.packer.usedLightBytes > 0) {
        this.device.queue.writeBuffer(this.lightBuffer, 0, this.packer.lightBuffer, 0, this.packer.usedLightBytes);
      }
      this.uploadedSceneVersion = scene.version;
    }

    const { position, forward, right, up } = camera.basis();
    const f32 = this.uniformF32;
    const u32 = this.uniformU32;
    f32[0] = position.x;
    f32[1] = position.y;
    f32[2] = position.z;
    f32[4] = forward.x;
    f32[5] = forward.y;
    f32[6] = forward.z;
    f32[7] = camera.tanHalfFov;
    f32[8] = right.x;
    f32[9] = right.y;
    f32[10] = right.z;
    f32[11] = this.internalWidth / this.internalHeight;
    f32[12] = up.x;
    f32[13] = up.y;
    f32[14] = up.z;
    f32[16] = this.internalWidth;
    f32[17] = this.internalHeight;
    u32[18] = this.frameIndex;
    u32[19] = this.samples;
    u32[20] = this.maxBounces;
    u32[21] = this.packer.primCount;
    u32[22] = this.packer.lightCount;
    let flags = this.debugNormals ? FLAG_DEBUG_NORMALS : 0;
    if (this.samples > 0) flags |= FLAG_ACCUMULATE; // sample 0 stays centered/unjittered
    if (this.perfMode) flags |= FLAG_PERF_MODE;
    u32[23] = flags;
    this.device.queue.writeBuffer(this.uniformBuffer, 0, this.uniformScratch);

    // Bloom is skipped entirely when off or in perf mode (§6.8 ladder ③);
    // strength 0 also zeroes the (stale) bloom texture in the composite.
    const bloomActive = this.bloomEnabled && !this.perfMode;
    this.blitScratch[0] = this.exposure;
    this.blitScratch[1] = bloomActive ? BLOOM_STRENGTH : 0;
    this.device.queue.writeBuffer(this.blitUniformBuffer, 0, this.blitScratch);

    const encoder = this.device.createCommandEncoder({ label: 'frame-encoder' });

    const computePass = encoder.beginComputePass({ label: 'raytrace-pass' });
    computePass.setPipeline(this.pipelines.compute);
    computePass.setBindGroup(0, this.frameBindGroup);
    computePass.setBindGroup(1, this.sceneBindGroup);
    computePass.setBindGroup(2, this.accumBindGroups[this.parity]);
    computePass.dispatchWorkgroups(
      Math.ceil(this.internalWidth / WORKGROUP_SIZE),
      Math.ceil(this.internalHeight / WORKGROUP_SIZE),
    );
    computePass.end();

    if (bloomActive && this.bloomBrightBindGroups) {
      const gx = Math.ceil(this.bloomWidth / WORKGROUP_SIZE);
      const gy = Math.ceil(this.bloomHeight / WORKGROUP_SIZE);
      const bloomPass = encoder.beginComputePass({ label: 'bloom-chain' });
      bloomPass.setPipeline(this.pipelines.bloomBright);
      bloomPass.setBindGroup(0, this.bloomBrightBindGroups[this.parity]);
      bloomPass.dispatchWorkgroups(gx, gy);
      bloomPass.setPipeline(this.pipelines.bloomBlurH);
      bloomPass.setBindGroup(0, this.bloomBlurHBindGroup as GPUBindGroup);
      bloomPass.dispatchWorkgroups(gx, gy);
      bloomPass.setPipeline(this.pipelines.bloomBlurV);
      bloomPass.setBindGroup(0, this.bloomBlurVBindGroup as GPUBindGroup);
      bloomPass.dispatchWorkgroups(gx, gy);
      bloomPass.end();
    }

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
    this.samples += 1;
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
