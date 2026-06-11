// Lighting model (PLAN.md §6.5): two-tone ambient + Lambert diffuse with one
// shadow ray per light + small Blinn-Phong highlight for dielectrics +
// emissive. Physically inspired falloff 1/(1 + k·d²). Output is linear HDR;
// tonemapping happens in blit.wgsl. Mirror/metal recursion arrives in M4.
//
// Material/Light layouts are owned by src/engine/gpu/ScenePacker.ts.

struct Material {
  albedo: vec4f,   // rgb + roughness
  emissive: vec4f, // rgb + strength
  params: vec4f,   // metallic, reflectivity, pad, pad
}

struct Light {
  position: vec4f, // xyz: position (point) / direction (directional); w: kind
  color: vec4f,    // rgb premultiplied by intensity
  params: vec4f,   // falloffK, radius, enabled, pad
}

@group(1) @binding(1) var<storage, read> materials: array<Material>;
@group(1) @binding(2) var<storage, read> lights: array<Light>;

// Any-hit occlusion query with early exit (shadow rays, PLAN.md §6.8).
// Capsules (kind 4) are visual beam segments — they glow but never cast
// shadows (PLAN.md §6.3), so shadow rays skip them entirely.
fn any_hit(ro: vec3f, rd: vec3f, t_min: f32, t_max: f32, count: u32) -> bool {
  for (var i = 0u; i < count; i++) {
    if (prims[i].kind == 4u) {
      continue;
    }
    let h = hit_primitive(i, ro, rd, t_min, t_max);
    if (h.hit) {
      return true;
    }
  }
  return false;
}

// Two-tone ambient: cool floor bounce below, slightly brighter sky above.
fn ambient_term(n: vec3f) -> vec3f {
  return mix(vec3f(0.018, 0.020, 0.026), vec3f(0.045, 0.048, 0.058), n.y * 0.5 + 0.5);
}

// Local (non-recursive) shading at a hit point: ambient + Lambert + small
// dielectric highlight + emissive. Metals get (1 - metallic) ≈ 0 diffuse —
// their appearance comes from the bounce loop's real reflections (M4).
// When `jitter` is set (accumulating), point lights with a radius are sampled
// across their emitter sphere — soft shadows converge over frames (§6.6).
fn shade_local(
  p: vec3f,
  n: vec3f,
  rd: vec3f,
  mat: Material,
  prim_count: u32,
  light_count: u32,
  jitter: bool,
  rng: ptr<function, u32>,
) -> vec3f {
  let albedo = mat.albedo.rgb;
  let roughness = mat.albedo.w;
  let metallic = mat.params.x;
  let diffuse_scale = 1.0 - metallic;

  var color = albedo * ambient_term(n) * diffuse_scale;

  // Perf mode (§6.8 ladder ③): 1 shadow ray — only the first light shades.
  // (frame is declared in raytrace.wgsl; module-scope refs are order-free.)
  var lc = light_count;
  if ((frame.flags & FLAG_PERF_MODE) != 0u) {
    lc = min(light_count, 1u);
  }

  for (var li = 0u; li < lc; li++) {
    let light = lights[li];
    if (light.params.z < 0.5) {
      continue;
    }

    var l_dir: vec3f;
    var l_dist: f32;
    var atten: f32;
    if (light.position.w < 0.5) {
      // Directional: stored vector points FROM the light along its travel.
      l_dir = -light.position.xyz;
      l_dist = T_MAX;
      atten = 1.0;
    } else {
      var l_pos = light.position.xyz;
      if (jitter && light.params.y > 0.0) {
        l_pos += rand_in_sphere(rng) * light.params.y; // emitter-disc sampling
      }
      let to_light = l_pos - p;
      l_dist = length(to_light);
      l_dir = to_light / l_dist;
      atten = 1.0 / (1.0 + light.params.x * l_dist * l_dist);
    }

    let ndotl = dot(n, l_dir);
    if (ndotl <= 0.0) {
      continue;
    }

    // Shadow ray: origin offset along the normal (EPS, PLAN.md §6.3); the
    // light itself is the far limit so geometry beyond it never occludes.
    if (any_hit(p + n * EPS, l_dir, EPS, l_dist - 2.0 * EPS, prim_count)) {
      continue;
    }

    let radiance = light.color.rgb * atten;
    color += albedo * ndotl * radiance * diffuse_scale;

    // Small Blinn-Phong highlight for dielectrics (§6.5: full microfacet
    // specular is deliberately approximated; metals reflect for real instead).
    let h_vec = normalize(l_dir - rd);
    let spec = pow(max(dot(n, h_vec), 0.0), 32.0) * (1.0 - roughness) * 0.35 * diffuse_scale;
    color += spec * radiance;
  }

  color += mat.emissive.rgb * mat.emissive.w;

  // Radiance clamp against fireflies/NaN amplification (PLAN.md §16 R5).
  return clamp(color, vec3f(0.0), vec3f(64.0));
}

// Schlick Fresnel approximation (PLAN.md §6.5):
//   F = F0 + (1 - F0) * (1 - cosTheta)^5
fn schlick_fresnel(f0: f32, cos_theta: f32) -> f32 {
  let m = clamp(1.0 - cos_theta, 0.0, 1.0);
  return f0 + (1.0 - f0) * m * m * m * m * m;
}
