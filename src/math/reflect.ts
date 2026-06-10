import { Vec3 } from './Vec3';

/**
 * Law of reflection (PLAN.md §6.4): R = D - 2 * dot(D, N) * N.
 * D is the incoming (normalized) direction, N the unit surface normal.
 * R is automatically unit-length when D and N are.
 */
export function reflect(d: Vec3, n: Vec3): Vec3 {
  return d.addScaled(n, -2 * d.dot(n));
}
