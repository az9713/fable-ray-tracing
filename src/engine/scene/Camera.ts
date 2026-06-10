import { Mat4 } from '../../math/Mat4';
import { Ray } from '../../math/Ray';
import { Vec3 } from '../../math/Vec3';

const DEG_TO_RAD = Math.PI / 180;
const PITCH_LIMIT_DEG = 85;
const DISTANCE_MIN = 2;
const DISTANCE_MAX = 40;

export interface CameraBasis {
  position: Vec3;
  forward: Vec3;
  right: Vec3;
  up: Vec3;
}

/**
 * Orbit camera (PLAN.md §6.2): orbits `target` at `distance` with yaw/pitch.
 * Ray generation here is the CPU mirror of camera_ray() in raytrace.wgsl —
 * picking and rendering must agree (R6).
 */
export class Camera {
  /** Bumped on every mutation; consumers use it to detect changes. */
  version = 0;

  constructor(
    public target: Vec3 = new Vec3(0, 0, 0),
    public distance = 10,
    public yawDeg = 0,
    public pitchDeg = 0,
    public fovYDeg = 60,
    public near = 0.1,
    public far = 100,
  ) {}

  orbit(dYawDeg: number, dPitchDeg: number): void {
    this.yawDeg = (this.yawDeg + dYawDeg) % 360;
    this.pitchDeg = Math.min(
      PITCH_LIMIT_DEG,
      Math.max(-PITCH_LIMIT_DEG, this.pitchDeg + dPitchDeg),
    );
    this.version++;
  }

  /** Multiplicative zoom: factor > 1 moves away, < 1 moves closer. */
  zoom(factor: number): void {
    this.distance = Math.min(DISTANCE_MAX, Math.max(DISTANCE_MIN, this.distance * factor));
    this.version++;
  }

  get tanHalfFov(): number {
    return Math.tan((this.fovYDeg * DEG_TO_RAD) / 2);
  }

  private basisCache: CameraBasis | null = null;
  private basisCacheVersion = -1;

  /** Memoized per version so idle frames allocate nothing (CLAUDE.md rule). */
  basis(): CameraBasis {
    if (this.basisCache && this.basisCacheVersion === this.version) {
      return this.basisCache;
    }
    this.basisCache = this.computeBasis();
    this.basisCacheVersion = this.version;
    return this.basisCache;
  }

  private computeBasis(): CameraBasis {
    const yaw = this.yawDeg * DEG_TO_RAD;
    const pitch = this.pitchDeg * DEG_TO_RAD;
    const cp = Math.cos(pitch);
    const position = this.target.add(
      new Vec3(cp * Math.sin(yaw), Math.sin(pitch), cp * Math.cos(yaw)).scale(this.distance),
    );
    const forward = this.target.sub(position).normalize();
    const worldUp = new Vec3(0, 1, 0);
    const right = forward.cross(worldUp).normalize();
    const up = right.cross(forward);
    return { position, forward, right, up };
  }

  /**
   * Primary ray through pixel (px, py) of a viewport (PLAN.md §6.2):
   *   ndcX = ((px + 0.5) / W) * 2 - 1,  ndcY = 1 - ((py + 0.5) / H) * 2
   *   D = normalize(f + ndcX·tanHalfFov·aspect·r + ndcY·tanHalfFov·u)
   * Identical formula to camera_ray() in raytrace.wgsl.
   */
  rayThrough(px: number, py: number, viewportW: number, viewportH: number): Ray {
    const { position, forward, right, up } = this.basis();
    const ndcX = ((px + 0.5) / viewportW) * 2 - 1;
    const ndcY = 1 - ((py + 0.5) / viewportH) * 2;
    const th = this.tanHalfFov;
    const aspect = viewportW / viewportH;
    const dir = forward
      .add(right.scale(ndcX * th * aspect))
      .add(up.scale(ndcY * th))
      .normalize();
    return new Ray(position.clone(), dir);
  }

  viewMatrix(): Mat4 {
    const { position } = this.basis();
    return Mat4.lookAt(position, this.target, new Vec3(0, 1, 0));
  }

  projMatrix(aspect: number): Mat4 {
    return Mat4.perspective(this.fovYDeg * DEG_TO_RAD, aspect, this.near, this.far);
  }
}
