# 8. Putting It All Together

*Grounded in PLAN §8, §9, §6.8, §10.*

You've now met every technology individually. This chapter assembles them: the
engine's module structure, the strict CPU/GPU division of labor, and a walk through
one complete frame from your mouse moving to new pixels on screen.

## The engine's shape: typed registries, nothing clever

A common temptation in game engines is elaborate architecture — "entity-component
systems" (ECS), scene graphs, event buses. MirrorForge deliberately uses **none of
them** (PLAN §8). The world is only ~30 objects of ~6 well-known kinds, so the
`Scene` is just a set of typed lists: `mirrors`, `staticGeometry`, `lights`, plus
single objects for the `emitter`, `receiver`, `door`, and `camera` (PLAN §8).

The plan's reasoning is worth absorbing: an ECS here would be "résumé-driven
abstraction that delays the demo," and a scene graph adds parent-child hierarchy this
scene doesn't have (nothing is attached to anything) (PLAN §8). The guiding rule from
CLAUDE.md is blunt: *"If a structure feels clever, it's wrong."* Simplicity is a
feature, chosen on purpose.

The engine is then a set of small modules, roughly one file each, named for their
job (PLAN §8). A representative sampling:

| Module | Responsibility |
|--------|----------------|
| `Engine` | The root that owns and boots everything |
| `GameLoop` | The per-frame heartbeat (see below) |
| `WebGPUDeviceManager` | Gets the GPU, handles failure and device loss |
| `Renderer` | Orchestrates each frame: upload → compute → blit |
| `Scene` | The typed registries — the *single source of truth* |
| `Camera` | Orbit state and ray generation |
| `BeamSimulator` | The pure CPU puzzle engine (Chapter 6) |
| `PuzzleSystem` | Watches the beam result; decides win/reset |
| `InputManager` / `Picking` | Mouse/keyboard → meaning; click-to-select |
| `DebugOverlay` / `PerformanceMonitor` | The stats panel and FPS watchdog |
| `HUD` / `AudioCues` | The on-screen text and the three sounds |

### The dependency rule

Modules are layered, and the layering is *enforced* (PLAN §12, §18):

```
math/  ←  engine/  ←  game/
```

`math/` depends on nothing. `engine/` may use `math/` but never `game/`. `game/`
sits on top of both. And `shaders/` mirrors `math/intersect.ts` function-for-
function. This one-directional flow means any piece can be understood with only its
dependencies in view — which also helps an AI agent work on one part without loading
the whole project into its head (PLAN §16 R8).

## The clean split: who owns what

The deepest organizing principle is the division between CPU and GPU (PLAN §9):

- **The CPU owns the truth.** Scene objects, game state, the beam's path, the camera
  — all live on the CPU. This is the authoritative reality.
- **The GPU owns derived pixels.** It takes the CPU's scene and produces the image.
  It computes nothing the game depends on, and — critically — **it never sends data
  back** (PLAN §9). Information flows CPU → GPU, one way.

The only exception is the dev-only parity harness from Chapter 6, which reads back
GPU results purely to *test* that the shader math matches the CPU math (PLAN §9,
§14). In the shipped game, there are zero GPU readbacks.

This split is *why* the game can be unit-tested without rendering a pixel: everything
that decides whether you win lives on the testable CPU side (PLAN §14).

## One frame, start to finish

Here is the full per-frame data flow. The `GameLoop` runs it via the browser's
`requestAnimationFrame` (a callback the browser fires ~60 times a second, synced to
the display) (PLAN §8). Walking it top to bottom (PLAN §8, §9):

1. **Input.** `InputManager` reads any mouse/keyboard/wheel activity and turns it
   into meaning: *orbit the camera*, *select this mirror*, *rotate it +15°*, *reset*.
2. **Mutate truth.** Those events update the camera, or change a mirror's angle, and
   set "dirty" flags marking what changed (PLAN §10).
3. **Re-simulate the beam — only if needed.** If a mirror moved, `BeamSimulator.trace`
   re-runs (pure CPU, Chapter 6) and the `Scene` rebuilds the glowing beam capsules
   from its output. If nothing moved, this is skipped entirely (PLAN §8).
4. **Check the puzzle.** `PuzzleSystem` looks at the beam result; if the beam has held
   on the receiver for 200 ms, it flips the game from *playing* to *solved* and kicks
   off the win sequence (PLAN §7).
5. **Upload what changed.** The `Renderer` sends only the dirty buffers to the GPU via
   `queue.writeBuffer`, and — if the camera or scene changed — **resets accumulation**
   to one sample (PLAN §9, §10).
6. **Compute pass.** The GPU runs the ray tracer, one thread per pixel, blending the
   new sample into the accumulation texture (Chapters 4 & 6).
7. **Bloom pass** *(if enabled)* — the three-step glow (Chapter 7).
8. **Blit pass.** A single fullscreen triangle copies the accumulation texture to the
   canvas, applying exposure, tone mapping, gamma, and the bloom composite (Chapter
   7).
9. **Measure and patch the UI.** `PerformanceMonitor` records timing; the
   `DebugOverlay` and `HUD` update their DOM text.

The plan's one-line summary: *"Strictly one-directional; no subsystem reaches
backward"* (PLAN §8). Input flows to truth, truth flows to the GPU, the GPU flows to
the screen. That predictability is what makes the whole thing debuggable.

> **The idle optimization.** Notice steps 3 and 5 only do work *on change*. When you
> stop interacting, the beam isn't re-traced, buffers aren't re-uploaded, and once
> accumulation reaches 256 samples it *pauses* — so a still scene costs almost
> nothing (PLAN §6.6, §6.8). The engine is busy only when something is actually
> happening.

## Keeping it fast: the performance doctrine

MirrorForge targets **60 frames per second** on the recording laptop's fast GPU, with
a **30 FPS floor** on weak integrated GPUs in performance mode (PLAN §6.8). It hits
that through a few principles:

- **Designed cheap from the start.** ≤64 shapes tested by brute force (no complex
  acceleration structure to build or debug); rays exit early when they hit something
  non-reflective; shadow rays stop at the first blocker (PLAN §6.8, §15).
- **Two tuning knobs, in order.** First **render resolution** (the tracer runs at 75%
  of canvas size by default and the blit upscales — pixel cost is linear, so this is
  the biggest lever), then **bounce count** (3 → 2). Both are adjustable *live* from
  the debug overlay (PLAN §6.8, §15).
- **Measure before optimizing.** Every milestone records its FPS; no optimization is
  made without "a number that demands it" (PLAN §15). A regression over 15% must be
  explained or fixed (PLAN §18).
- **Explicit, not magical, degradation.** If a 60-frame average drops below 50 FPS for
  3 seconds, a watchdog *suggests* performance mode via an overlay toast — it never
  silently lowers quality mid-recording (PLAN §6.8). Predictability beats surprise.

And because that laptop has two GPUs, the debug overlay shows the **active GPU's
name** — so if Chrome silently picked the slow Intel chip, you see it immediately
rather than mistaking it for a performance bug (PLAN §6.8, §16 R1).

---

Next: [Why Eight Milestones?](09-why-eight-milestones.md) — the reasoning behind
building the whole thing in eight ordered, separately-verified stages.
