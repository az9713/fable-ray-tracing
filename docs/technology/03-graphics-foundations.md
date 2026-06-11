# 3. Graphics Foundations

*Grounded in PLAN §2, §3, §4, §5.*

This chapter answers the most basic question — *how does a computer draw 3D at
all?* — and then explains why MirrorForge needs a specific, modern browser
technology (WebGPU) to draw it the way it wants to.

## The screen is just a grid of colored dots

Whatever you see on a display is a rectangular grid of tiny squares called
**pixels**, each showing one color. A 1920×1080 screen is about two million of
them. To "draw a 3D scene" ultimately means: **decide a color for every pixel.**

That's it. Everything else — geometry, light, reflections — exists only to help the
computer answer, two million times, sixty times per second: *what color is this
pixel?*

There are two great families of techniques for answering that question.

## Approach 1: Rasterization (the traditional way)

**Rasterization** starts from the *objects*. You give the graphics card a list of
triangles (every 3D model is built from triangles). For each triangle, the GPU
figures out which pixels it covers and fills them in, keeping track of which
triangle is nearest the camera so closer things hide farther ones.

This is how essentially all video games have worked for decades. It is extremely
fast and the hardware is purpose-built for it. Its weakness: it natively only knows
"this triangle is at this pixel." Effects that depend on *light traveling between
surfaces* — shadows, and especially **reflections** — are not natural; they have to
be faked with extra tricks, and the tricks have limits (more on this below).

## Approach 2: Ray tracing (the way MirrorForge chose)

**Ray tracing** starts from the *camera*. For each pixel, you shoot an imaginary
ray (a straight line) *out from the camera through that pixel into the scene*, find
the first surface it hits, and compute the color there. If that surface is a
mirror, you simply *keep going* — bounce the ray off and follow it to whatever it
reflects. Reflections aren't a special trick; they're the same loop running one
more time (PLAN §5).

This is why MirrorForge — a game *about mirrors* — chose ray tracing. Chapter 6
covers it in full. For now, the key idea is: **rasterization draws objects;
ray tracing follows light backward from the eye.**

## What a GPU is, and why we need it

A **CPU** (central processor) is a small number of very clever cores that do tasks
one after another, very fast. A **GPU** (graphics processor) is the opposite:
*thousands* of simpler cores that all do the **same** operation on **different**
data at the same time. This is called *parallelism*.

Drawing is the perfect job for a GPU because every pixel's color can be computed
independently. MirrorForge's visual engine launches **one GPU thread per pixel** —
hundreds of thousands of them — each tracing its own ray simultaneously (PLAN §5).
On a CPU, doing that two million times per frame would be hopelessly slow. On a GPU
it runs in milliseconds.

Programs that run on the GPU are called **shaders** (historical name — they do far
more than shading now). MirrorForge's shaders are written in WGSL, covered in
Chapter 4.

## Reaching the GPU from a browser: WebGL vs WebGPU

A web page can't talk to the graphics card directly; it needs a browser API as the
go-between. There are two:

### WebGL (the old way)
**WebGL** has been in browsers for years. It is built around the *rasterization*
model: triangles, vertex buffers, and "fragment shaders" that color triangle
pixels. It is capable but old-fashioned, and — critically for this project — it has
**no compute shaders** and **no storage buffers** (general-purpose GPU memory).

### WebGPU (the modern way, chosen)
**WebGPU** is the new browser graphics API, stable in Chrome/Edge since version 113
(PLAN §2). It exposes the GPU's modern capabilities, the two that matter most here
being:

- **Compute shaders** — programs that run massively in parallel on the GPU to do
  *arbitrary* work, not just paint triangles. MirrorForge's entire ray tracer is a
  compute shader. "Compute shaders are the whole point" (PLAN §2).
- **Storage buffers and storage textures** — large blocks of GPU memory the shader
  can read and write freely. MirrorForge stores its whole scene (every shape and
  material) in a storage buffer, and accumulates its image in a storage texture.

### Why not just use WebGL?

You *could* try to fake a ray tracer in WebGL by drawing one big rectangle covering
the screen and doing the ray math in its fragment shader. The plan considered this
and rejected it: it's "strictly worse — no storage buffers, texture-encoded scene
data, painful debugging" (PLAN §3). WebGPU was *designed* for this kind of
general-purpose GPU work; WebGL was not.

The cost of choosing WebGPU is reach: browsers without it can't run the app. The
plan accepts that trade — this is a tech demo for a *known* machine, not a website
for everyone (PLAN §4.7, §16 R1). Browsers that lack WebGPU get a clean "WebGPU
required" message, never a broken black rectangle.

## The canvas, and why the UI is *not* drawn on the GPU

The 3D scene is painted into a single HTML **`<canvas>`** element — a rectangle on
the page that a program can draw pixels into. MirrorForge configures it with a
`webgpu` context so the GPU can write to it (PLAN §2).

But the *text* you see — the title card, the controls hint, the "CHAMBER UNLOCKED"
banner, the debug panel — is **not** drawn by the GPU. It's ordinary **HTML and
CSS** (the same technology as any web page), positioned *on top of* the canvas
(PLAN §2, §3).

Why? Because drawing crisp text on a GPU is "a project unto itself" (PLAN §3). The
browser already renders beautiful text for free. So MirrorForge layers DOM elements
over the canvas and lets the GPU focus entirely on the 3D scene. The plan calls
this "the highest polish-per-effort choice available."

This gives a clean division you'll see again:

- **GPU + canvas** → the 3D world (reflections, beam, lighting).
- **HTML + CSS overlay** → everything with words on it.

---

Next: [WebGPU & WGSL](04-webgpu-and-wgsl.md) — actually talking to the graphics
card: the objects, the memory, and the shader language.
