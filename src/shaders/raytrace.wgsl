// Milestone 3: primary rays + nearest-hit + Lambert/shadow/emissive shading
// (shading.wgsl). flags bit 0 switches to the normal-visualization debug view
// (risk R2 mitigation). Camera ray generation mirrors Camera.rayThrough()
// in TypeScript (R6). Mirror bounces arrive in M4.

struct FrameUniforms {
  cam_pos: vec3f,
  _p0: f32,
  cam_fwd: vec3f,
  tan_half_fov: f32,
  cam_right: vec3f,
  aspect: f32,
  cam_up: vec3f,
  _p1: f32,
  resolution: vec2f,
  frame_index: u32,
  sample_count: u32,
  max_bounces: u32,
  prim_count: u32,
  light_count: u32,
  flags: u32,
}

@group(0) @binding(0) var<uniform> frame: FrameUniforms;
@group(2) @binding(0) var accum_prev: texture_2d<f32>;
@group(2) @binding(1) var accum_next: texture_storage_2d<rgba16float, write>;

// Mirror of Camera.rayThrough(): pixel center -> NDC -> camera-basis ray.
fn camera_ray(pixel: vec2f, dims: vec2f) -> vec3f {
  let ndc_x = (pixel.x / dims.x) * 2.0 - 1.0;
  let ndc_y = 1.0 - (pixel.y / dims.y) * 2.0;
  return normalize(
    frame.cam_fwd
      + frame.cam_right * (ndc_x * frame.tan_half_fov * frame.aspect)
      + frame.cam_up * (ndc_y * frame.tan_half_fov),
  );
}

fn background(rd: vec3f) -> vec3f {
  let k = rd.y * 0.5 + 0.5;
  return mix(vec3f(0.015, 0.016, 0.022), vec3f(0.07, 0.08, 0.11), k);
}

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  let dims = textureDimensions(accum_next);
  if (gid.x >= dims.x || gid.y >= dims.y) {
    return;
  }

  let pixel = vec2f(gid.xy) + vec2f(0.5);
  let rd = camera_ray(pixel, vec2f(dims));
  let ro = frame.cam_pos;

  let hit = nearest_hit(ro, rd, EPS, T_MAX, frame.prim_count);
  var color = background(rd);
  if (hit.hit) {
    if ((frame.flags & 1u) != 0u) {
      color = hit.normal * 0.5 + vec3f(0.5); // debug: normal view
    } else {
      color = shade_hit(ro, rd, hit, frame.prim_count, frame.light_count);
    }
  }

  textureStore(accum_next, vec2i(gid.xy), vec4f(color, 1.0));
}
