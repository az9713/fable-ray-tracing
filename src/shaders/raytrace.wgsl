// Milestone 1 stub: animated UV gradient.
// Proves the full compute -> storage texture -> blit -> present path, the
// uniform upload path, and the ping-pong accumulation bindings that the real
// ray tracer (Milestone 2+) will reuse unchanged.

struct FrameUniforms {
  resolution: vec2f,
  frame_index: u32,
  sample_count: u32,
}

@group(0) @binding(0) var<uniform> frame: FrameUniforms;
// group(1) is the scene bind group (empty placeholder until Milestone 2).
@group(2) @binding(0) var accum_prev: texture_2d<f32>;
@group(2) @binding(1) var accum_next: texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  let dims = textureDimensions(accum_next);
  if (gid.x >= dims.x || gid.y >= dims.y) {
    return;
  }

  let uv = (vec2f(gid.xy) + vec2f(0.5)) / vec2f(dims);
  let t = f32(frame.frame_index) * 0.02;

  // Exercise the ping-pong read binding; contributes nothing visually in M1.
  let prev = textureLoad(accum_prev, vec2i(gid.xy), 0).rgb * 0.0;

  let color = vec3f(uv.x, uv.y, 0.5 + 0.5 * sin(t)) + prev;
  textureStore(accum_next, vec2i(gid.xy), vec4f(color, 1.0));
}
