# 9. Why Eight Milestones?

*Grounded in PLAN §13, §16, §17, §18.*

MirrorForge is not built all at once. PLAN.md breaks the work into **eight ordered
milestones**, and forbids starting milestone N+1 until milestone N is finished,
verified, and committed (PLAN §18). This chapter explains *why* that structure
exists — it's one of the most deliberate decisions in the whole plan — and then walks
the eight stages so you can see the logic of the ordering.

## The core idea: each milestone isolates one way things can break

Graphics-on-the-GPU is uniquely punishing to debug. When a shader is wrong, you
usually get **no error message** — just a black screen or visual garbage, with no
stack trace and no debugger to step through (PLAN §16 R2, R9). If you wrote the
camera, the geometry, the lighting, *and* the reflections all at once and the screen
came up black, you'd have no idea which of the four was at fault.

The milestone ladder solves this by **adding exactly one major capability at a time,
on top of a foundation already proven to work** (PLAN §13). When something breaks, it
is almost certainly in the *one* thing you just added — because everything beneath it
was verified at the previous gate. The plan states the principle directly for
Milestone 1: keep the first shader trivial "so plumbing bugs surface against the
simplest possible shader" (PLAN §13 M1).

So the eight milestones are really an ordering of **risk**: get the hardest-to-debug,
most-foundational machinery working and verified first, then layer richer behavior on
a trusted base.

## What every milestone must deliver

The structure is identical for all eight, which is part of its power (PLAN §13, §17,
§18). Each milestone:

- ends with **something visible** — you can *see* it worked, not just believe it;
- has a hard **done-gate** — specific criteria that must be met before moving on;
- is **verified in a real browser** by the agent (read the console for errors, run
  the `?selftest` and `?parity` checks, capture a screenshot to `docs/screenshots/`);
- records a **worklog summary** (what changed, the verification evidence, the current
  FPS, open issues) in `docs/worklog.md`;
- and is captured in **exactly one git commit** whose message *is* that summary.

This makes the git history a sequence of eight known-good, fully-verified states
(PLAN §18). It also serves a subtler purpose: it's the project's *memory*. A long
build (especially an AI-driven one) risks losing track of context; the worklog and
the per-milestone commits are durable external memory the builder can return to
(PLAN §16 R8, §17).

## Why *eight*, specifically — the natural seams

The number isn't arbitrary; it falls out of the natural dependency layers of the
system. You can't light a scene you can't draw; you can't reflect light you haven't
lit; you can't run a puzzle without a beam; you can't measure performance of a game
that doesn't exist yet. Each milestone is the smallest chunk that produces a
*meaningful, visible* result while depending only on the milestones before it:

```
1  Plumbing          (can the GPU put any pixel on screen at all?)
2  Geometry          (can we see correct 3D shapes from any angle?)
3  Light             (do the shapes get lit and shadowed correctly?)
4  Reflection        (the signature mirror effect — the showcase moment)
5  The beam          (the gameplay simulation, drawn and steerable)
6  The game          (level, win condition, door, HUD — it's playable)
7  Observability     (debug overlay + performance modes)
8  Presentation      (bloom, audio, art polish — the finished demo)
```

Milestones 1–4 build the **renderer** (looks). Milestone 5 bridges to **gameplay**.
Milestone 6 makes it a **game**. Milestones 7–8 make it **shippable and beautiful**.
Notice the deliberate ordering choice: the *impressive* reflection effect (M4) comes
*before* any gameplay, because if the renderer can't produce a "screenshot-worthy"
image, the entire showcase premise fails — better to find that out at milestone 4
than milestone 8 (PLAN §13 M4, §16 R10).

## The eight milestones in brief

Each entry below gives the goal, the visible result that proves it, and *why it sits
where it does in the order*. (The repository is currently through Milestone 4.)

### Milestone 1 — WebGPU initializes and clears the canvas
**Goal:** project scaffold; acquire the GPU; render a trivial animated gradient via
the full compute → texture → blit path; show the "unsupported browser" screen when
WebGPU is absent.
**Visible proof:** a full-window animated color gradient.
**Why first:** it proves the *entire pipeline plumbing* end-to-end against the
simplest possible shader, so that any wiring or bind-group bug is caught here, alone,
before real shaders exist (PLAN §13 M1). The ping-pong accumulation scaffolding is
even built now, while still trivial, so it's ready later.

### Milestone 2 — Camera and scene render basic geometry
**Goal:** the real ray-tracer skeleton — camera rays, nearest-hit over the packed
shapes, surfaces colored by their normal direction, orbit camera working.
**Visible proof:** a 3D scene of normal-colored shapes you can orbit around;
silhouettes are round, horizons straight.
**Why here:** this is where the dreaded **struct-layout-mismatch** risk lives — the
CPU/GPU byte-layout trap from Chapter 4. The plan calls it "the top plumbing risk of
the whole project" and locks and tests the layouts *now*, against simple geometry,
before anything depends on them (PLAN §13 M2, §16 R3).

### Milestone 3 — Materials and lighting render correctly
**Goal:** Lambert diffuse, shadow rays, point and directional lights, emissive
surfaces, and tone mapping; the material table goes live.
**Visible proof:** a properly lit scene with correct hard shadows and a glowing
emissive sphere; materials visibly differ.
**Why here:** lighting needs correct geometry and normals (M2) to work, but must be
trusted *before* reflections, because a reflection is just "lighting, computed at the
place the mirror points" (PLAN §13 M3).

### Milestone 4 — Mirror / reflection effect works *(the signature moment)*
**Goal:** the Whitted bounce loop with Fresnel; mirror and chrome materials;
accumulation online for anti-aliasing, soft shadows, and gloss.
**Visible proof:** *the money shot* — chrome spheres reflecting the room, mirrors
reflecting mirrors, the image visibly refining when the camera stops.
**Why here:** it's the showcase payoff and the project's first real performance wall.
It must work, and look stunning, on the solid lighting base of M3 — and the plan
gates the milestone on being "screenshot-worthy" (PLAN §13 M4, §16 R10).

### Milestone 5 — Beam simulation works
**Goal:** the CPU `BeamSimulator` end-to-end — the emitter beam traced, reflected by
mirrors, drawn as glowing capsules, re-traced live as you rotate mirrors.
**Visible proof:** a glowing beam firing, bouncing off mirrors, *visible in
reflections*; click-select and Q/E rotation steer it.
**Why here:** this is the bridge from *renderer* to *game*. It introduces the second
engine (the CPU simulator) and — the key risk — must be proven to **agree** with the
GPU visuals via the parity harness and shared test vectors (PLAN §13 M5, §16 R6).
Reflections (M4) must already work, since the beam must be visible inside them.

### Milestone 6 — Playable puzzle works
**Goal:** the full game loop — the real Chamber 01 level, the receiver, win
detection, the door, the HUD, reset. *The game now exists.*
**Visible proof:** load → title → play → solve → "CHAMBER UNLOCKED" → restart; a
stranger can solve it unprompted.
**Why here:** it assembles the proven beam (M5) and renderer (M1–M4) into an actual
playable experience, guarded by the "sacred" solvability test (PLAN §13 M6, §11).

### Milestone 7 — Debug overlay and performance mode
**Goal:** observability and the performance fallback ladder, made user-visible — the
stats overlay (including the active GPU's name), the `P` performance toggle, the FPS
watchdog.
**Visible proof:** the overlay reporting FPS / frame-ms / sample count / GPU name /
etc.; the performance toggle visibly trading sharpness for speed.
**Why here:** you can only meaningfully measure and tune a *complete* game (M6). Now
that the full workload exists, you make its performance visible and controllable
(PLAN §13 M7, §6.8).

### Milestone 8 — Bloom, audio, and final polish
**Goal:** the two planned presentation systems (bloom and the three audio cues) plus
final feel — title card, feedback, art and exposure tuning for the dark vault, the
README, and the full acceptance pass.
**Visible proof:** the YouTube-ready demo — a fade-in to a near-black vault, an ember
beam blooming hot against the dark, a 60–90-second solve, and a dramatic light-flood
win scored by the chime and door rumble.
**Why last:** polish belongs on a finished, measured, performant game (M1–M7). The
plan freezes scope here — bloom and exactly three sounds are in; everything else
(extra levels, refraction, meshes, fuller audio) stays cut (PLAN §13 M8, §16 R12).

## The discipline in one sentence

> Build the riskiest, hardest-to-debug foundation first; add exactly one verifiable
> capability per stage; prove each stage in a real browser and commit it; never build
> on something you haven't yet proven works.

That is the entire reason for eight milestones — and it's why, when something does
break, the culprit is almost always the single thing that just changed.

---

That's the full tour. Return to the [index](README.md), or revisit any chapter — the
technologies make the most sense on a second pass, once you've seen how they fit
together.
