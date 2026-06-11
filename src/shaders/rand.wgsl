// Deterministic PCG-hash RNG (PLAN.md §6.6): every random value derives from
// (pixel index, sample index) — accumulation is reproducible frame-for-frame,
// screenshot-stable, and there is no Math.random anywhere in the engine.

fn pcg_hash(x: u32) -> u32 {
  var state = x * 747796405u + 2891336453u;
  let word = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
  return (word >> 22u) ^ word;
}

fn rand_init(pixel_idx: u32, sample_idx: u32) -> u32 {
  return pcg_hash(pixel_idx * 9781u + sample_idx * 6271u + 1u);
}

fn rand_next(state: ptr<function, u32>) -> f32 {
  *state = pcg_hash(*state);
  return f32(*state) * (1.0 / 4294967296.0);
}

fn rand_unit_vec3(state: ptr<function, u32>) -> vec3f {
  let z = 1.0 - 2.0 * rand_next(state);
  let phi = 6.28318530718 * rand_next(state);
  let s = sqrt(max(0.0, 1.0 - z * z));
  return vec3f(s * cos(phi), s * sin(phi), z);
}

fn rand_in_sphere(state: ptr<function, u32>) -> vec3f {
  return rand_unit_vec3(state) * pow(rand_next(state), 1.0 / 3.0);
}
