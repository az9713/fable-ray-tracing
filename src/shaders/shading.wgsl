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
fn any_hit(ro: vec3f, rd: vec3f, t_min: f32, t_max: f32, count: u32) -> bool {
  for (var i = 0u; i < count; i++) {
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

fn shade_hit(
  ro: vec3f,
  rd: vec3f,
  h: HitInfo,
  prim_count: u32,
  light_count: u32,
) -> vec3f {
  let mat = materials[prims[h.prim_index].material_idx];
  let p = ro + rd * h.t;
  let n = h.normal;
  let albedo = mat.albedo.rgb;
  let roughness = mat.albedo.w;

  var color = albedo * ambient_term(n);

  for (var li = 0u; li < light_count; li++) {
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
      let to_light = light.position.xyz - p;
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
    color += albedo * ndotl * radiance;

    // Small Blinn-Phong highlight for dielectrics (§6.5: full microfacet
    // specular is deliberately approximated; metals get real reflections in M4).
    let h_vec = normalize(l_dir - rd);
    let spec = pow(max(dot(n, h_vec), 0.0), 32.0) * (1.0 - roughness) * 0.35;
    color += spec * radiance;
  }

  color += mat.emissive.rgb * mat.emissive.w;

  // Radiance clamp against fireflies/NaN amplification (PLAN.md §16 R5).
  return clamp(color, vec3f(0.0), vec3f(64.0));
}
