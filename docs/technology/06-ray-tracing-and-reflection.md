# 6. Ray Tracing & Reflection

*Grounded in PLAN §4, §5, §6.3, §6.4, §6.6, §6.7.*

This is the centerpiece chapter. It explains what ray tracing actually does, how
shapes are hit, how mirrors reflect, how the image gets smooth, and — just as
importantly — the *four other rendering approaches the plan considered and
rejected*, because the rejections are where the reasoning lives.

## The core loop: follow light backward from the eye

Recall from Chapter 3: ray tracing decides each pixel's color by shooting a ray from
the camera through that pixel into the scene. Here is the loop each pixel's GPU
thread runs (PLAN §5):

1. **Make a primary ray** from the camera through this pixel.
2. **Find the nearest surface it hits** (test the ray against every shape, keep the
   closest).
3. **Compute the light at that point** — how much light reaches it, its material
   color, plus any glow it emits.
4. **If the surface is a mirror or metal, bounce** — reflect the ray off the surface
   and *go back to step 2* with the new ray, following what the mirror shows.
5. Stop after a few bounces, or when the ray hits something non-reflective or
   escapes.

Reflections are not a special feature bolted on — they are step 4, the loop simply
running again. A game about mirrors gets its defining effect "for free" from the
basic algorithm. That is the entire reason this approach was chosen (PLAN §5).

## Analytic primitives: shapes as equations, not triangles

Most 3D engines build everything from triangles. MirrorForge builds its world from
**analytic primitives** — shapes defined by *equations* (PLAN §6.3):

- **Planes** — infinite flat surfaces (floor, ceiling, walls).
- **Quads** — finite rectangles (the *mirrors*, the door panel).
- **Spheres** — the receiver core, decorative chrome balls.
- **Boxes** — pillars, the emitter housing, frames (including rotated ones).
- **Capsules** — the glowing beam segments (visual only; see below).

Why equations instead of triangles? Because for these shapes, "where does this ray
hit?" has an *exact, closed-form answer* you can solve with a little algebra — no
approximation, no mesh, no vertex buffers (PLAN §4.2). A sphere is just a center and
a radius; testing a ray against it is one quadratic equation (PLAN §6.3). With only
~50 shapes, this is dramatically simpler and faster than a triangle pipeline.

### Intersection tests — the heart of the geometry

For each shape type, there's a small formula that takes a ray and returns the
distance `t` to the hit (or "miss"), plus the surface **normal** (the direction the
surface faces — essential for lighting and reflection). The plan specifies each one
(PLAN §6.3): ray–plane, ray–quad, ray–sphere, ray–box (the "slab method"), and
ray–capsule. You don't need the algebra; you need two facts about how they're used:

**Fact 1 — nearest hit wins.** A ray is tested against all shapes; the engine keeps
the smallest `t` within a valid range (`t_min < t < t_max`). `t_min` is a tiny value
called **EPS** (epsilon, `1e-3`); `t_max` is the ray's distance budget (PLAN §6.3).

**Fact 2 — epsilon prevents "shadow acne."** When a ray bounces off a surface, the
new ray starts *exactly on* that surface. Due to tiny rounding errors, it can
immediately "hit" the very surface it just left, producing ugly speckled artifacts
called shadow acne. The fix: start each bounced ray a hair *off* the surface, nudged
along the normal by EPS (PLAN §6.3). This small constant appears throughout the
engine, and — importantly — it's defined *once* and imported everywhere, never
retyped (PLAN §18).

> **Written twice, kept identical.** Every intersection formula is implemented *both*
> in TypeScript (for the CPU beam simulator and mouse-picking) *and* in WGSL (for the
> GPU renderer), from one shared specification. A suite of ~40 shared test cases
> (`intersections.json`) checks that both implementations give the same answer to
> within a tight tolerance (PLAN §6.3, §14). This "parity" is load-bearing — it's the
> guarantee that the picture and the game logic agree. More on it at the end of this
> chapter.

## The law of reflection — one formula, the whole game

When light hits a mirror, it bounces so the *angle coming in equals the angle going
out*, measured from the surface normal. In vector form, this is a single line (PLAN
§6.4):

```
R = D − 2 · dot(D, N) · N
```

- **D** — the incoming ray direction.
- **N** — the surface normal (which way the mirror faces).
- **R** — the reflected direction.

Geometrically: take the incoming ray and remove twice its "into-the-surface"
component, flipping it across the surface. That's it. This one formula has **four
customers** in MirrorForge (PLAN §6.4):

1. **Visual mirrors** — the GPU continues the ray along `R` to draw the reflection.
2. **Visual metals** — same `R`, but the reflection is tinted by the metal's color.
3. **The gameplay beam** — the CPU simulator uses the *identical* formula to bounce
   the puzzle beam off mirrors.
4. **The player's mind** — because the renderer and the game logic share the formula
   *and* the geometry, you can look at a mirror, reason "that faces the core," and be
   right. The physics *is* the game mechanic (PLAN §6.4).

## "Whitted-style" tracing, and the no-recursion workaround

The specific flavor MirrorForge uses is called **Whitted-style ray tracing**: follow
the primary ray, and at each surface, send a *shadow ray* toward each light (to
check if the point is lit or shadowed) and, for mirrors/metals, *one* reflection ray
(PLAN §5). It does **not** scatter rays randomly in all directions — that's path
tracing, rejected below.

The reflection loop is naturally recursive, but WGSL forbids recursion (Chapter 4).
So MirrorForge flattens it into a **loop that carries the ray's state forward**: it
tracks the current ray `(O, D)` and a "throughput" value — how much light energy
survives so far — and each iteration multiplies throughput by the surface's
reflectance, then continues along `R` (PLAN §13 M4). Because reflectance is always
less than 1, the ray loses energy each bounce and the loop safely terminates. The
default bounce limit (`maxBounces`) is **3** — enough for mirror-in-mirror-in-mirror
(PLAN §6.4).

The gameplay beam, running on the CPU where recursion is allowed but a loop is still
simplest, gets a generous limit of **8** bounces — cheap, since it only runs when a
mirror moves (PLAN §6.4).

## Making it smooth: progressive accumulation

A single ray per pixel produces a sharp but slightly harsh image — jagged edges,
hard shadows, mirror-perfect (CG-looking) reflections. The fix is to compute *many
slightly varied samples per pixel and average them*. MirrorForge does this **over
successive frames** while you hold still — **progressive accumulation** (PLAN §5,
§6.6):

- Each frame adds one new sample, blended into the accumulation texture:
  `new average = (old average × n + new sample) / (n + 1)` (PLAN §5). This is what
  the ping-pong textures from Chapter 4 are for.
- The samples are *varied* by tiny deterministic offsets: a sub-pixel jitter
  (smooths edges — *anti-aliasing*), slightly different points on the light (softens
  shadows), and a small wobble in the reflection direction (creates *brushed-metal*
  gloss) (PLAN §6.5, §6.6).
- **The instant the camera or a mirror moves, accumulation resets** to a single
  sample. While moving you see a clean, sharp 1-sample image; when you stop, it
  refines toward a soft, polished image within about a second, then *pauses* at 256
  samples to save power (PLAN §6.6).

Crucially, the variation comes from a **deterministic hash** (a formula called PCG
that turns the pixel and sample numbers into repeatable pseudo-random offsets), not
true randomness (PLAN §6.6). "Deterministic" means the same scene always produces
the same image — reproducible and screenshot-stable, which matters for the
agent-driven verification (Chapter 2).

## The rendering equation, and why MirrorForge is *not* a path tracer

Computer graphics has a single grand equation describing how light behaves: *the
light leaving a point = the light it emits + all incoming light from every
direction, weighted by how the surface scatters it* (PLAN §6.6). Solving it fully —
integrating light arriving from *all* directions — is **path tracing**, the
technique behind photorealistic film rendering.

MirrorForge deliberately does **not** do full path tracing, and the reasoning is
sharp (PLAN §4.3, §6.6):

- Path tracing's payoff is *diffuse global illumination* — soft color bleeding
  between matte surfaces. But MirrorForge's scene is about **specular** transport —
  mirrors and beams — where light goes in exactly *one* reflected direction.
  Whitted tracing computes that one direction *exactly, with zero noise*.
- Path tracing's cost is *noise* that only resolves after hundreds of samples — and
  it appears whenever anything moves. In an *interactive* game where you're
  constantly rotating mirrors and orbiting, the image would be perpetually noisy,
  which "reads as broken, not impressive" (PLAN §4.3).

So MirrorForge keeps path tracing's *accumulation machinery* (the averaging-over-
frames engine) but feeds it the exact Whitted result with deterministic jitter,
rather than random global-illumination samples. Best of both: clean while moving,
beautiful while still.

## The four rejected rendering approaches

The plan evaluated seven approaches in total (PLAN §4). Understanding *why the
others lost* is the clearest way to understand why ray tracing won.

| Approach | What it is | Why rejected |
|----------|-----------|--------------|
| **Rasterization + fake reflections** | Classic triangle pipeline; mirrors faked with extra render passes or screen-space tricks | Fake reflections fall apart for mirror-in-mirror (the game's soul) and can't show off-screen content — and in a small mirrored room, most of what a mirror shows *is* off-screen. *More* infrastructure for a worse look (PLAN §4.1). |
| **Full path tracing** | Solve the rendering equation with random sampling | Perpetually noisy during interaction; this scene is specular, not diffuse, so it barely benefits (PLAN §4.3). *Its accumulation engine was kept, though.* |
| **SDF ray marching** | March along rays in steps using distance fields | Slower than exact intersection when every shape *has* an exact intersection; imprecise normals exactly where the puzzle needs precision (PLAN §4.4). |
| **Hybrid raster + ray-traced reflections** | The "modern AAA" mix | Requires building *two* full pipelines for negligible gain at 50 shapes — over-engineering (PLAN §4.5). |

There was also a fifth idea worth noting: a **2D top-down version** of the same beam
puzzle (PLAN §4.6). It was rejected as the *product* (it fails the 3D rendering
ambition) — but its beam logic is *exactly* the CPU simulator MirrorForge builds
anyway, so it survives as the gameplay layer *and* as a documented emergency
fallback if the GPU work ever collapsed (PLAN §16 R10).

## The gameplay beam simulator (Engine B, revisited)

Chapter 1 introduced the CPU beam simulator. Now you can see it precisely. It is a
**pure function** — `trace(scene, emitter) → result` — with no randomness, no
timing, no GPU involvement (PLAN §6.7). Its loop is the law of reflection applied
repeatedly:

```
start at the emitter, pointing in the emitter's direction
repeat up to 8 times:
    find the nearest gameplay shape the beam hits   (same intersection math as the GPU)
    record this segment
    if it hit the RECEIVER  → win, stop
    if it hit a MIRROR      → reflect (R = D − 2·dot(D,N)·N), continue
    otherwise (a wall)      → the beam is absorbed, stop
```

Properties that make it trustworthy (PLAN §6.7):

- **Pure and deterministic** — same mirror angles always give the same beam, on
  every machine, every frame.
- **Runs only when something changes** — when a mirror rotates or the level resets,
  not 60 times a second.
- **Its output *is* the visible beam** — the segment list is turned directly into the
  glowing capsule shapes the renderer draws, so the picture cannot disagree with the
  logic.
- **Capsules are invisible to gameplay rays and shadow rays** — the beam glows but
  doesn't block itself or cast shadows (PLAN §6.3, §6.7).
- It uses the **same intersection functions, same EPS, same reflection formula** as
  the GPU — enforced by the shared test vectors.

### Parity: how the two engines are proven to agree

The risk that the visual beam and the logical beam disagree (PLAN §16 R6) is
defended by a clever **parity harness** (PLAN §14). A hidden debug page (`?parity`)
uploads the ~40 shared test cases to a tiny GPU compute pass running the *real*
production `intersect.wgsl` functions, reads the results back, and prints PASS/FAIL
for each — directly comparing the GPU's math against the CPU's. This is the *only*
place in the whole app that reads data back from the GPU, and the plan judges it
worth it (PLAN §9, §14). It's run at Milestones 2 and 5 and after any change to the
intersection code.

---

Next: [Lighting, Materials & Presentation](07-lighting-materials-and-presentation.md)
— turning bare geometry into a moody, glowing vault.
