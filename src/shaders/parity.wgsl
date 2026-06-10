// Dev-only TS<->WGSL parity harness (PLAN.md §14, risk R6).
// Composed AFTER intersect.wgsl; runs the PRODUCTION hit_primitive() against
// the shared test vectors. Case i tests primitive i in the prims buffer.
// Result encoding: t < 0 means miss.

struct ParityCase {
  ro: vec4f,
  rd: vec4f,
}

struct ParityResult {
  t: f32,
  nx: f32,
  ny: f32,
  nz: f32,
}

struct ParityInfo {
  case_count: u32,
  _pad0: u32,
  _pad1: u32,
  _pad2: u32,
}

@group(0) @binding(0) var<uniform> parity_info: ParityInfo;
@group(0) @binding(1) var<storage, read> cases: array<ParityCase>;
@group(0) @binding(2) var<storage, read_write> results: array<ParityResult>;

@compute @workgroup_size(64)
fn parity_main(@builtin(global_invocation_id) gid: vec3u) {
  let i = gid.x;
  if (i >= parity_info.case_count) {
    return;
  }
  let c = cases[i];
  let h = hit_primitive(i, c.ro.xyz, c.rd.xyz, EPS, T_MAX);
  if (h.hit) {
    results[i] = ParityResult(h.t, h.normal.x, h.normal.y, h.normal.z);
  } else {
    results[i] = ParityResult(-1.0, 0.0, 0.0, 0.0);
  }
}
