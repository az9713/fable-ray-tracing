# 02 — Milestone Chronicle

> The eight‑milestone build of MirrorForge, one section at a time: what shipped, what broke, what it cost in frames per second. Usage/token figures are owned by [`03-token-economics.md`](./03-token-economics.md) — this document references the 5‑hour‑window annotations only for color.

Every milestone is one git commit whose message body *is* its worklog entry, and every milestone passed the same gate: `npm test` green, `?selftest` PASS, `?parity` PASS where intersection code changed, a clean console in a real browser, screenshots, an FPS measurement, and an explanation for any regression.

The three formulas that run through all eight:

```
P(t) = O + tD                          ray
R    = D − 2·(D·N)·N                    reflection
F    = F₀ + (1 − F₀)(1 − cosθ)⁵        Schlick Fresnel
```

---

## Milestone 0 — Planning (before any code)

Not a code milestone, but the most consequential phase. Out of `PROMPT.md` came the 814‑line `PLAN.md`, the `grill-me` decision log, and the `CLAUDE.md` rulebook. The cost lesson landed here too: planning alone — pure `xhigh` reasoning producing a single design document — drove the rolling 5‑hour usage window to **100% (capped)** before one line of MirrorForge existed. (See doc 03.)

---

## Milestone 1 — WebGPU initializes and clears canvas
**`bb5ae1f`**

**Shipped:** a git repo + Vite/TypeScript scaffold with *zero runtime dependencies*; a `WebGPUDeviceManager` (adapter/device acquisition, device‑loss handling, a styled `?nogpu` detection screen so an unsupported browser never sees a dead canvas); a `ShaderManager` that surfaces `getCompilationInfo()` and treats warnings as errors; a compute → ping‑pong `rgba16float` texture → fullscreen‑triangle blit pipeline rendering an animated UV gradient at the plan's 0.75 render scale; and a `?selftest` boot mode that proves the GPU actually wrote pixels via a `copyTextureToBuffer` → `mapAsync` center‑pixel readback.

**The find that shaped everything after:** the MCP‑launched Chrome ran on the **Intel UHD integrated GPU, not the RTX 3050** — risk R1's dual‑GPU scenario, live, on milestone one. Worse, `powerPreference: 'high-performance'` is **silently ignored by Chrome on Windows** (crbug.com/369219127); it just logs a warning. The fix isn't code — it's assigning Chrome to the discrete GPU in Windows Graphics settings. The adapter name was wired to be logged at boot and (later) shown in the debug overlay, turning an invisible failure into a visible one.

The annotation under this milestone — *"Milestone 1 takes 42% in < 30 minutes !! stop it"* — is the first sign the developer noticed what `xhigh` costs.

---

## Milestone 2 — Camera and scene render basic geometry
**`b4e7482` · 105 FPS**

**Shipped:** the math layer (`Vec3`, column‑major `Mat4` with a WebGPU `z∈[0,1]` perspective and a general inverse, `Ray`, `reflect`) with unit tests; the intersection library `math/intersect.ts` (plane / quad / sphere / oriented box, with a uniform "flip the normal toward the ray" rule) mirrored one‑to‑one into `shaders/intersect.wgsl`; an orbit `Camera` whose `rayThrough()` is the exact CPU mirror of the shader's `camera_ray()`; the `Scene` registry and `ScenePacker` with a **64‑byte primitive struct whose layout is locked by unit tests** (risk R3 — the classic silent‑corruption bug); and the **`?parity` harness**, which on its first run reported **PARITY PASS 17/17**.

This milestone established the R6 defense in working form: one dispatch simultaneously validated the byte layout (R3) and the intersection math (R6). A normal‑shaded 3D scene — sphere, box, quad, plane — appeared and orbited correctly from every angle. Annotation: *"28% used for milestone 2."*

---

## Milestone 3 — Materials and lighting render correctly
**`74bfbb1` · 111 FPS**

**Shipped:** a material table and a light system (point + directional, with color×intensity *premultiplied at pack time* so the shader only ever sees radiance); Lambert diffuse with **one shadow ray per light**; a deliberately small Blinn‑Phong highlight for dielectrics; emissive support; and a Reinhard tonemap + exposure + gamma 2.2 in the blit, with the accumulation buffer kept in linear HDR.

**The subtle correctness fix:** a shadow ray's far limit is the *light distance*, not `T_MAX` — otherwise geometry *behind* a point light would cast shadows on surfaces in front of it. The kind of bug that reads as "lighting feels wrong" for days. The shadow‑sanity check was done live in the browser: moving the point light directly above the box collapsed its shadow to beneath it and darkened its vertical faces, exactly as physics demands.

**The lesson:** the first lighting pass was overexposed — Reinhard desaturates anything pushed far above 1.0, washing the scene pastel. Fixed by tuning intensities down, a lesson explicitly banked for when bloom arrived in M8. Annotation: *"58% for both milestone 2,3."*

---

## Milestone 4 — Mirror/reflection effect works
**`1abd51e` · 121 FPS — "the signature moment"**

**Shipped:** the **Whitted bounce loop**. WGSL forbids recursion, so the classic recursive tracer becomes an *iterative loop carrying (origin, direction, throughput)* — throughput multiplies by **Schlick Fresnel × tint** at each mirror, with a 0.01 early‑exit when the remaining energy stops mattering. Metals tint their reflections by albedo; dielectrics reflect white. On top: **progressive accumulation**, `accum = (prev·n + sample)/(n+1)`, fed by *deterministic* PCG‑hash jitter rather than Monte‑Carlo randomness — sub‑pixel AA, emitter‑disc soft shadows, and roughness‑cone gloss, **all gated on the accumulate flag** so that while you orbit, every frame is a clean 1‑sample Whitted image (zero shimmer), and the instant you stop it converges over ~1 second. Capped at 256 samples, then the GPU *pauses* — idle costs nothing.

The result is the screenshot‑worthy moment the plan gated on: the chrome sphere mirrors the entire room including the glowing ember, and the angled mirrors reflect each other — a ≥3‑bounce light chain. 121 FPS while *continuously orbiting* on the integrated GPU, double the ≥60 gate.

Annotations: *"61% → 90% for Milestone4"*, *"reset in 1hr 8min"*, and the wry *"nothing like van zyls"* — the developer measuring his own burn rate against the demo that inspired the experiment.

---

## Milestone 5 — Beam simulation works
**`9c4d359` · 91 FPS**

**Shipped:** **ray–capsule intersection**, mirrored TS↔WGSL (infinite cylinder clamped to the segment + two end‑sphere caps, both quadratic roots so inside‑rays report the exit surface), with **6 new hand‑computed shared vectors** bringing the parity set to **23** — including the cylinder‑degenerate along‑axis ray and a 3‑4‑5 cap hit. Then the heart of the milestone: a **pure‑function `BeamSimulator`**, `(scene, emitter) → BeamResult`, using the *same* `hitPrimitive` / `reflect` / `EPS` as the renderer — capsules never gameplay‑intersectable, mirrors intersected at their **logical** yaw. A `Scene` gameplay layer split each mirror into a **logical yaw** (gameplay truth, detent‑snapped) and a **visual yaw** (lerped for the render), with `setBeam` tail‑replacing the capsule objects so non‑beam indices never move. `Picking` reuses `Camera.rayThrough`, and shadow rays skip capsules so beams glow without casting shadows.

**The proof that the R6 defense works:** the live, rendered beam matched the *hand‑computed* hit points to **three decimal places**, twice — at the initial trace and after a steering detent.

91 FPS (−24.7% vs M4), and the agent **explained the regression** rather than hiding it: prim count rose 7→10, and the capsule is the most ALU‑heavy intersector in a brute‑force loop. Still 1.5× the gate.

**Bonus war story:** a stale `.claude/worktrees/wt_docs` worktree — left by a *background agent* that had been spun up earlier — was silently double‑running the test suite. The agent diagnosed it, unregistered the worktree, configured vitest to exclude `.claude/`, and *salvaged* the background agent's unmerged 9‑file technology guide (committed separately as `1efefe6`).

---

## Milestone 6 — Playable puzzle works
**`cfc358f` · 914 insertions (largest commit) — "the game exists"**

**Shipped:** **Chamber 01 — Ignition**, a dark, open‑top 12×12 vault (the camera looks *over* the walls; a ceiling would occlude the orbit view). The full game loop arrived: a `GameState` FSM (`boot → title → playing ⇄ solved`, illegal transitions logged and rejected); a `PuzzleSystem` with a **200 ms win debounce** so a beam swept across the receiver mid‑rotation can't flicker‑win; a `WinSequence` (receiver emissive ramp, a warm win‑light flood, a smoothstep door slide, a 5°/s cinematic auto‑orbit, and an *exact* reset); and a DOM `HUD` (title card → controls → "CHAMBER UNLOCKED" + elapsed/bounces + Restart).

**The sacred test** (`tests/level.test.ts`, which `CLAUDE.md` forbids breaking): it proves the level is *solvable* — the `solutionHint` angles **A:−45 / B:45** are reachable in whole 15° detents *and* drive the beam into the receiver at 2 bounces — and that the **initial** angles do *not* solve (the beam escapes skyward off the fixed pitched mirror C, the failure‑state visual), and that the center pillar blocks the would‑be 1‑bounce cheese line. The puzzle can never silently break.

Verified with a **scripted DevTools playthrough ×3**, including reset‑mid‑game.

**The find:** an early `?selftest` reported FAIL on "frames rendered" — diagnosed not as a bug but as Chrome **throttling `requestAnimationFrame` to ~1 fps for an occluded automation window**. The renderer was fine; a foreground tab passed. The lesson — *never measure FPS through rAF in a buried window* — paid off immediately in M7.

---

## Milestone 7 — Debug overlay and performance mode
**`043a4fa` · standard 42 → perf 93 FPS**

**Shipped:** a `PerformanceMonitor` built on a **preallocated ring buffer with a running sum** (zero allocations in the frame path), feeding an FPS **watchdog that *suggests* performance mode once and never auto‑switches** — predictability over magic — and which *excludes paused frames* so a converged idle can never masquerade as low FPS. A DOM `DebugOverlay` (backtick toggle) surfaces the **GPU adapter name with an Intel warn‑highlight** (the R1 dual‑GPU tripwire made visible), plus FPS, frame‑ms, samples, internal resolution, bounce cap, prim count, and beam termination reason. **Performance mode** (`P`) drops render scale to 0.5, bounces to 2, and shadow rays to 1 via a `FLAG_PERF_MODE` uniform bit.

Standard 42 → perf **93 FPS** (2.2×) on the integrated GPU; the ≥30 perf‑floor demolished. Heap‑flat over 45 seconds of converged idle confirmed the no‑allocation rule.

**A scope decision, recorded honestly:** the *optional* GPU timestamp‑query path was **skipped** — it would add readback machinery against the project's zero‑readback rule for a number the two performance knobs don't need. The overlay labels frame‑ms `(cpu)`. This is the discipline of *not* building something, with a stated reason. Annotation: *"18%"* — by far the cheapest milestone.

---

## Milestone 8 — Bloom, audio, and final polish
**`a42cf11` · 62.1 FPS with bloom — "the demo ships"**

**Shipped:** the **bloom chain** — a quarter‑res bright‑pass (HDR threshold 1.0, so only emissives glow, never lit walls) → separable 9‑tap Gaussian (H then V) → additive composite in the blit ahead of tonemapping; `B` toggles it, and it's force‑disabled in performance mode. `AudioCues` delivers exactly **three procedural WebAudio cues** with zero asset files (a beam hum whose gain follows beam length, a detent click, a win chime over a door rumble), lazy‑initialized on the first user gesture so there are no autoplay warnings, with `M` mute and a corner badge. The feedback ladder filled in: near‑miss receiver flicker (beam dies within 1 m of the core) and an absorbed‑beam hot‑spot. Plus a boot fade‑in, an art‑pass on the dark vault, and the `README.md`.

**The bloom threshold is quiet art direction:** in a Reinhard pipeline only energy above 1.0 survives the bright‑pass, and in this dark vault the *only* things above 1.0 are the beam, the lit receiver, and hot specular highlights — so the glow is semantically meaningful, marking *"this is the light you're steering."*

Verified all the way to a **production build smoke test**: `vite build` clean (80 kB JS), then `vite preview` ran SELFTEST PASS + PARITY 23/23 + a full begin‑to‑win playthrough with a clean console. **62.1 FPS with bloom on** the integrated GPU — the ≥60‑with‑bloom gate passed on the *weak* hardware. **All 21 acceptance criteria met. 102/102 tests.**

Three honest recording‑day caveats were left rather than overclaimed: assign Chrome to the RTX 3050 in Windows Graphics settings; confirm the three audio cues by ear (all other evidence is programmatic); close stray tabs before measuring.

---

## The shape of the whole

| M | Commit | What it proved | FPS |
|---|---|---|---|
| 1 | `bb5ae1f` | WebGPU plumbing end‑to‑end | gradient |
| 2 | `b4e7482` | math + CPU/GPU intersection parity | 105 |
| 3 | `74bfbb1` | materials, lighting, shadows | 111 |
| 4 | `1abd51e` | **real multi‑bounce reflections** | 121 |
| 5 | `9c4d359` | the deterministic gameplay beam | 91 |
| 6 | `cfc358f` | **a playable, solvable puzzle** | — |
| 7 | `043a4fa` | observability + performance mode | 42 / 93 |
| 8 | `a42cf11` | **bloom, audio, the shipped demo** | 62 |

Eight milestones, eight commits, one plan, 102 tests, ~4,600 lines of strict TypeScript and WGSL, zero runtime dependencies — and a ray‑traced game that actually plays. What it *cost* to get there is the subject of [`03-token-economics.md`](./03-token-economics.md).
