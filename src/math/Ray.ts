import { Vec3 } from './Vec3';

/** A ray P(t) = O + tD. Direction is expected to be normalized. */
export class Ray {
  constructor(
    public origin: Vec3,
    public dir: Vec3,
  ) {}

  at(t: number): Vec3 {
    return this.origin.addScaled(this.dir, t);
  }
}
