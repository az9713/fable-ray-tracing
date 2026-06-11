// Milestone 4: Whitted-style iterative bounce loop with Schlick-Fresnel-
// weighted throughput (WGSL has no recursion — the loop carries (O, D,
// throughput)), plus progressive accumulation: sub-pixel AA jitter, emitter-
// disc soft shadows, and roughness-cone glossy reflections, all only while
// accumulating (flags bit 1). flags bit 0 = normal-view debug (R2).
// Camera ray generation mirrors Camera.rayThrough() in TypeScript (R6).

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

// Mirror of Camera.rayThrough(): pixel position -> NDC -> camera-basis ray.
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

// Law of reflection (PLAN.md §6.4): R = D - 2 * dot(D, N) * N.
fn reflect_dir(d: vec3f, n: vec3f) -> vec3f {
  return d - 2.0 * dot(d, n) * n;
}

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  let dims = textureDimensions(accum_next);
  if (gid.x >= dims.x || gid.y >= dims.y) {
    return;
  }

  let accumulate = (frame.flags & FLAG_ACCUMULATE) != 0u;
  let perf_mode = (frame.flags & FLAG_PERF_MODE) != 0u;
  let pixel_idx = gid.y * dims.x + gid.x;
  var rng = rand_init(pixel_idx, frame.sample_count);

  // Sub-pixel AA jitter only while accumulating; centered when moving.
  var jit = vec2f(0.5);
  if (accumulate) {
    jit = vec2f(rand_next(&rng), rand_next(&rng));
  }
  let pixel = vec2f(gid.xy) + jit;

  var ro = frame.cam_pos;
  var rd = camera_ray(pixel, vec2f(dims));
  var throughput = vec3f(1.0);
  var color = vec3f(0.0);

  for (var bounce = 0u; bounce <= frame.max_bounces; bounce++) {
    let hit = nearest_hit(ro, rd, EPS, T_MAX, frame.prim_count);
    if (!hit.hit) {
      color += throughput * background(rd);
      break;
    }

    if ((frame.flags & FLAG_DEBUG_NORMALS) != 0u) {
      color = hit.normal * 0.5 + vec3f(0.5); // debug: primary-hit normals
      break;
    }

    let mat = materials[prims[hit.prim_index].material_idx];
    let p = ro + rd * hit.t;
    let n = hit.normal;

    color += throughput * shade_local(p, n, rd, mat, frame.prim_count, frame.light_count, accumulate, &rng);

    // Reflection continuation, Fresnel-weighted (PLAN.md §6.4/§6.5).
    let reflectivity = mat.params.y;
    if (reflectivity <= 0.001 || bounce == frame.max_bounces) {
      break;
    }
    let cos_theta = max(dot(-rd, n), 0.0);
    let fresnel = schlick_fresnel(reflectivity, cos_theta);

    // Metals tint their reflections with albedo; dielectrics reflect white.
    var tint = vec3f(1.0);
    if (mat.params.x > 0.5) {
      tint = mat.albedo.rgb;
    }
    throughput *= fresnel * tint;
    if (max(throughput.r, max(throughput.g, throughput.b)) < 0.01) {
      break; // energy too low to matter — early exit (PLAN.md §6.8)
    }

    var r = reflect_dir(rd, n);
    let roughness = mat.albedo.w;
    // Perf mode skips roughness jitter (PLAN.md §6.8 fallback ladder ③).
    if (accumulate && !perf_mode && roughness > 0.0) {
      // Glossy: perturb R inside a roughness cone; converges to brushed
      // metal over accumulation (§6.5). Reject below-horizon perturbations.
      let cone = roughness * roughness * 0.5;
      let perturbed = normalize(r + rand_in_sphere(&rng) * cone);
      if (dot(perturbed, n) > 0.0) {
        r = perturbed;
      }
    }

    ro = p + n * EPS; // self-intersection guard (PLAN.md §6.3)
    rd = r;
  }

  // Progressive accumulation: accum = (prev * n + sample) / (n + 1).
  let n_samples = f32(frame.sample_count);
  var out_color = color;
  if (n_samples > 0.5) {
    let prev = textureLoad(accum_prev, vec2i(gid.xy), 0).rgb;
    out_color = (prev * n_samples + color) / (n_samples + 1.0);
  }

  textureStore(accum_next, vec2i(gid.xy), vec4f(out_color, 1.0));
}
