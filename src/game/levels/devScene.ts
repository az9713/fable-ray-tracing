import type { LevelDef } from '../../engine/scene/LevelTypes';

/**
 * Milestone 2 development scene: one of every primitive kind, used to verify
 * camera rays, nearest-hit selection, and normals from every orbit angle.
 * Replaced by Chamber 01 in Milestone 6.
 */
export const devScene: LevelDef = {
  name: 'M2 Dev Scene',
  camera: { target: [0, 1, 0], distance: 8, yawDeg: 35, pitchDeg: 18, fovYDeg: 60 },
  primitives: [
    { kind: 'plane', normal: [0, 1, 0], d: 0 },
    { kind: 'sphere', center: [-1.2, 1.0, 0], radius: 1.0 },
    { kind: 'sphere', center: [1.5, 0.6, 1.2], radius: 0.6 },
    { kind: 'box', center: [1.2, 0.75, -1.5], halfExtents: [0.75, 0.75, 0.75], yawDeg: 30 },
    { kind: 'quad', center: [0, 1.5, -3], normal: [0, 0, 1], up: [0, 1, 0], halfW: 1.5, halfH: 1.0 },
  ],
};
