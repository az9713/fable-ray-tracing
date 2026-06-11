import type { LevelDef } from '../../engine/scene/LevelTypes';

/**
 * Chamber 01 — Ignition (PLAN.md §11, M6).
 *
 * Dark open-top vault, 12×12, walls h 3.6 (the orbit camera at distance 13
 * looks over them — PLAN.md §11 M6 note). The beam travels in the y = 2
 * plane; all paths hand-verified and locked by tests/level.test.ts:
 *
 *   Initial (A:30, B:150): emitter → A → fixed pitched C → escapes skyward.
 *   Solution (A:-45, B:45): emitter → A → B → receiver. 12 detents total.
 *   Anti-cheese: the center pillar blocks the would-be 1-bounce solve A:-60.
 */
export const chamber01: LevelDef = {
  name: 'Chamber 01 — Ignition',
  camera: { target: [0, 1.6, 0], distance: 13, yawDeg: 35, pitchDeg: 24, fovYDeg: 60 },
  materials: [
    { id: 'wall', albedo: [0.09, 0.10, 0.12], roughness: 0.85, metallic: 0, emissive: [0, 0, 0], emissiveStrength: 0, reflectivity: 0.04 },
    { id: 'floor', albedo: [0.07, 0.075, 0.09], roughness: 0.45, metallic: 0, emissive: [0, 0, 0], emissiveStrength: 0, reflectivity: 0.07 },
    { id: 'pillar', albedo: [0.11, 0.12, 0.14], roughness: 0.8, metallic: 0, emissive: [0, 0, 0], emissiveStrength: 0, reflectivity: 0.04 },
    { id: 'mirror', albedo: [0.95, 0.97, 1.0], roughness: 0.02, metallic: 1, emissive: [0, 0, 0], emissiveStrength: 0, reflectivity: 0.92 },
    { id: 'chrome', albedo: [0.85, 0.88, 0.90], roughness: 0.08, metallic: 1, emissive: [0, 0, 0], emissiveStrength: 0, reflectivity: 0.85 },
    { id: 'emitterBody', albedo: [0.16, 0.17, 0.20], roughness: 0.4, metallic: 0, emissive: [0.9, 0.4, 0.15], emissiveStrength: 0.35, reflectivity: 0.08 },
    { id: 'receiverDark', albedo: [0.10, 0.06, 0.04], roughness: 0.6, metallic: 0, emissive: [1.0, 0.5, 0.2], emissiveStrength: 0.55, reflectivity: 0.04 },
    { id: 'door', albedo: [0.13, 0.14, 0.17], roughness: 0.35, metallic: 0, emissive: [0, 0, 0], emissiveStrength: 0, reflectivity: 0.08 },
    { id: 'beam', albedo: [0, 0, 0], roughness: 1, metallic: 0, emissive: [1.0, 0.45, 0.15], emissiveStrength: 6, reflectivity: 0 },
  ],
  lights: [
    { kind: 'directional', direction: [-0.3, -1.0, -0.2], color: [0.30, 0.34, 0.45], intensity: 0.55 },
    { kind: 'point', position: [0, 5.2, 0], color: [0.55, 0.65, 0.9], intensity: 2.2, falloffK: 0.05, radius: 0.3 },
  ],
  emitter: { position: [-5.0, 2, -3.5], direction: [1, 0, 0], beamMaterial: 'beam' },
  mirrors: [
    { id: 'A', center: [2.0, 2, -3.5], yawDeg: 30, rotatable: true, halfW: 0.9, halfH: 1.2, material: 'mirror' },
    { id: 'B', center: [2.0, 2, 3.0], yawDeg: 150, rotatable: true, halfW: 0.9, halfH: 1.2, material: 'mirror' },
    // Fixed pitched mirror: catches the initial A:30 beam and throws it out
    // of the open vault top — the failure state reads as light lost skyward.
    { id: 'C', center: [3.4, 2, -4.9], yawDeg: -30, pitchDeg: 40, rotatable: false, halfW: 1.0, halfH: 0.9, material: 'mirror' },
  ],
  receiver: { center: [-2.0, 2, 3.0], radius: 0.45, material: 'receiverDark', litEmissiveStrength: 5 },
  door: { center: [0, 1.5, 5.92], normal: [0, 0, -1], up: [0, 1, 0], halfW: 1.1, halfH: 1.5, slideAxis: 'x', material: 'door' },
  winLight: { position: [-2.0, 3.4, 3.0], color: [1.0, 0.55, 0.25], intensity: 8, falloffK: 0.035, radius: 0.4 },
  rules: { maxBeamBounces: 8, winHoldMs: 200, solutionHint: { A: -45, B: 45 } },
  primitives: [
    { kind: 'plane', normal: [0, 1, 0], d: 0, material: 'floor' },
    // Open-top vault walls (h 3.6).
    { kind: 'quad', center: [0, 1.8, 6], normal: [0, 0, -1], up: [0, 1, 0], halfW: 6, halfH: 1.8, material: 'wall' },
    { kind: 'quad', center: [0, 1.8, -6], normal: [0, 0, 1], up: [0, 1, 0], halfW: 6, halfH: 1.8, material: 'wall' },
    { kind: 'quad', center: [6, 1.8, 0], normal: [-1, 0, 0], up: [0, 1, 0], halfW: 6, halfH: 1.8, material: 'wall' },
    { kind: 'quad', center: [-6, 1.8, 0], normal: [1, 0, 0], up: [0, 1, 0], halfW: 6, halfH: 1.8, material: 'wall' },
    // Center pillar: blocks the A:-60 one-bounce cheese line (level test).
    { kind: 'box', center: [0, 1.4, 0], halfExtents: [0.5, 1.4, 0.5], yawDeg: 0, material: 'pillar' },
    // Emitter housing; the beam origin sits just outside its +x face.
    { kind: 'box', center: [-5.5, 2, -3.5], halfExtents: [0.4, 0.4, 0.4], yawDeg: 0, material: 'emitterBody' },
    // Chrome decor — pure reflection spectacle, out of every beam line.
    { kind: 'sphere', center: [-4.2, 0.9, -0.5], radius: 0.9, material: 'chrome' },
    { kind: 'sphere', center: [4.6, 0.55, 4.6], radius: 0.55, material: 'chrome' },
  ],
};
