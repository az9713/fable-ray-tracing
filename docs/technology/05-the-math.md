# 5. The Math

*Grounded in PLAN §6.1, §6.2, §2, §3.*

Every reflection, every camera move, every beam bounce reduces to a small set of
mathematical ideas: **vectors**, **matrices**, **coordinate spaces**, and **rays**.
MirrorForge writes all of this itself — about 400 lines of hand-built, fully tested
math (PLAN §2). This chapter explains the ideas with no assumed background. You will
not need to do the algebra; you need to recognize the pieces when later chapters use
them.

## Vectors — arrows with numbers

A **vector** is a list of numbers that describes a position or a direction in space.
In 3D, it's three numbers: `(x, y, z)`. MirrorForge's core type is `Vec3` (PLAN §10).

The same three numbers can mean two different things:

- A **position**: "the sphere's center is at `(5.2, 2.0, 3.4)`" — a *place* in the
  room.
- A **direction**: "the beam travels along `(1, 0, 0)`" — a *way to point*, with no
  fixed location.

A handful of vector operations power everything:

- **Add / subtract** — combine movements, or find the offset from one point to
  another (`target − position` gives "the direction from me to the target").
- **Scale** — make a vector longer or shorter (multiply all three numbers).
- **Length / normalize** — a vector's *length* is how long the arrow is;
  *normalizing* shrinks it to length 1 while keeping its direction. Direction vectors
  are almost always normalized, which (as you'll see) makes distances come out right.
- **Dot product** — multiply two vectors into a *single number* that measures how
  much they point the same way. It's the workhorse of lighting and reflection: it
  answers "is this surface facing the light?" and "how steep is this angle?"
- **Cross product** — combine two vectors into a *third vector perpendicular to
  both*. Used to build the camera's sideways and up directions.

That's the whole toolkit. Lighting, reflection, and intersection are all built from
add, scale, normalize, dot, and cross.

## Matrices — bundles of transformation

A **matrix** is a grid of numbers (MirrorForge uses 4×4 grids, the type `Mat4`) that
represents a *transformation*: a recipe for moving, rotating, or projecting points.
Multiplying a vector by a matrix applies the transformation.

The magic of a 4×4 matrix is that *one* of them can bundle rotation **and**
translation (movement) **and** perspective together. To make that work, positions
get a secret fourth number of `1` and directions get `0` — a scheme called
**homogeneous coordinates** (PLAN §6.1). The `0` for directions is quietly clever:
it means a translation (moving everything sideways) *bends positions but leaves
directions unchanged* — which is exactly what you want, since "north" is still
"north" no matter where you stand.

You don't need to multiply matrices by hand. Just know: **a matrix is a saved-up
transformation you can apply to many points at once.**

## Coordinate spaces — the same point, described different ways

A single point in the room can be described relative to different reference frames,
called **spaces**. MirrorForge uses the standard graphics chain (PLAN §6.1):

| Space | "Where is this measured from?" |
|-------|--------------------------------|
| **Object / local** | From a shape's own center (a unit box around its origin) |
| **World** | From the room's fixed origin — *this is where the game lives*: beams, lights, mirrors |
| **View / camera** | From the camera's eye, looking forward |
| **Clip → NDC** | A squashed, standardized box the GPU uses internally |
| **Screen** | Pixels, measured from the top-left corner |

Matrices are the bridges between spaces: a **view** matrix takes world points into
camera space, a **projection** matrix applies perspective, and so on.

### The crucial reversal: rasterization goes forward, ray tracing goes backward

This is the conceptual heart of the chapter (PLAN §6.1).

- A **rasterizer** pushes geometry *forward* down that chain: it takes a 3D point and
  computes which pixel it lands on. Object → World → View → Clip → Screen.
- A **ray tracer** runs the chain *backward*: it takes a *pixel* and computes which
  3D ray of light passes through it. Screen → World.

MirrorForge is a ray tracer, so it mostly cares about the backward direction:
"given pixel (i, j), what ray shoots out into the world?" The same backward math
also powers **mouse picking** — when you click a mirror, the engine fires a ray from
your cursor into the scene to find what you clicked (PLAN §6.1, §6.7).

The forward direction isn't useless, though — it's used for the **debug overlay**,
which needs to project 3D points *to* the screen to place text labels (PLAN §6.1).

## Rays — the single most important object in the engine

A **ray** is a starting point plus a direction: a half-line shooting off into space.
Mathematically, every ray in MirrorForge obeys one equation (PLAN §6.2):

```
P(t) = O + t · D
```

- **O** (origin) — where the ray starts (e.g. the camera, or a point on a mirror).
- **D** (direction) — which way it points, *normalized* to length 1.
- **t** — how far along the ray you've traveled. `P(t)` is the point you reach.

Because **D** is normalized, `t` is the *true distance* in world units. That matters
enormously: when a ray could hit several shapes, the engine picks the hit with the
*smallest positive `t`* — the nearest one — and "nearest" is only meaningful if `t`
is real distance (PLAN §6.2).

### Generating camera rays

To render, MirrorForge needs one ray per pixel, fired from the camera through that
pixel. The **orbit camera** (you drag to rotate around the room, scroll to zoom)
computes three perpendicular direction vectors — `forward`, `right`, `up` — using
cross products (PLAN §6.2). Then for pixel `(i, j)` it builds the ray direction by
nudging `forward` sideways by `right` and `up` in proportion to where the pixel sits
on screen, and normalizes the result (PLAN §6.2).

The detail that ties the whole project together: **this exact ray-generation
function is implemented twice — once in WGSL for the GPU, once in TypeScript for
mouse-picking — and they must match** (PLAN §6.2). This is the first appearance of a
pattern that recurs everywhere: shared math, two implementations, kept identical.

## Why hand-write all this?

It would be easy to import a math library. MirrorForge doesn't, on purpose (PLAN
§3):

- The math is **small** (~400 lines) — a library would be overkill.
- It is **foundational** — *everything*, from camera rays to win conditions, sits on
  top of it, so it must be trustworthy and fully tested.
- It must exist in **two languages** (TS and WGSL) anyway, kept in lockstep — easier
  to own than to wrangle around a third-party version.

The reward is that the math is completely under test (PLAN §14): vector operations
checked against hand-computed values, matrix inverses verified to round-trip, the
camera's three basis vectors confirmed perpendicular. The bedrock is provably solid
before anything is built on it.

---

Next: [Ray Tracing & Reflection](06-ray-tracing-and-reflection.md) — the centerpiece:
how rays become a picture, how mirrors work, and the approaches that were rejected.
