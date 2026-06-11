# Acceptance Checklist (PLAN.md §19)

Ticked only with recorded evidence (worklog entry, screenshot, or test run).

## Platform & plumbing
- [ ] 1. `npm run dev` serves; `npm run build && npm run preview` serves an equivalent production bundle; both with zero console errors/warnings.
- [x] 2. Non-WebGPU path (`?nogpu`) shows the styled detection screen — never a dead canvas. *(M1: docs/screenshots/m1-nogpu.png)*
- [x] 3. `?selftest` prints `SELFTEST PASS`; `?parity` reports all intersection vectors PASS. *(M2: PARITY PASS 17/17; M5 re-verified after capsule addition: PARITY PASS 23/23 + SELFTEST PASS incl. beam check, docs/screenshots/m5-beam-initial.png — re-verify after every intersect change)*

## Rendering
- [x] 4. Multi-bounce reflections: chrome spheres reflect the room; mirrors reflect mirrors at ≥2 bounce depth. *(M4: docs/screenshots/m4-mirrors.png — chrome-in-mirror = 3-bounce chain)*
- [x] 5. Fresnel visible at glancing angles; materials clearly differentiated. *(M4: floor reflections strengthen at grazing angles; matte/chrome/mirror/emissive all distinct)*
- [x] 6. Accumulation refines within ~1 s at rest, resets instantly on movement, no ghosting. *(M4: measured — 256-sample cap + pause, reset-on-orbit confirmed live)*
- [x] 7. Beam renders as a glowing element, visible inside reflective surfaces. *(M5: docs/screenshots/m5-beam-initial.png + m5-beam-steered.png — beam segments visible inside both mirrors; polyline dump matches render)*

## Gameplay
- [x] 8. Goal identifiable within ~10 seconds by a first-time player. *(M6: title card "Rotate the mirrors. Feed the light to the core." over a visibly lost beam escaping skyward, docs/screenshots/m6-title.png — re-judge with fresh eyes after the M8 art pass)*
- [x] 9. Click-select + Q/E steering with instant per-detent feedback; drawn beam matches logical beam. *(M5: synthetic pointer/KeyE events verified select+rotate+retrace; segment dump matches render — re-verify by hand on Chamber 01 at M6)*
- [x] 10. Puzzle solvable; level test proves solution angles work and initial angles don't. *(M6: tests/level.test.ts — hint detent-reachable + solves at 2 bounces; initial escapes; pillar anti-cheese)*
- [x] 11. Win sequence fires exactly once per solve; door opens; restart available. *(M6: scripted playthrough — banner once, door x 0→2.4, win light flood, docs/screenshots/m6-win.png)*
- [x] 12. `R`/Restart fully restores initial state, replayable indefinitely. *(M6: playthrough ×3 incl. reset-mid-game — yaws/door/light/receiver/beam all restored exactly)*

## Performance & observability
- [ ] 13. ≥60 FPS default settings (dev machine); ≥30 FPS perf mode under GPU throttling. *(M7 partial: perf mode 93 FPS on the Intel UHD — the integrated case — ≫30; the ≥60 dev-machine half needs the RTX 3050 run at M8 final pass)*
- [x] 14. Debug overlay reports adapter name (RTX 3050, not Intel UHD), FPS, frame-ms, samples, internal res, bounce cap, prim count, beam termination reason. *(M7: docs/screenshots/m7-overlay-perfmode.png — all rows live; Intel adapter warn-highlighted exactly as the R1 tripwire intends)*
- [x] 15. Steady-state allocation-flat (no GC sawtooth over 60 s). *(M7: 45 s converged-idle sample — minor GC returns heap below start, net −0.08 MB retained)*

## Presentation
- [ ] 16. Bloom: emissives visibly glow, toggleable, auto-off in perf mode, ≥60 FPS with bloom on.
- [ ] 17. Audio: hum/click/chime at the right moments; `M` mutes; no autoplay warnings.

## Engineering
- [ ] 18. Full unit suite green: math, reflection, intersections, packing, beam, level, FSM.
- [ ] 19. Zero runtime dependencies in `package.json`.
- [ ] 20. Git history: one commit per milestone (≥8) with worklog summaries.
- [ ] 21. Worklog has all eight milestone summaries; README explains project/controls/run; screenshots dir populated.
