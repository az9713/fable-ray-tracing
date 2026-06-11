import { Ray } from './Ray';
import { Vec3 } from './Vec3';

/**
 * Ray/primitive intersection library (PLAN.md §6.3).
 *
 * This file is the SPECIFICATION for shaders/intersect.wgsl: every function
 * here is mirrored there one-to-one and both implementations must pass the
 * shared test vectors in tests/vectors/intersections.json (R6 mitigation).
 *
 * Conventions (identical on the GPU):
 * - Ray directions are normalized, so t is true world distance.
 * - A hit is valid iff tMin < t <= tMax.
 * - Reported normals are geometric normals flipped to face the incoming ray
 *   (dot(N, D) < 0), so reflection math works from either side.
 */

export type PlanePrim = { kind: 'plane'; normal: Vec3; d: number };
export type QuadPrim = {
  kind: 'quad';
  center: Vec3;
  /** Unit edge axes; geometric normal = cross(e1, e2). */
  e1: Vec3;
  e2: Vec3;
  normal: Vec3;
  halfW: number;
  halfH: number;
};
export type SpherePrim = { kind: 'sphere'; center: Vec3; radius: number };
export type BoxPrim = {
  kind: 'box';
  center: Vec3;
  half: Vec3;
  /** Precomputed rotation about +Y. */
  cosYaw: number;
  sinYaw: number;
};
/** Segment A→B with radius r. Visual beam segments only (PLAN.md §6.3): never
 *  gameplay-intersectable, skipped by shadow rays. */
export type CapsulePrim = { kind: 'capsule'; a: Vec3; b: Vec3; radius: number };
export type Prim = PlanePrim | QuadPrim | SpherePrim | BoxPrim | CapsulePrim;

export interface Hit {
  t: number;
  point: Vec3;
  normal: Vec3;
  primIndex: number;
}

/** Flip a geometric normal to face the incoming ray. */
function faceForward(n: Vec3, rayDir: Vec3): Vec3 {
  return n.dot(rayDir) > 0 ? n.negate() : n;
}

/** Division that clamps near-zero denominators, mirroring safe_inv in WGSL. */
function safeInv(x: number): number {
  if (Math.abs(x) < 1e-12) return x >= 0 ? 1e12 : -1e12;
  return 1 / x;
}

/** Plane dot(N, P) = d. */
export function hitPlane(ray: Ray, prim: PlanePrim, tMin: number, tMax: number): Hit | null {
  const denom = prim.normal.dot(ray.dir);
  if (Math.abs(denom) < 1e-8) return null;
  const t = (prim.d - prim.normal.dot(ray.origin)) / denom;
  if (t < tMin || t > tMax) return null;
  return {
    t,
    point: ray.at(t),
    normal: faceForward(prim.normal.clone(), ray.dir),
    primIndex: -1,
  };
}

/** Finite rectangle: plane test, then projection onto the edge axes. */
export function hitQuad(ray: Ray, prim: QuadPrim, tMin: number, tMax: number): Hit | null {
  const denom = prim.normal.dot(ray.dir);
  if (Math.abs(denom) < 1e-8) return null;
  const d = prim.normal.dot(prim.center);
  const t = (d - prim.normal.dot(ray.origin)) / denom;
  if (t < tMin || t > tMax) return null;
  const p = ray.at(t);
  const local = p.sub(prim.center);
  const u = local.dot(prim.e1);
  const v = local.dot(prim.e2);
  if (Math.abs(u) > prim.halfW || Math.abs(v) > prim.halfH) return null;
  return { t, point: p, normal: faceForward(prim.normal.clone(), ray.dir), primIndex: -1 };
}

export function hitSphere(ray: Ray, prim: SpherePrim, tMin: number, tMax: number): Hit | null {
  const oc = ray.origin.sub(prim.center);
  const b = oc.dot(ray.dir);
  const c = oc.lengthSq() - prim.radius * prim.radius;
  const disc = b * b - c;
  if (disc < 0) return null;
  const sq = Math.sqrt(disc);
  let t = -b - sq;
  if (t < tMin) t = -b + sq;
  if (t < tMin || t > tMax) return null;
  const p = ray.at(t);
  const outward = p.sub(prim.center).scale(1 / prim.radius);
  return { t, point: p, normal: faceForward(outward, ray.dir), primIndex: -1 };
}

/**
 * Oriented box: rotate the ray into the box's local frame (inverse yaw),
 * slab-test the AABB, derive the normal from the dominant local axis of the
 * hit point, rotate back to world.
 */
export function hitBox(ray: Ray, prim: BoxPrim, tMin: number, tMax: number): Hit | null {
  const { cosYaw: cy, sinYaw: sy } = prim;
  // World -> local: rotate by -yaw about Y.
  const ox = ray.origin.x - prim.center.x;
  const oz = ray.origin.z - prim.center.z;
  const lo = new Vec3(cy * ox - sy * oz, ray.origin.y - prim.center.y, sy * ox + cy * oz);
  const ld = new Vec3(
    cy * ray.dir.x - sy * ray.dir.z,
    ray.dir.y,
    sy * ray.dir.x + cy * ray.dir.z,
  );

  // Slab method (PLAN.md §6.3).
  let tNear = -Infinity;
  let tFar = Infinity;
  const loArr = [lo.x, lo.y, lo.z];
  const ldArr = [ld.x, ld.y, ld.z];
  const halfArr = [prim.half.x, prim.half.y, prim.half.z];
  for (let axis = 0; axis < 3; axis++) {
    const inv = safeInv(ldArr[axis]);
    let t1 = (-halfArr[axis] - loArr[axis]) * inv;
    let t2 = (halfArr[axis] - loArr[axis]) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tNear = Math.max(tNear, t1);
    tFar = Math.min(tFar, t2);
  }
  if (tNear > tFar || tFar < tMin) return null;

  const t = tNear >= tMin ? tNear : tFar;
  if (t < tMin || t > tMax) return null;

  // Normal from the dominant axis of the local-space hit point.
  const lp = lo.addScaled(ld, t);
  const rx = Math.abs(lp.x) / prim.half.x;
  const ry = Math.abs(lp.y) / prim.half.y;
  const rz = Math.abs(lp.z) / prim.half.z;
  let ln: Vec3;
  if (rx >= ry && rx >= rz) ln = new Vec3(Math.sign(lp.x), 0, 0);
  else if (ry >= rz) ln = new Vec3(0, Math.sign(lp.y), 0);
  else ln = new Vec3(0, 0, Math.sign(lp.z));

  // Local -> world: rotate by +yaw about Y.
  const wn = new Vec3(cy * ln.x + sy * ln.z, ln.y, -sy * ln.x + cy * ln.z);
  return { t, point: ray.at(t), normal: faceForward(wn, ray.dir), primIndex: -1 };
}

/**
 * Capsule (PLAN.md §6.3): closed-form test against the infinite cylinder about
 * segment AB clamped to the segment body, plus the two end-sphere caps; the
 * nearest valid root wins. Both roots of each quadratic are considered so
 * rays starting inside report the exit surface (matching sphere/box).
 */
export function hitCapsule(ray: Ray, prim: CapsulePrim, tMin: number, tMax: number): Hit | null {
  const ba = prim.b.sub(prim.a);
  const oa = ray.origin.sub(prim.a);
  const baba = ba.dot(ba);
  const bard = ba.dot(ray.dir);
  const baoa = ba.dot(oa);
  const r = prim.radius;

  let best = Infinity;

  // Cylinder body: |(O + tD - A) ⊥ AB| = r, accepted only within the segment.
  const a2 = baba - bard * bard;
  if (a2 > 1e-12) {
    const b2 = baba * oa.dot(ray.dir) - baoa * bard;
    const c2 = baba * oa.lengthSq() - baoa * baoa - r * r * baba;
    const h = b2 * b2 - a2 * c2;
    if (h >= 0) {
      const sq = Math.sqrt(h);
      for (const t of [(-b2 - sq) / a2, (-b2 + sq) / a2]) {
        if (t > tMin && t <= tMax && t < best) {
          const y = baoa + t * bard;
          if (y >= 0 && y <= baba) best = t;
        }
      }
    }
  }

  // End caps: sphere tests at A and B, accepted only beyond the body range
  // (a sphere root inside the body range lies under the cylinder surface).
  for (const capIsA of [true, false]) {
    const oc = ray.origin.sub(capIsA ? prim.a : prim.b);
    const bs = oc.dot(ray.dir);
    const cs = oc.lengthSq() - r * r;
    const disc = bs * bs - cs;
    if (disc < 0) continue;
    const sq = Math.sqrt(disc);
    for (const t of [-bs - sq, -bs + sq]) {
      if (t > tMin && t <= tMax && t < best) {
        const y = baoa + t * bard;
        if (capIsA ? y <= 0 : y >= baba) best = t;
      }
    }
  }

  if (!Number.isFinite(best)) return null;
  const p = ray.at(best);
  // Normal: from the closest point on the segment (clamped) toward p.
  const hParam = Math.min(1, Math.max(0, p.sub(prim.a).dot(ba) / baba));
  const closest = prim.a.addScaled(ba, hParam);
  const outward = p.sub(closest).scale(1 / r);
  return { t: best, point: p, normal: faceForward(outward, ray.dir), primIndex: -1 };
}

/** Dispatch on primitive kind — mirrored by hit_primitive() in WGSL. */
export function hitPrimitive(ray: Ray, prim: Prim, tMin: number, tMax: number): Hit | null {
  switch (prim.kind) {
    case 'plane':
      return hitPlane(ray, prim, tMin, tMax);
    case 'quad':
      return hitQuad(ray, prim, tMin, tMax);
    case 'sphere':
      return hitSphere(ray, prim, tMin, tMax);
    case 'box':
      return hitBox(ray, prim, tMin, tMax);
    case 'capsule':
      return hitCapsule(ray, prim, tMin, tMax);
  }
}

/**
 * Nearest hit across a primitive list, shrinking tMax as hits are found —
 * mirrored by nearest_hit() in WGSL.
 */
export function nearestHit(ray: Ray, prims: readonly Prim[], tMin: number, tMax: number): Hit | null {
  let best: Hit | null = null;
  let limit = tMax;
  for (let i = 0; i < prims.length; i++) {
    const h = hitPrimitive(ray, prims[i], tMin, limit);
    if (h) {
      h.primIndex = i;
      best = h;
      limit = h.t;
    }
  }
  return best;
}
