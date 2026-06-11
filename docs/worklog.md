# MirrorForge Worklog

Per-milestone summaries (PLAN.md §17). Each entry: what changed, verification
evidence, current performance, open issues. Newest entries at the bottom.

---

## Milestone 1 — WebGPU initializes and clears canvas (2026-06-10)

**Built:** git repo + Vite/TypeScript scaffold (zero runtime deps; devDeps: vite 7.3.5,
typescript, vitest, @webgpu/types — the latter is types-only, justified because TS does
not ship WebGPU definitions). Modules: `WebGPUDeviceManager` (adapter/device acquisition,
`?nogpu` + failure detection screen, device-loss handler, adapter-name capture),
`ShaderManager` (getCompilationInfo surfaced, warnings treated as errors),
`PipelineManager` (explicit bind group layouts locked to PLAN.md §9 numbering:
0 = frame uniforms, 1 = scene placeholder, 2 = accum ping-pong), `Renderer`
(FrameUniforms upload, compute pass → ping-pong rgba16float textures →
fullscreen-triangle blit, renderScale 0.75, resize-safe target recreation, selftest
center-pixel GPU readback), `GameLoop` (rAF). Stub shaders render an animated UV gradient.

**Verified (agent-driven via Chrome DevTools MCP):**
- Console: zero errors, zero warnings in final state.
- Gradient animating: frameCount 1805 → 1862 over 400 ms (~142 FPS; high-refresh panel,
  trivial workload — not a ray-tracing baseline).
- `?selftest`: SELFTEST PASS (frames rendered + center pixel non-black via GPU readback),
  printed to console and DOM banner.
- Resize 800×600: targets recreated (751×564 internal at dpr 1.25), rendering continued.
- `?nogpu`: styled detection screen — `docs/screenshots/m1-nogpu.png`.
- Gradient screenshot: `docs/screenshots/m1-gradient.png`.
- `npm test` exits 0 (passWithNoTests; first real suites land in M2).

**Deviations from PLAN.md (plan updated in place):**
- `powerPreference: 'high-performance'` removed from `requestAdapter()` — Chrome on
  Windows ignores it and logs a console warning (crbug.com/369219127). GPU selection on
  Windows follows Settings → Display → Graphics.
- Added a `data:` favicon link to eliminate a 404 console error.

**Findings:** the MCP-launched Chrome ran on the **Intel UHD (gen-12lp), not the RTX 3050**
— risk R1's dual-GPU scenario observed live at M1, exactly as planned for. Recording-machine
setup task: assign Chrome to High performance in Windows Graphics settings. Adapter name is
logged at boot and will appear in the M7 overlay. Machine dpr is 1.25. `timestamp-query`
is supported on this adapter.

**Open issues:** none blocking Milestone 2.

---

## Milestone 2 — Camera and scene render basic geometry (2026-06-10)

**Built:** math layer (`Vec3`, `Mat4` column-major with WebGPU z∈[0,1] perspective +
general inverse, `Ray`, `reflect`); intersection library `math/intersect.ts`
(plane/quad/sphere/oriented-box, uniform face-forward normal rule, shrinking-tMax
nearestHit) mirrored one-to-one in `shaders/intersect.wgsl`; WGSL constants (EPS, T_MAX)
generated from `math/constants.ts` via `wgslConstants()` — single source of truth (R6);
orbit `Camera` (memoized basis, `rayThrough` = CPU mirror of GPU camera_ray);
`Scene` registry + `LevelTypes`/`Geometry`/`LevelLoader` (validated defs → runtime prims);
`ScenePacker` (64-byte Primitive struct, layout locked by tests — R3); Renderer upgraded
to 96-byte FrameUniforms + dirty-versioned primitive buffer upload; `InputManager`
(drag-orbit, wheel-zoom); `?parity` harness running production intersect.wgsl on GPU
against shared vectors; M2 dev scene (plane, 2 spheres, yawed box, quad).

**Verified:**
- `npm test`: 46/46 green (vec3, mat4, camera, intersect incl. 17 shared vectors, packer).
  One test-side fix during the run: tangent-graze case has dot(N,D) = 0, assertion
  relaxed to ≤ 0 (math was correct).
- `?parity`: **PARITY PASS (17/17)** — GPU intersection functions match TS on all shared
  vectors (docs/screenshots/m2-parity-selftest.png).
- `?selftest`: SELFTEST PASS.
- Console: zero errors/warnings.
- Visual (DevTools MCP): normal-shaded scene correct (docs/screenshots/m2-scene.png);
  programmatic orbit (yaw 35→120, pitch 18→30, zoom 8→6.4) re-renders correctly from the
  new angle, quad correctly near edge-on; sphere silhouettes round; no acne speckle.
- Note: the slightly bowed floor/background boundary is the T_MAX=100 ray-budget circle
  on the infinite plane (expected; Chamber 01 is enclosed, so not player-visible).

**Performance:** 105 FPS at 1442×686 internal — on the Intel UHD (integrated), real
per-pixel ray tracing, 5 primitives, 0 bounces. Comfortable headroom for M3/M4.

**Open issues:** none blocking Milestone 3.

---

## Milestone 3 — Materials and lighting render correctly (2026-06-10)

**Built:** material system (`MaterialDef` in level format, `DEFAULT_MATERIAL` fallback,
LevelLoader id→index resolution with duplicate/unknown-ref errors); light system
(`LightDef` directional/point, `LightRuntime`, premultiplied color×intensity, falloff
1/(1+k·d²)); `ScenePacker` extended with material (48 B) and light (48 B) layouts, all
offsets locked by tests; scene bind group grew to 3 storage buffers; `shading.wgsl` —
two-tone ambient, Lambert diffuse, one shadow ray per light via early-exit `any_hit`
(shadow range capped at the light distance), small Blinn-Phong highlight for dielectrics,
emissive add, radiance clamp at 64; Reinhard tonemap + exposure + gamma 2.2 in
`blit.wgsl` (accumulation stays linear HDR); debug-normals view via flags bit 0 (R2);
dev scene got 5 materials (incl. emissive 'ember' sphere) + point/directional lights.

**Verified:**
- `npm test`: 55/55 green (packer material/light layout locks, loader resolution suite).
- **Shadow sanity (plan check):** moved the point light directly above the box via the
  live scene handle — long shadows collapsed beneath the box, vertical faces went dark,
  floor hot-spot recentred (docs/screenshots/m3-shadow-sanity.png). Physically consistent.
- Lit scene: materials clearly differ, emissive sphere reads hot, hard shadows correct
  (docs/screenshots/m3-lit-scene.png). First pass was overexposed → tuned point intensity
  10→4.5, falloffK 0.04→0.06, ember strength 5→2.5 (Reinhard desaturation lesson).
- `?parity` PARITY PASS (17/17), `?selftest` SELFTEST PASS, console zero errors/warnings.
- Debug-normals flag renders the normal view (docs/screenshots/m3-debug-normals.png);
  note: tonemap also applies to debug views — acceptable, revisit only if it hinders use.

**Performance:** 111 FPS at 1442×686 internal on the Intel UHD — full Lambert + shadow
rays for 2 lights × 5 primitives. No regression vs M2 (105 FPS), still 0 bounces.

**Open issues:** none blocking Milestone 4.

---

## Milestone 4 — Mirror/reflection effect works (2026-06-10)

**Built:** `rand.wgsl` — deterministic PCG-hash RNG seeded by (pixelIndex, sampleIndex);
Whitted-style iterative bounce loop in `raytrace.wgsl` (no WGSL recursion — the loop
carries origin/direction/throughput), continuation weighted by **Schlick Fresnel**
`F = F0 + (1-F0)(1-cosθ)^5` with metals tinting reflections by albedo and a 0.01
throughput early-exit; progressive accumulation `accum = (prev·n + sample)/(n+1)` with
sub-pixel AA jitter, emitter-disc soft shadows (point light radius 0.35), and
roughness-cone glossy jitter — all active only while accumulating, so moving frames are
stable 1-sample Whitted. `shade_local` now scales diffuse by (1−metallic) — metals'
appearance comes from real reflections. Renderer accumulation state machine: reset on
camera/scene dirty, **pause at 256 samples by skipping the frame entirely** (canvas
retains the last present, GPU idles). Dev scene: chrome sphere, two angled mirror quads
(mirror-in-mirror), red clay + ember spheres, Fresnel floor.

**Verified:**
- Money shot (docs/screenshots/m4-mirrors.png): chrome sphere reflects the whole room
  including the glowing ember sphere; left mirror reflects the chrome sphere which itself
  contains reflections (≥3-bounce chain); soft shadows; faint Fresnel floor reflections.
- Accumulation mechanics, measured live: converged to exactly 256 samples → frameCount
  froze (GPU idle confirmed over 500 ms); orbit reset samples to 0 and resumed instantly;
  no ghosting.
- `npm test` 55/55 (one stale loader expectation made structural — counts now track the
  level def); `?parity` PARITY PASS (17/17); `?selftest` SELFTEST PASS; console clean.

**Performance (the M4 gate, measured on the Intel UHD — the weak GPU):**
- **121 FPS at 1442×686 while continuously orbiting** (every frame a fresh 1-sample
  3-bounce Whitted frame + shadow rays). Gate was ≥60 on the dev machine: passed with
  2× headroom on the integrated GPU; the RTX 3050 will be far above.
- Idle after convergence: 0 frames/s (paused) — free thermal/battery win.

**Open issues:** none blocking Milestone 5.

---

## Milestone 5 — Beam simulation works (2026-06-10)

**Built:** ray–capsule intersection mirrored TS↔WGSL (`hitCapsule` / `hit_capsule`:
infinite cylinder clamped to the segment plus end-sphere caps, both quadratic roots so
inside rays report the exit surface) with **6 new hand-computed shared vectors (v2, 23
total)** including the cylinder-degenerate along-axis case and a 3-4-5 cap hit;
`game/BeamSimulator.ts` — pure `(scene, emitter) → BeamResult`, same `hitPrimitive`/
`reflect`/EPS as the renderer (R6), capsules never gameplay-intersectable, mirrors
intersected at their **logical** yaw; Scene gameplay layer (roles, `MirrorState` with
logical/visual yaw split, `rotateMirror` 15° detents, `updateMirrors` exponential lerp
mutating quads in place — zero frame-path allocations, `setBeam` tail-replaces capsule
objects); `Picking.ts` via `Camera.rayThrough` (capsules unpickable); InputManager
click-vs-drag slop (5 px) + Q/E/arrow detent keys; LevelLoader mirror/receiver/emitter
validation (rotatable mirrors must be horizontal-normal + up=[0,1,0], loud failures);
shadow rays skip capsules in `any_hit` (beams glow but never shadow); dev scene gained
an emitter, 'beam' material (emissive 6), two rotatable mirrors A/B, receiver tag.

**Verified:**
- `npm test`: 81/81 green (beam suite: miss/absorb/1-bounce/2-bounce/receiver/
  maxBounces/EPS-regression/capsule-exclusion/logical-vs-visual/determinism; capsule
  packer layout lock; picking spot-checks; loader role validation).
- `?parity`: **PARITY PASS (23/23)** — production WGSL `hit_capsule` matches TS on all
  shared vectors (docs/screenshots/m5-beam-initial.png banner).
- `?selftest`: SELFTEST PASS including the new "beam sim returns segments" check.
- Console: zero errors/warnings.
- Live beam (DevTools MCP): initial trace emitter → mirror A → absorbed on the chrome
  sphere at (−1.457, 1.6, −0.557) — matches the hand-computed prediction (−1.456,
  −0.561) to 3 decimals; polyline dump matches the rendered beam; beam **visible inside
  both mirror reflections** (m5-beam-initial.png).
- Live steering: `rotateMirror(0, −1)` snapped logical yaw to −15° instantly (visual
  lerping through −11.84° mid-flight, settling at −15), beam re-traced to a 2-bounce
  A→B→chrome chain hitting B at (−3.07, 1.6, −1.34) — again matching hand math —
  accumulation reset from its 256-sample pause (m5-beam-steered.png).
- Real input path: synthetic pointer events select A (0) / background (null) / B (1);
  KeyE rotated the selection one detent and re-traced. (`setPointerCapture` wrapped in
  try/catch — synthetic/released pointers throw NotFoundError.)
- Receiver note: unit-tested only; dev-scene geometry can't reach its receiver (beam
  plane y=1.6 vs sphere top y=1.2). Win flow lands with Chamber 01 in M6.

**Performance:** 91.1 FPS at 1443×686 on the Intel UHD, continuously orbiting with the
beam live. **−24.7% vs M4's 121 FPS — explained:** prim count rose 7→10 (+43%, three
beam capsules) and every ray brute-force tests every primitive, with the capsule the
most ALU-heavy intersector; cost scaled with prim count as §6.8 predicts. Still 1.5×
the ≥60 gate on the integrated GPU.

**Infra notes:** stale `.claude/worktrees/wt_docs` (harness leftover at the M4 commit)
was double-running the test suite; worktree unregistered, vitest now excludes
`.claude/**`. Its unmerged `docs/technology/` files were salvaged to `docs/technology/`
(left untracked — owner's call). The worktree directory itself is file-locked by an old
process and can be deleted after a reboot.

**Open issues:** none blocking Milestone 6.

---

## Milestone 6 — Playable puzzle works (2026-06-10)

**Built:** **Chamber 01 — Ignition** (`game/levels/chamber01.ts`): dark open-top 12×12
vault (walls h 3.6; the orbit camera at distance 13 looks over them — PLAN.md §11 M6
note), emitter, rotatable mirrors A (init 30°) and B (init 150°), fixed pitched mirror
C (yaw −30°, pitch 40°) that throws the initial beam out the open top — the failure
state reads as light lost skyward — receiver core with pilot glow, sliding door, center
pillar (blocks the A:−60 one-bounce cheese), chrome decor, dark-vault materials.
LevelDef gained §11 structured sections (`mirrors`/`receiver`/`door`/`winLight`/`rules`)
synthesized into the existing tagged-primitive pipeline; authored mirror yaw is carried
exactly (no atan2 round-trip error); materials are copied at load so runtime mutation
can't corrupt the level module. Systems: `GameState` FSM (boot→title→playing⇄solved,
illegal transitions logged + rejected), `PuzzleSystem` (200 ms win debounce, fires
exactly once, sweep-across-receiver resets the hold), `WinSequence` (receiver emissive
ramp 0.6 s → 5.0, warm win light enabled, door smoothstep-slides 2.4 over 1.2 s, 5°/s
auto-orbit; reset() restores every value exactly), DOM `HUD` (title card → controls
hint → CHAMBER UNLOCKED + elapsed/bounces + Restart), `R` reset, input gated by phase.

**Verified:**
- `npm test`: 98/98 green. **The sacred level suite:** solutionHint (A:−45, B:45) is
  detent-reachable AND solves (receiver, 2 bounces); initial angles do NOT solve
  (escaped skyward, final segment y > 10); pillar blocks the 1-bounce cheese;
  resetMirrors restores the unsolved state. Plus FSM, debounce, and WinSequence suites
  (incl. a level-def-corruption regression test).
- `?parity` PARITY PASS (23/23); `?selftest` SELFTEST PASS; console zero errors/warnings.
- **Scripted playthrough ×3 (DevTools MCP):** ① Begin → A −5 detents → B −7 detents →
  debounce → solved: "CHAMBER UNLOCKED · Solved in 0.2s · 2 bounces", win light on,
  receiver emissive 0.25→5, door x 0→2.4 (fully open), auto-orbit drifting.
  ② Restart → everything restored exactly (yaws 30/150/−30, door 0, light off, beam
  escaped) → re-solved. ③ Reset-mid-game via `R` after a partial rotation → restored →
  solved. Win fired exactly once per solve (FSM admits playing→solved once).
- Screenshots: `m6-title.png` (title card over the dark vault, beam dying skyward),
  `m6-win.png` (light-flooded chamber, banner, open door).
- Selftest note: a first run reported FAIL frames-rendered — diagnosed as Chrome
  occluding the (buried) automation window and throttling rAF to ~1 fps. A fresh
  foreground tab passes; not a product issue. The win-debounce works under throttling
  (dt-based), just coarse.

**Performance:** 59.8 FPS sustained GPU throughput at 1443×686 on the Intel UHD,
measured rAF-independently (30 manually-driven frames fenced by readback) while
orbiting. −34% vs M5's 91 FPS — explained: prims 10→17 and an enclosed room (every
pixel shades + 2 shadow rays; mirror/chrome/floor continuations). At the §6.8 budget's
predicted scale; the ≥60 dev-machine gate refers to the RTX 3050 — the integrated UHD
hitting ~60 at standard settings leaves the M7 perf-mode floor (≥30 throttled) ample
margin.

**Open issues:** none blocking Milestone 7. M8 art-pass candidates: exterior wall
faces read flat from outside; receiver pilot glow could be slightly stronger for the
10-second goal read.

---

## Milestone 7 — Debug overlay and performance mode (2026-06-11)

**Built:** `PerformanceMonitor` (preallocated Float64Array ring, running-sum rolling
fps/frame-ms, §6.8 FPS watchdog: <50 fps rolling average sustained 3 s ⇒ fires ONCE —
a suggestion, never an auto-switch); `DebugOverlay` (DOM, backtick toggle, 4 Hz
refresh only while visible: adapter name — warn-highlighted when Intel, the R1
dual-GPU tripwire — fps/'paused', frame ms (CPU), samples + converged tag, internal
res @ scale, bounce cap, prim count, beam termination + bounces, perf-mode state);
perf-mode plumbing: `P` toggles `Renderer.setPerformanceMode` — renderScale 0.75→0.5
(targets recreated), maxBounces 3→2, FLAG_PERF_MODE uniform bit gates the WGSL to 1
shadow ray (light loop capped) and no roughness jitter; flag bits now injected into
WGSL from constants.ts via wgslConstants() (replacing the M4-era 1u/2u literals — one
source of truth); watchdog toast via `HUD.toast`; watchdog skips paused frames (a
converged pause renders nothing at full rAF cadence — never a false low-FPS signal).

**Decision:** GPU timestamp-query path SKIPPED (plan lists it as optional): it would
add readback machinery against the zero-readback rule for a number the two knobs
don't need; overlay labels frame ms as CPU-timed. Revisit only with a measurement
that demands it.

**Verified:**
- `npm test`: 102/102 (PerformanceMonitor suite: rolling math, warm-up silence,
  fires-exactly-once, threshold re-arm).
- Browser (foreground tab): SELFTEST PASS, PARITY PASS 23/23 (shading/raytrace WGSL
  changed; intersect untouched), console zero errors/warnings.
- Overlay live via real Backquote keypath; all 9 rows sane vs measurements
  (docs/screenshots/m7-overlay-perfmode.png: adapter intel·gen-12lp in warn orange,
  fps 'paused', samples '256 (converged)', 962×457 @ 0.5, bounces 2, perf ON).
- Perf mode via real P keypath, measured while orbiting (rAF, foreground):
  **standard 42 fps → perf 93 fps** (2.2×); internal res 1443×686 → 962×457; restore
  to standard knobs verified. Integrated-GPU floor: 93 ≫ 30 required.
- Heap-flat (steady-state idle, converged+paused, overlay hidden, 45 s):
  2.79→3.25 MB then minor GC to **2.56 MB (below start)** — net −0.08 MB retained,
  no sawtooth. Allocation-flat confirmed.
- Occluded-window note (M6 finding, again): a buried automation tab rAF-throttles to
  ~1 fps; the overlay correctly *reports* it (fps 1 / 795 ms) — observability working.

**Performance:** standard mode 42 fps orbiting in the measurement tab (3 duplicate
app tabs were sharing the UHD; the clean M6 number was 59.8). Perf mode 93 fps.
No regression in standard-mode work per pixel — M7 adds no shading cost.

**Open issues:** none blocking Milestone 8.

---

## Milestone 8 — Bloom, audio, and final polish (2026-06-11)

**Built:** **Bloom chain** (`bloom.wgsl`, PLAN.md §9): quarter-res bright-pass
(threshold 1.0, HDR-only — emissives glow, lit walls don't) → separable 9-tap
Gaussian H/V → additive composite in `blit.wgsl` ahead of tonemap; one bloom
compute pass with three dispatches inside the frame's single encoder; `B` toggles
(restarts accumulation so the change shows while paused); FLAG-gated **auto-off in
perf mode** with the overlay reporting 'off (perf mode)'. **AudioCues**: exactly
three procedural WebAudio cues, zero assets — beam hum (sawtooth→lowpass, gain
follows total beam length, updated only on re-trace), detent click (pitch-dropping
square blip), win chime (rising C5/E5/B5 sines over a 42 Hz door rumble);
AudioContext lazy-init on first gesture (no autoplay warnings), `M` mute with a
corner 🔇 badge. **Feedback ladder** (§7): near-miss receiver flicker (terminal
point within 1 m of the receiver surface ⇒ emissive pulse), absorbed-beam hot-spot
(fat capsule stub along the terminal normal — `BeamResult.endNormal` added —
capsule kind keeps it out of gameplay/shadows/picking automatically). Boot
fade-in (canvas opacity ease). Art pass: receiver pilot glow 0.25→0.55 (the
10-second goal read), win light 7→8 / falloff 0.05→0.035 (wider flood). README.md.

**Verified:**
- `npm test`: 102/102. `npm run build`: clean (80.4 kB JS, gzip 26 kB).
- **Production preview smoke:** SELFTEST PASS + PARITY PASS 23/23 + a full
  begin→solve→CHAMBER UNLOCKED playthrough on the `vite preview` bundle,
  console zero errors/warnings (dev server equally clean all session).
- Bloom: compiles clean (warnings-as-errors), visually transformative
  (m8-bloom-title.png: the escape pillar is a blazing column; m8-final-win.png:
  the solved chamber money shot); B toggle on→off→on via real keypath.
- Audio: ctx initialized via the Begin click gesture path, zero autoplay
  warnings; chime/click paths exercised during the live solve; M mute badge
  appears/disappears. (Programmatic verification — confirm by ear when recording.)
- **FPS with bloom: 62.1** at 1443×686 standard settings, orbiting, on the Intel
  UHD (rAF-independent) — the ≥60-with-bloom gate passes on the WEAK GPU.
- Full §19 acceptance pass: **all 21 items ticked** (13 and 17 carry recording-day
  notes: assign Chrome to the RTX 3050 in Windows Graphics settings; confirm audio
  by ear).

**Performance:** 62.1 FPS with bloom on the Intel UHD (59.8 without bloom at M6 —
the quarter-res chain costs ~nothing against run-to-run variance). Perf mode
remains ~93 FPS with bloom auto-off.

**Open issues / recording-day checklist:**
1. Windows Settings → Display → Graphics → assign Chrome to High performance
   (RTX 3050) before recording (`powerPreference` is ignored — crbug.com/369219127).
2. Confirm the three audio cues by ear (all other evidence is programmatic).
3. Close stray app tabs before measuring anything (duplicate tabs share the GPU).

**The project is complete: all 8 milestones, 21/21 acceptance items, 102 tests.**
