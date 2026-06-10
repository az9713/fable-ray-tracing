import { Vec3 } from './Vec3';

/**
 * 4x4 matrix, column-major (WebGPU/OpenGL convention): element (row r, col c)
 * lives at m[c * 4 + r]. Right-handed spaces, camera looks down -Z,
 * clip-space depth in [0, 1] (WebGPU convention, PLAN.md §6.1).
 */
export class Mat4 {
  readonly m: Float32Array;

  constructor(values?: ArrayLike<number>) {
    this.m = new Float32Array(16);
    if (values) {
      this.m.set(values);
    } else {
      this.m[0] = this.m[5] = this.m[10] = this.m[15] = 1;
    }
  }

  static identity(): Mat4 {
    return new Mat4();
  }

  /** a * b (apply b first, then a). */
  static multiply(a: Mat4, b: Mat4): Mat4 {
    const out = new Mat4();
    const ae = a.m;
    const be = b.m;
    const oe = out.m;
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        oe[c * 4 + r] =
          ae[r] * be[c * 4] +
          ae[4 + r] * be[c * 4 + 1] +
          ae[8 + r] * be[c * 4 + 2] +
          ae[12 + r] * be[c * 4 + 3];
      }
    }
    return out;
  }

  /** Perspective projection, fovY in radians, depth mapped to [0, 1]. */
  static perspective(fovY: number, aspect: number, near: number, far: number): Mat4 {
    const f = 1 / Math.tan(fovY / 2);
    const out = new Mat4(new Array(16).fill(0));
    out.m[0] = f / aspect;
    out.m[5] = f;
    out.m[10] = far / (near - far);
    out.m[11] = -1;
    out.m[14] = (near * far) / (near - far);
    return out;
  }

  /** Right-handed view matrix: camera at eye looking at target. */
  static lookAt(eye: Vec3, target: Vec3, up: Vec3): Mat4 {
    const f = target.sub(eye).normalize();
    const r = f.cross(up).normalize();
    const u = r.cross(f);
    const out = new Mat4();
    const m = out.m;
    m[0] = r.x;
    m[4] = r.y;
    m[8] = r.z;
    m[1] = u.x;
    m[5] = u.y;
    m[9] = u.z;
    m[2] = -f.x;
    m[6] = -f.y;
    m[10] = -f.z;
    m[12] = -r.dot(eye);
    m[13] = -u.dot(eye);
    m[14] = f.dot(eye);
    m[15] = 1;
    return out;
  }

  /** General inverse via cofactors; returns null if singular. */
  invert(): Mat4 | null {
    const a = this.m;
    const a00 = a[0],
      a01 = a[1],
      a02 = a[2],
      a03 = a[3];
    const a10 = a[4],
      a11 = a[5],
      a12 = a[6],
      a13 = a[7];
    const a20 = a[8],
      a21 = a[9],
      a22 = a[10],
      a23 = a[11];
    const a30 = a[12],
      a31 = a[13],
      a32 = a[14],
      a33 = a[15];

    const b00 = a00 * a11 - a01 * a10;
    const b01 = a00 * a12 - a02 * a10;
    const b02 = a00 * a13 - a03 * a10;
    const b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11;
    const b05 = a02 * a13 - a03 * a12;
    const b06 = a20 * a31 - a21 * a30;
    const b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30;
    const b09 = a21 * a32 - a22 * a31;
    const b10 = a21 * a33 - a23 * a31;
    const b11 = a22 * a33 - a23 * a32;

    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (Math.abs(det) < 1e-12) return null;
    det = 1 / det;

    const out = new Mat4();
    const o = out.m;
    o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
    o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
    o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
    o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
    o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
    o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
    o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
    o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
    o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
    o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
    o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
    o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
    o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
    o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
    o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
    o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
    return out;
  }

  transpose(): Mat4 {
    const a = this.m;
    return new Mat4([
      a[0],
      a[4],
      a[8],
      a[12],
      a[1],
      a[5],
      a[9],
      a[13],
      a[2],
      a[6],
      a[10],
      a[14],
      a[3],
      a[7],
      a[11],
      a[15],
    ]);
  }

  /** Transform a point (w = 1) without perspective divide. */
  transformPoint(v: Vec3): Vec3 {
    const m = this.m;
    return new Vec3(
      m[0] * v.x + m[4] * v.y + m[8] * v.z + m[12],
      m[1] * v.x + m[5] * v.y + m[9] * v.z + m[13],
      m[2] * v.x + m[6] * v.y + m[10] * v.z + m[14],
    );
  }

  /** Transform a direction (w = 0): rotation/scale only, no translation. */
  transformDirection(v: Vec3): Vec3 {
    const m = this.m;
    return new Vec3(
      m[0] * v.x + m[4] * v.y + m[8] * v.z,
      m[1] * v.x + m[5] * v.y + m[9] * v.z,
      m[2] * v.x + m[6] * v.y + m[10] * v.z,
    );
  }

  /** Full homogeneous transform; returns [x, y, z, w]. */
  transformVec4(x: number, y: number, z: number, w: number): [number, number, number, number] {
    const m = this.m;
    return [
      m[0] * x + m[4] * y + m[8] * z + m[12] * w,
      m[1] * x + m[5] * y + m[9] * z + m[13] * w,
      m[2] * x + m[6] * y + m[10] * z + m[14] * w,
      m[3] * x + m[7] * y + m[11] * z + m[15] * w,
    ];
  }
}
