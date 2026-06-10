import { MAX_PRIMITIVES, PRIM_STRIDE_BYTES } from '../../math/constants';
import { primFromDef } from '../scene/Geometry';
import type { PrimitiveDef } from '../scene/LevelTypes';
import { ScenePacker } from '../gpu/ScenePacker';
import { ShaderManager } from '../gpu/ShaderManager';
import { wgslConstants } from '../gpu/wgslConstants';
import intersectSrc from '../../shaders/intersect.wgsl?raw';
import paritySrc from '../../shaders/parity.wgsl?raw';
import vectorsJson from '../../../tests/vectors/intersections.json';

/**
 * Dev-only TS<->WGSL parity harness (PLAN.md §14, risk R6): runs the
 * PRODUCTION intersect.wgsl functions on the GPU against the shared test
 * vectors and compares results with the hand-computed expectations. The only
 * GPU readback in the project outside the selftest.
 */

interface VectorCase {
  name: string;
  prim: PrimitiveDef;
  ray: { origin: [number, number, number]; dir: [number, number, number] };
  expect: {
    hit: boolean;
    t?: number;
    point?: [number, number, number];
    normal?: [number, number, number];
  };
}

const TOLERANCE = 1e-4;

export interface ParityReport {
  passed: number;
  total: number;
  pass: boolean;
  lines: string[];
}

export async function runParityHarness(device: GPUDevice): Promise<ParityReport> {
  const cases = vectorsJson.cases as VectorCase[];
  if (cases.length > MAX_PRIMITIVES) {
    throw new Error(`ParityHarness: ${cases.length} cases exceeds primitive cap`);
  }

  // Pack each case's primitive through the production packer path.
  const packer = new ScenePacker();
  packer.packPrimitives(cases.map((c) => ({ prim: primFromDef(c.prim), materialIdx: 0 })));

  const primBuffer = device.createBuffer({
    label: 'parity-prims',
    size: MAX_PRIMITIVES * PRIM_STRIDE_BYTES,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(primBuffer, 0, packer.primBuffer);

  // Cases: ro vec4f + rd vec4f = 32 bytes each.
  const caseData = new Float32Array(cases.length * 8);
  cases.forEach((c, i) => {
    caseData.set(c.ray.origin, i * 8);
    caseData.set(c.ray.dir, i * 8 + 4);
  });
  const caseBuffer = device.createBuffer({
    label: 'parity-cases',
    size: caseData.byteLength,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(caseBuffer, 0, caseData);

  const infoBuffer = device.createBuffer({
    label: 'parity-info',
    size: 16,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(infoBuffer, 0, new Uint32Array([cases.length, 0, 0, 0]));

  const resultBytes = cases.length * 16;
  const resultBuffer = device.createBuffer({
    label: 'parity-results',
    size: resultBytes,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
  });
  const staging = device.createBuffer({
    label: 'parity-staging',
    size: resultBytes,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });

  const parityBGL = device.createBindGroupLayout({
    label: 'parity-bgl',
    entries: [
      { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
      { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
      { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
    ],
  });
  const primsBGL = device.createBindGroupLayout({
    label: 'parity-prims-bgl',
    entries: [
      { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
    ],
  });

  const shaders = new ShaderManager(device);
  const module = await shaders.createModule(
    'parity(composed)',
    shaders.compose(wgslConstants(), intersectSrc, paritySrc),
  );
  const pipeline = device.createComputePipeline({
    label: 'parity-pipeline',
    layout: device.createPipelineLayout({ bindGroupLayouts: [parityBGL, primsBGL] }),
    compute: { module, entryPoint: 'parity_main' },
  });

  const parityBG = device.createBindGroup({
    layout: parityBGL,
    entries: [
      { binding: 0, resource: { buffer: infoBuffer } },
      { binding: 1, resource: { buffer: caseBuffer } },
      { binding: 2, resource: { buffer: resultBuffer } },
    ],
  });
  const primsBG = device.createBindGroup({
    layout: primsBGL,
    entries: [{ binding: 0, resource: { buffer: primBuffer } }],
  });

  const encoder = device.createCommandEncoder({ label: 'parity-encoder' });
  const pass = encoder.beginComputePass();
  pass.setPipeline(pipeline);
  pass.setBindGroup(0, parityBG);
  pass.setBindGroup(1, primsBG);
  pass.dispatchWorkgroups(Math.ceil(cases.length / 64));
  pass.end();
  encoder.copyBufferToBuffer(resultBuffer, 0, staging, 0, resultBytes);
  device.queue.submit([encoder.finish()]);

  await staging.mapAsync(GPUMapMode.READ);
  const results = new Float32Array(staging.getMappedRange().slice(0));
  staging.unmap();
  for (const b of [primBuffer, caseBuffer, infoBuffer, resultBuffer, staging]) b.destroy();

  const lines: string[] = [];
  let passed = 0;
  cases.forEach((c, i) => {
    const t = results[i * 4];
    const n = [results[i * 4 + 1], results[i * 4 + 2], results[i * 4 + 3]];
    let ok: boolean;
    let detail = '';
    if (!c.expect.hit) {
      ok = t < 0;
      if (!ok) detail = `expected miss, got t=${t.toFixed(5)}`;
    } else {
      const expT = c.expect.t ?? 0;
      const expN = c.expect.normal ?? [0, 0, 0];
      const tOk = t >= 0 && Math.abs(t - expT) <= TOLERANCE;
      const nOk = expN.every((v, k) => Math.abs(n[k] - v) <= TOLERANCE);
      ok = tOk && nOk;
      if (!ok) {
        detail =
          t < 0
            ? 'expected hit, got miss'
            : `t=${t.toFixed(5)} (exp ${expT}), n=[${n.map((v) => v.toFixed(4)).join(', ')}]`;
      }
    }
    if (ok) passed++;
    lines.push(`${ok ? 'PASS' : 'FAIL'} ${c.name}${detail ? ' — ' + detail : ''}`);
  });

  return { passed, total: cases.length, pass: passed === cases.length, lines };
}
