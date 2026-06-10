import type { LevelDef } from '../../engine/scene/LevelTypes';

/**
 * Development scene: one of every primitive kind, with distinct materials,
 * an emissive sphere, and two lights — used to verify camera rays, nearest
 * hits, shading, and shadows from every orbit angle.
 * Replaced by Chamber 01 in Milestone 6.
 */
export const devScene: LevelDef = {
  name: 'Dev Scene',
  camera: { target: [0, 1, 0], distance: 8, yawDeg: 35, pitchDeg: 18, fovYDeg: 60 },
  materials: [
    { id: 'floor', albedo: [0.42, 0.43, 0.47], roughness: 0.9, metallic: 0, emissive: [0, 0, 0], emissiveStrength: 0, reflectivity: 0.04 },
    { id: 'redclay', albedo: [0.72, 0.26, 0.20], roughness: 0.7, metallic: 0, emissive: [0, 0, 0], emissiveStrength: 0, reflectivity: 0.04 },
    { id: 'ember', albedo: [0.05, 0.03, 0.02], roughness: 1, metallic: 0, emissive: [1.0, 0.45, 0.15], emissiveStrength: 2.5, reflectivity: 0 },
    { id: 'steelblue', albedo: [0.28, 0.36, 0.55], roughness: 0.35, metallic: 0, emissive: [0, 0, 0], emissiveStrength: 0, reflectivity: 0.04 },
    { id: 'panel', albedo: [0.85, 0.86, 0.88], roughness: 0.2, metallic: 0, emissive: [0, 0, 0], emissiveStrength: 0, reflectivity: 0.04 },
  ],
  lights: [
    { kind: 'point', position: [2.0, 4.5, 2.0], color: [1.0, 0.93, 0.84], intensity: 4.5, falloffK: 0.06 },
    { kind: 'directional', direction: [-0.35, -1.0, -0.25], color: [0.30, 0.34, 0.46], intensity: 0.5 },
  ],
  primitives: [
    { kind: 'plane', normal: [0, 1, 0], d: 0, material: 'floor' },
    { kind: 'sphere', center: [-1.2, 1.0, 0], radius: 1.0, material: 'redclay' },
    { kind: 'sphere', center: [1.5, 0.6, 1.2], radius: 0.6, material: 'ember' },
    { kind: 'box', center: [1.2, 0.75, -1.5], halfExtents: [0.75, 0.75, 0.75], yawDeg: 30, material: 'steelblue' },
    { kind: 'quad', center: [0, 1.5, -3], normal: [0, 0, 1], up: [0, 1, 0], halfW: 1.5, halfH: 1.0, material: 'panel' },
  ],
};
