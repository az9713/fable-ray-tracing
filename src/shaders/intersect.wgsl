// Ray/primitive intersection library — the WGSL mirror of
// src/math/intersect.ts. Both implementations are validated against
// tests/vectors/intersections.json (?parity harness, PLAN.md §14, risk R6).
//
// Conventions: normalized ray directions; hits valid iff t_min < t <= t_max;
// normals are geometric normals flipped to face the incoming ray.
//
// Primitive layout is owned by src/engine/gpu/ScenePacker.ts:
//   kind 0 plane:  p0 = [nx, ny, nz, d]
//   kind 1 quad:   p0 = [cx, cy, cz, 0], p1 = [e1, halfW], p2 = [e2, halfH]
//   kind 2 sphere: p0 = [cx, cy, cz, r]
//   kind 3 box:    p0 = [cx, cy, cz, 0], p1 = [half, 0], p2 = [cosYaw, sinYaw, 0, 0]
//   kind 4 capsule: p0 = [ax, ay, az, r], p1 = [bx, by, bz, 0]

struct Primitive {
  kind: u32,
  material_idx: u32,
  flags: u32,
  _pad: u32,
  p0: vec4f,
  p1: vec4f,
  p2: vec4f,
}

@group(1) @binding(0) var<storage, read> prims: array<Primitive>;

struct HitInfo {
  t: f32,
  normal: vec3f,
  prim_index: u32,
  hit: bool,
}

fn miss() -> HitInfo {
  return HitInfo(0.0, vec3f(0.0), 0u, false);
}

fn face_forward(n: vec3f, rd: vec3f) -> vec3f {
  if (dot(n, rd) > 0.0) {
    return -n;
  }
  return n;
}

// Mirrors safeInv() in intersect.ts: clamp near-zero denominators.
fn safe_inv(x: f32) -> f32 {
  if (abs(x) < 1e-12) {
    return select(-1e12, 1e12, x >= 0.0);
  }
  return 1.0 / x;
}

fn hit_plane(ro: vec3f, rd: vec3f, n: vec3f, d: f32, t_min: f32, t_max: f32) -> HitInfo {
  let denom = dot(n, rd);
  if (abs(denom) < 1e-8) {
    return miss();
  }
  let t = (d - dot(n, ro)) / denom;
  if (t < t_min || t > t_max) {
    return miss();
  }
  return HitInfo(t, face_forward(n, rd), 0u, true);
}

fn hit_quad(
  ro: vec3f, rd: vec3f,
  center: vec3f, e1: vec3f, e2: vec3f, half_w: f32, half_h: f32,
  t_min: f32, t_max: f32,
) -> HitInfo {
  let n = cross(e1, e2);
  let denom = dot(n, rd);
  if (abs(denom) < 1e-8) {
    return miss();
  }
  let d = dot(n, center);
  let t = (d - dot(n, ro)) / denom;
  if (t < t_min || t > t_max) {
    return miss();
  }
  let p = ro + rd * t;
  let local = p - center;
  let u = dot(local, e1);
  let v = dot(local, e2);
  if (abs(u) > half_w || abs(v) > half_h) {
    return miss();
  }
  return HitInfo(t, face_forward(n, rd), 0u, true);
}

fn hit_sphere(ro: vec3f, rd: vec3f, center: vec3f, radius: f32, t_min: f32, t_max: f32) -> HitInfo {
  let oc = ro - center;
  let b = dot(oc, rd);
  let c = dot(oc, oc) - radius * radius;
  let disc = b * b - c;
  if (disc < 0.0) {
    return miss();
  }
  let sq = sqrt(disc);
  var t = -b - sq;
  if (t < t_min) {
    t = -b + sq;
  }
  if (t < t_min || t > t_max) {
    return miss();
  }
  let p = ro + rd * t;
  let outward = (p - center) / radius;
  return HitInfo(t, face_forward(outward, rd), 0u, true);
}

fn hit_box(
  ro: vec3f, rd: vec3f,
  center: vec3f, half: vec3f, cos_yaw: f32, sin_yaw: f32,
  t_min: f32, t_max: f32,
) -> HitInfo {
  // World -> local: rotate by -yaw about Y.
  let o = ro - center;
  let lo = vec3f(cos_yaw * o.x - sin_yaw * o.z, o.y, sin_yaw * o.x + cos_yaw * o.z);
  let ld = vec3f(cos_yaw * rd.x - sin_yaw * rd.z, rd.y, sin_yaw * rd.x + cos_yaw * rd.z);

  // Slab method (PLAN.md §6.3).
  var t_near = -3.0e38;
  var t_far = 3.0e38;
  for (var axis = 0; axis < 3; axis++) {
    let inv = safe_inv(ld[axis]);
    var t1 = (-half[axis] - lo[axis]) * inv;
    var t2 = (half[axis] - lo[axis]) * inv;
    if (t1 > t2) {
      let tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    t_near = max(t_near, t1);
    t_far = min(t_far, t2);
  }
  if (t_near > t_far || t_far < t_min) {
    return miss();
  }

  var t = t_far;
  if (t_near >= t_min) {
    t = t_near;
  }
  if (t < t_min || t > t_max) {
    return miss();
  }

  // Normal from the dominant axis of the local-space hit point.
  let lp = lo + ld * t;
  let r = abs(lp) / half;
  var ln = vec3f(0.0, 0.0, sign(lp.z));
  if (r.x >= r.y && r.x >= r.z) {
    ln = vec3f(sign(lp.x), 0.0, 0.0);
  } else if (r.y >= r.z) {
    ln = vec3f(0.0, sign(lp.y), 0.0);
  }

  // Local -> world: rotate by +yaw about Y.
  let wn = vec3f(cos_yaw * ln.x + sin_yaw * ln.z, ln.y, -sin_yaw * ln.x + cos_yaw * ln.z);
  return HitInfo(t, face_forward(wn, rd), 0u, true);
}

// Capsule — mirrors hitCapsule() in intersect.ts: infinite cylinder about AB
// clamped to the segment body, plus both end-sphere caps; nearest valid root.
// Both quadratic roots are considered so inside rays report the exit surface.
fn hit_capsule(
  ro: vec3f, rd: vec3f,
  a: vec3f, b: vec3f, r: f32,
  t_min: f32, t_max: f32,
) -> HitInfo {
  let ba = b - a;
  let oa = ro - a;
  let baba = dot(ba, ba);
  let bard = dot(ba, rd);
  let baoa = dot(ba, oa);

  var best = 3.0e38;

  // Cylinder body, accepted only within the segment range.
  let a2 = baba - bard * bard;
  if (a2 > 1e-12) {
    let b2 = baba * dot(oa, rd) - baoa * bard;
    let c2 = baba * dot(oa, oa) - baoa * baoa - r * r * baba;
    let h = b2 * b2 - a2 * c2;
    if (h >= 0.0) {
      let sq = sqrt(h);
      for (var root = 0; root < 2; root++) {
        var t = (-b2 - sq) / a2;
        if (root == 1) {
          t = (-b2 + sq) / a2;
        }
        if (t > t_min && t <= t_max && t < best) {
          let y = baoa + t * bard;
          if (y >= 0.0 && y <= baba) {
            best = t;
          }
        }
      }
    }
  }

  // End caps, accepted only beyond the body range (a sphere root inside the
  // body range lies under the cylinder surface).
  for (var cap = 0; cap < 2; cap++) {
    var oc = oa;
    if (cap == 1) {
      oc = ro - b;
    }
    let bs = dot(oc, rd);
    let cs = dot(oc, oc) - r * r;
    let disc = bs * bs - cs;
    if (disc >= 0.0) {
      let sq = sqrt(disc);
      for (var root = 0; root < 2; root++) {
        var t = -bs - sq;
        if (root == 1) {
          t = -bs + sq;
        }
        if (t > t_min && t <= t_max && t < best) {
          let y = baoa + t * bard;
          if ((cap == 0 && y <= 0.0) || (cap == 1 && y >= baba)) {
            best = t;
          }
        }
      }
    }
  }

  if (best > 2.9e38) {
    return miss();
  }
  let p = ro + rd * best;
  let h_param = clamp(dot(p - a, ba) / baba, 0.0, 1.0);
  let closest = a + ba * h_param;
  let outward = (p - closest) / r;
  return HitInfo(best, face_forward(outward, rd), 0u, true);
}

// Dispatch on primitive kind — mirrors hitPrimitive() in intersect.ts.
fn hit_primitive(i: u32, ro: vec3f, rd: vec3f, t_min: f32, t_max: f32) -> HitInfo {
  let prim = prims[i];
  var h = miss();
  switch (prim.kind) {
    case 0u: {
      h = hit_plane(ro, rd, prim.p0.xyz, prim.p0.w, t_min, t_max);
    }
    case 1u: {
      h = hit_quad(ro, rd, prim.p0.xyz, prim.p1.xyz, prim.p2.xyz, prim.p1.w, prim.p2.w, t_min, t_max);
    }
    case 2u: {
      h = hit_sphere(ro, rd, prim.p0.xyz, prim.p0.w, t_min, t_max);
    }
    case 3u: {
      h = hit_box(ro, rd, prim.p0.xyz, prim.p1.xyz, prim.p2.x, prim.p2.y, t_min, t_max);
    }
    case 4u: {
      h = hit_capsule(ro, rd, prim.p0.xyz, prim.p1.xyz, prim.p0.w, t_min, t_max);
    }
    default: {
      h = miss();
    }
  }
  h.prim_index = i;
  return h;
}

// Nearest hit with shrinking t_max — mirrors nearestHit() in intersect.ts.
fn nearest_hit(ro: vec3f, rd: vec3f, t_min: f32, t_max: f32, count: u32) -> HitInfo {
  var best = miss();
  var limit = t_max;
  for (var i = 0u; i < count; i++) {
    let h = hit_primitive(i, ro, rd, t_min, limit);
    if (h.hit) {
      best = h;
      limit = h.t;
    }
  }
  return best;
}
