import type { LevelDef } from '../../engine/scene/LevelTypes';

/**
 * Development scene: one of every primitive kind, with distinct materials,
 * an emissive sphere, and two lights — used to verify camera rays, nearest
 * hits, shading, shadows, and (M5) the gameplay beam: an emitter fires at
 * rotatable mirror A; the ember sphere doubles as the receiver target.
 * Replaced by Chamber 01 in Milestone 6.
 */
export const devScene: LevelDef = {
  name: 'Dev Scene',
  camera: { target: [0, 1, 0], distance: 8, yawDeg: 35, pitchDeg: 18, fovYDeg: 60 },
  materials: [
    { id: 'floor', albedo: [0.40, 0.41, 0.45], roughness: 0.55, metallic: 0, emissive: [0, 0, 0], emissiveStrength: 0, reflectivity: 0.04 },
    { id: 'redclay', albedo: [0.72, 0.26, 0.20], roughness: 0.7, metallic: 0, emissive: [0, 0, 0], emissiveStrength: 0, reflectivity: 0.04 },
    { id: 'ember', albedo: [0.05, 0.03, 0.02], roughness: 1, metallic: 0, emissive: [1.0, 0.45, 0.15], emissiveStrength: 2.5, reflectivity: 0 },
    { id: 'steelblue', albedo: [0.28, 0.36, 0.55], roughness: 0.3, metallic: 0, emissive: [0, 0, 0], emissiveStrength: 0, reflectivity: 0.08 },
    { id: 'mirror', albedo: [0.95, 0.97, 1.0], roughness: 0.02, metallic: 1, emissive: [0, 0, 0], emissiveStrength: 0, reflectivity: 0.92 },
    { id: 'chrome', albedo: [0.85, 0.88, 0.90], roughness: 0.08, metallic: 1, emissive: [0, 0, 0], emissiveStrength: 0, reflectivity: 0.85 },
    { id: 'beam', albedo: [0, 0, 0], roughness: 1, metallic: 0, emissive: [1.0, 0.45, 0.15], emissiveStrength: 6, reflectivity: 0 },
  ],
  lights: [
    { kind: 'point', position: [2.0, 4.5, 2.0], color: [1.0, 0.93, 0.84], intensity: 4.5, falloffK: 0.06, radius: 0.35 },
    { kind: 'directional', direction: [-0.35, -1.0, -0.25], color: [0.30, 0.34, 0.46], intensity: 0.5 },
  ],
  emitter: {
    position: [3.2, 1.6, 2.6],
    direction: [-3.2, 0, -5.8], // aimed at mirror A's center; normalized at load
    beamMaterial: 'beam',
  },
  primitives: [
    { kind: 'plane', normal: [0, 1, 0], d: 0, material: 'floor' },
    { kind: 'sphere', center: [-1.2, 1.0, 0.2], radius: 1.0, material: 'chrome' },
    { kind: 'sphere', center: [1.5, 0.6, 1.2], radius: 0.6, material: 'ember', receiver: true },
    { kind: 'sphere', center: [0.3, 0.45, 2.4], radius: 0.45, material: 'redclay' },
    { kind: 'box', center: [1.4, 0.75, -1.3], halfExtents: [0.75, 0.75, 0.75], yawDeg: 30, material: 'steelblue' },
    { kind: 'quad', center: [0, 1.6, -3.2], normal: [0, 0, 1], up: [0, 1, 0], halfW: 1.8, halfH: 1.2, material: 'mirror', mirror: { id: 'A', rotatable: true } },
    { kind: 'quad', center: [-3.2, 1.6, -0.5], normal: [1, 0, 0.15], up: [0, 1, 0], halfW: 1.6, halfH: 1.2, material: 'mirror', mirror: { id: 'B', rotatable: true } },
  ],
};
