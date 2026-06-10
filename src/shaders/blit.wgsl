// Fullscreen-triangle blit: samples the most recently written accumulation
// texture (linear HDR), applies exposure + Reinhard tonemap + gamma 2.2, and
// presents. No vertex buffer — positions derive from vertex_index. Bloom
// composite arrives in Milestone 8.

struct VsOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
}

@vertex
fn vs(@builtin(vertex_index) vi: u32) -> VsOut {
  // (0,0), (2,0), (0,2) -> one triangle covering the whole screen.
  let corner = vec2f(f32((vi << 1u) & 2u), f32(vi & 2u));
  var o: VsOut;
  o.pos = vec4f(corner * 2.0 - 1.0, 0.0, 1.0);
  // Clip space is y-up, texture space is y-down.
  o.uv = vec2f(corner.x, 1.0 - corner.y);
  return o;
}

struct BlitUniforms {
  exposure: f32,
  _pad0: f32,
  _pad1: f32,
  _pad2: f32,
}

@group(0) @binding(0) var src_tex: texture_2d<f32>;
@group(0) @binding(1) var src_samp: sampler;
@group(0) @binding(2) var<uniform> blit_u: BlitUniforms;

@fragment
fn fs(v: VsOut) -> @location(0) vec4f {
  let hdr = textureSample(src_tex, src_samp, v.uv).rgb * blit_u.exposure;
  let mapped = hdr / (vec3f(1.0) + hdr); // Reinhard
  let srgb = pow(mapped, vec3f(1.0 / 2.2));
  return vec4f(srgb, 1.0);
}
