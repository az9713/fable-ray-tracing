# 1. What MirrorForge Is

*Grounded in PLAN §1, §2, §5, §7, §8.*

## The game

You wake up locked inside a dark, mirror-lined vault. A machine on the wall fires
a hot orange beam of light, but it dies harmlessly against a wall. Across the room
sits a dark glass orb — the *receiver core* — and a sealed door. Your only tool is
the ability to **rotate the mirrors**. Turn them the right way, bounce the beam
into the core, and the door opens.

That is the entire game: one room, one beam, one verb (*rotate a mirror*). PLAN
calls it *"Chamber 01 — Ignition"* and expects a newcomer to solve it in 30–90
seconds (PLAN §7).

The point of MirrorForge is not the puzzle's difficulty. The point is that it is a
**technology showcase**: a custom 3D engine, written from nothing, that makes a
browser produce *true* mirror reflections — mirrors reflecting mirrors, the beam
glowing inside every reflective surface — in real time.

## Why this is hard (and interesting)

A web page drawing text and buttons is easy. A web page computing, sixty times per
second, *what color every pixel should be* based on light bouncing around a 3D
room is a different universe of difficulty. MirrorForge does the second thing, and
it does it without any of the big ready-made libraries (no Three.js, no Unity, no
game engine you could download). Every line — the math, the light simulation, the
puzzle — is part of the project (PLAN §3).

## The single most important idea: two engines, one scene

If you remember one thing before reading further, make it this. MirrorForge runs
**two completely separate "ray bouncing" systems**, and they serve different
masters (PLAN §1):

### Engine A — the visual ray tracer (runs on the GPU)
Its only job is to make the scene *look* stunning: real reflections, glowing
beams, metallic surfaces, smooth anti-aliased edges. It runs on the graphics card,
written in a shader language (WGSL), and it is allowed to *cheat* for speed —
lower resolution, capped reflection depth, approximations — because nobody is
grading its math, only its looks.

### Engine B — the gameplay beam simulator (runs on the CPU)
Its only job is to answer one question correctly: *given the current mirror
angles, does the beam reach the core?* It runs in plain TypeScript on the CPU, it
is **deterministic** (same input always gives the same answer), and it is covered
by unit tests. It is **never** allowed to cheat, because it decides whether you
win.

### Why split them?

Because the two jobs have opposite needs.

- The visual engine must be *fast* and is allowed to be *approximate*.
- The gameplay engine must be *exact* and is allowed to be *slow* (it only runs
  when a mirror moves, not every frame).

Trying to make one engine do both would force a painful compromise: either the
visuals get slow, or the game logic gets unreliable. Splitting them lets each be
the best at its own job.

### The catch — they must agree

If the GPU draws a beam hitting a mirror but the CPU logic says the beam missed,
the game *feels broken*. So MirrorForge treats "keep the two engines in agreement"
as a first-class engineering rule (PLAN §16, Risk R6). They stay in sync through
three disciplines:

1. **One scene, shared.** Both engines read the same description of where every
   mirror, wall, and sphere is (PLAN §8). Neither keeps its own copy.
2. **Mirrored math.** The intersection and reflection formulas are written *twice*
   — once in TypeScript, once in WGSL — from a single specification, and both
   versions are checked against the same shared test cases (PLAN §6.3, §14).
3. **The drawn beam is the logical beam.** The glowing beam you see is built
   *directly from* the CPU simulator's output. By construction, the picture cannot
   disagree with the logic (PLAN §6.7).

You will see this "two engines, one scene" theme echoed throughout the rest of the
guide.

## The technology stack at a glance

Here is everything MirrorForge is built from. Each item gets its own explanation in
later chapters; this is just the map (PLAN §2).

| Layer | Technology | One-line role |
|-------|-----------|----------------|
| Language | **TypeScript** | The whole engine; catches data-layout bugs before they run |
| Build tool | **Vite** | Instant dev server; turns the source into a shippable bundle |
| Graphics API | **WebGPU** | The browser's modern doorway to the graphics card |
| Shader language | **WGSL** | The code that runs *on* the GPU |
| Drawing surface | **HTML `<canvas>`** | The single rectangle the 3D scene is painted into |
| UI / text | **HTML + CSS** | The title, hints, and debug panel, layered over the canvas |
| Math | **Custom `Vec3` / `Mat4` / `Ray`** | Hand-written vectors and matrices (~400 lines) |
| Testing | **Vitest** | Proves the math and game logic are correct |
| Audio | **Web Audio API** | Three sound effects generated from pure math, zero audio files |
| Verification | **Chrome DevTools (via MCP)** | How each build stage is checked in a real browser |
| Version control | **Git** | One commit per milestone, history as a logbook |

The list of things the finished app *downloads to run* is remarkable: **nothing**.
Zero runtime dependencies (PLAN §2). Everything that reaches the browser was
written for this project.

---

Next: [Language, Build & Tooling](02-language-build-and-tooling.md) — the tools
that turn source code into a running app.
