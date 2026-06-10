/** Thrown when WebGPU is missing or initialization fails in an expected way. */
export class WebGPUUnavailableError extends Error {}

/**
 * Owns adapter/device acquisition, capability checks, canvas configuration,
 * and device-loss handling (PLAN.md §9 initialization sequence).
 */
export class WebGPUDeviceManager {
  private constructor(
    readonly adapter: GPUAdapter,
    readonly device: GPUDevice,
    readonly context: GPUCanvasContext,
    readonly format: GPUTextureFormat,
    readonly adapterName: string,
    readonly hasTimestampQuery: boolean,
  ) {}

  static async create(
    canvas: HTMLCanvasElement,
    onDeviceLost: (info: GPUDeviceLostInfo) => void,
  ): Promise<WebGPUDeviceManager> {
    if (!('gpu' in navigator) || !navigator.gpu) {
      throw new WebGPUUnavailableError('navigator.gpu is not available in this browser.');
    }

    // Note: powerPreference is deliberately NOT passed. Chrome on Windows
    // ignores it and logs a console warning (crbug.com/369219127); adapter
    // selection there follows Windows Settings > Display > Graphics. The
    // debug overlay surfaces the adapter name so a wrong-GPU run is visible.
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) {
      throw new WebGPUUnavailableError('WebGPU is present but no adapter was returned.');
    }

    const hasTimestampQuery = adapter.features.has('timestamp-query');
    const requiredFeatures: GPUFeatureName[] = hasTimestampQuery ? ['timestamp-query'] : [];
    const device = await adapter.requestDevice({
      label: 'mirrorforge-device',
      requiredFeatures,
    });
    void device.lost.then(onDeviceLost);

    const context = canvas.getContext('webgpu');
    if (!context) {
      throw new WebGPUUnavailableError('Failed to acquire a webgpu canvas context.');
    }

    const format = navigator.gpu.getPreferredCanvasFormat();
    context.configure({ device, format, alphaMode: 'opaque' });

    const info = adapter.info;
    const adapterName =
      [info.vendor, info.architecture, info.device, info.description]
        .filter((part) => part && part.length > 0)
        .join(' · ') || 'unknown adapter';

    return new WebGPUDeviceManager(adapter, device, context, format, adapterName, hasTimestampQuery);
  }
}
