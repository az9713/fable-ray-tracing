/**
 * Minimal immutable-style 3D vector. Methods return new instances; the only
 * mutators are set/copyFrom for scratch reuse in hot paths.
 */
export class Vec3 {
  constructor(
    public x = 0,
    public y = 0,
    public z = 0,
  ) {}

  static fromTuple(t: readonly [number, number, number]): Vec3 {
    return new Vec3(t[0], t[1], t[2]);
  }

  set(x: number, y: number, z: number): this {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }

  copyFrom(v: Vec3): this {
    return this.set(v.x, v.y, v.z);
  }

  clone(): Vec3 {
    return new Vec3(this.x, this.y, this.z);
  }

  add(v: Vec3): Vec3 {
    return new Vec3(this.x + v.x, this.y + v.y, this.z + v.z);
  }

  sub(v: Vec3): Vec3 {
    return new Vec3(this.x - v.x, this.y - v.y, this.z - v.z);
  }

  scale(s: number): Vec3 {
    return new Vec3(this.x * s, this.y * s, this.z * s);
  }

  /** this + v * s — the workhorse of ray marching: P(t) = O + tD. */
  addScaled(v: Vec3, s: number): Vec3 {
    return new Vec3(this.x + v.x * s, this.y + v.y * s, this.z + v.z * s);
  }

  negate(): Vec3 {
    return new Vec3(-this.x, -this.y, -this.z);
  }

  dot(v: Vec3): number {
    return this.x * v.x + this.y * v.y + this.z * v.z;
  }

  cross(v: Vec3): Vec3 {
    return new Vec3(
      this.y * v.z - this.z * v.y,
      this.z * v.x - this.x * v.z,
      this.x * v.y - this.y * v.x,
    );
  }

  lengthSq(): number {
    return this.dot(this);
  }

  length(): number {
    return Math.sqrt(this.lengthSq());
  }

  /** Plain division — a zero vector yields NaNs, matching WGSL normalize(). */
  normalize(): Vec3 {
    const len = this.length();
    return new Vec3(this.x / len, this.y / len, this.z / len);
  }

  distanceTo(v: Vec3): number {
    return this.sub(v).length();
  }

  equalsApprox(v: Vec3, eps = 1e-6): boolean {
    return (
      Math.abs(this.x - v.x) <= eps &&
      Math.abs(this.y - v.y) <= eps &&
      Math.abs(this.z - v.z) <= eps
    );
  }

  toArray(): [number, number, number] {
    return [this.x, this.y, this.z];
  }
}
