// Bloom chain (PLAN.md §9, M8), three entry points dispatched in order:
//   bright_pass — downsample the accumulation texture to quarter res,
//                 keeping only HDR energy above BLOOM_THRESHOLD
//   blur_h / blur_v — separable 9-tap Gaussian
// The blit pass composites the result additively before tonemapping.
// Skipped entirely when bloom is off or performance mode is active (§6.8).

@group(0) @binding(0) var bloom_src: texture_2d<f32>;
@group(0) @binding(1) var bloom_dst: texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(8, 8)
fn bright_pass(@builtin(global_invocation_id) gid: vec3u) {
  let dims = textureDimensions(bloom_dst);
  if (gid.x >= dims.x || gid.y >= dims.y) {
    return;
  }
  let src_dims = vec2i(textureDimensions(bloom_src));
  // Average a 2×2 spread across the 4×4 source footprint of this texel.
  let base = vec2i(gid.xy) * 4;
  var c = vec3f(0.0);
  for (var dy = 0; dy < 2; dy++) {
    for (var dx = 0; dx < 2; dx++) {
      let p = clamp(base + vec2i(dx * 2 + 1, dy * 2 + 1), vec2i(0), src_dims - 1);
      c += textureLoad(bloom_src, p, 0).rgb;
    }
  }
  c *= 0.25;
  let bright = max(c - vec3f(BLOOM_THRESHOLD), vec3f(0.0));
  textureStore(bloom_dst, vec2i(gid.xy), vec4f(bright, 1.0));
}

// 9-tap Gaussian weights (center + 4 mirrored), sigma ≈ 1.8.
const W0: f32 = 0.227027;
const W1: f32 = 0.1945946;
const W2: f32 = 0.1216216;
const W3: f32 = 0.054054;
const W4: f32 = 0.016216;

fn blur_axis(gid: vec2u, axis: vec2i) {
  let dims = vec2i(textureDimensions(bloom_dst));
  if (i32(gid.x) >= dims.x || i32(gid.y) >= dims.y) {
    return;
  }
  let p = vec2i(gid);
  var c = textureLoad(bloom_src, p, 0).rgb * W0;
  var w = array<f32, 4>(W1, W2, W3, W4);
  for (var i = 1; i <= 4; i++) {
    let o = axis * i;
    c += textureLoad(bloom_src, clamp(p + o, vec2i(0), dims - 1), 0).rgb * w[i - 1];
    c += textureLoad(bloom_src, clamp(p - o, vec2i(0), dims - 1), 0).rgb * w[i - 1];
  }
  textureStore(bloom_dst, p, vec4f(c, 1.0));
}

@compute @workgroup_size(8, 8)
fn blur_h(@builtin(global_invocation_id) gid: vec3u) {
  blur_axis(gid.xy, vec2i(1, 0));
}

@compute @workgroup_size(8, 8)
fn blur_v(@builtin(global_invocation_id) gid: vec3u) {
  blur_axis(gid.xy, vec2i(0, 1));
}
