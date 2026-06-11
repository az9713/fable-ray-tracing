# 4. WebGPU & WGSL

*Grounded in PLAN §2, §9, §10.*

Chapter 3 explained *why* MirrorForge uses WebGPU. This chapter explains *how* you
actually use it: the handful of objects involved, where data lives, and the shader
language (WGSL) that runs on the card. This is the most jargon-heavy chapter; every
term is defined as it appears.

## The cast of WebGPU objects

Using a GPU from the browser means setting up a small pipeline of objects, roughly
in this order (PLAN §9):

### Adapter and device — getting a handle on the GPU
- The **adapter** represents a physical GPU in the machine. You ask for one with
  `navigator.gpu.requestAdapter()`.
- The **device** is your working connection to that adapter — the object you issue
  all commands through. You get it with `adapter.requestDevice()`.

MirrorForge's `WebGPUDeviceManager` does this, checks the GPU is present, and if
anything fails *before the first frame*, shows the styled "WebGPU required" screen
instead of a dead canvas (PLAN §9).

> **A real-world wrinkle the plan documents:** the recording laptop has *two* GPUs —
> a fast NVIDIA RTX 3050 and a slower Intel built-in chip. On Chrome/Windows, asking
> for "high performance" is *ignored* (a known Chrome bug, crbug.com/369219127), so
> the app can silently end up on the slow GPU. The defense is to *show the chosen
> GPU's name in the debug overlay* so a wrong-GPU run is obvious, and to set Chrome's
> preferred GPU in Windows settings (PLAN §2, §16 R1). This actually happened during
> Milestone 1 — see the worklog.

### The canvas context and the "swap chain"
You connect the device to the on-page canvas with `canvas.getContext('webgpu')` and
`context.configure({...})`. WebGPU has no separate "swap chain" object (the rotating
set of images shown on screen); instead, calling `configure` once and then
`context.getCurrentTexture()` each frame *is* the swap chain (PLAN §9). You don't
need to track that detail — just know "the thing you draw into to make it appear" is
obtained fresh every frame.

## Where data lives: buffers and textures

The GPU has its own memory, separate from normal program memory. You move data into
it using two kinds of containers:

- **Buffers** — blocks of raw bytes. MirrorForge uses two flavors:
  - **Uniform buffer** — small, read-only-per-frame data the same for every pixel
    (e.g. the camera position, the frame number). MirrorForge's is `FrameUniforms`,
    about 200 bytes (PLAN §9).
  - **Storage buffer** — larger memory the shader reads (and sometimes writes)
    freely. MirrorForge keeps its entire scene here: the list of shapes
    (`Primitive`s), the `Material`s, and the `Light`s (PLAN §9, §10).
- **Textures** — image-shaped memory (a grid of pixels). MirrorForge uses an
  **accumulation texture** to build the image up over time (explained below and in
  Chapter 6).

A central design fact: **all of MirrorForge's GPU buffers are small and
fixed-size** — about 20 KB total (PLAN §9). The scene is capped at 64 shapes. This
is deliberate: small fixed buffers are simple, fast to upload, and impossible to
overflow.

### Uploading data: `queue.writeBuffer`

Each frame, the CPU sends fresh data to the GPU by calling `queue.writeBuffer`. But
it only sends what *changed* — a system of "dirty flags" tracks whether the camera
moved or a mirror rotated, and only those buffers are re-sent (PLAN §10). At 20 KB,
the upload cost is "noise" (PLAN §9).

## The data layout trap (and why it dominates the plan)

Here is the single most dangerous detail in WebGPU programming, and MirrorForge
spends real effort on it (PLAN §10, §16 R3).

The CPU code writes numbers into a buffer as a flat sequence of bytes. The shader
reads that buffer back as structured data ("the first 16 bytes are a position, the
next 4 are a number..."). **Both sides must agree on the exact byte position of
every field.** WGSL also has fussy *alignment* rules — for example, a 3-component
vector (`vec3f`) must be padded to occupy 16 bytes, not 12.

If the two sides disagree by even a few bytes, there is **no error** — just visually
corrupt or invisible geometry. The plan calls this "a classic silent-failure
source" and defends against it with:

- **One module owns the layout.** A single file, `ScenePacker`, decides every byte
  offset (PLAN §10).
- **Tests assert the offsets.** Unit tests literally check `expect(PRIM_STRIDE).toBe(64)`
  and round-trip pack-then-unpack the data (PLAN §10).
- **A rule:** any change to a shader struct must change the packer *and* its layout
  test in the same commit (PLAN §18).

You don't need to memorize the layouts. Just understand *why* the plan is so careful
here: this is the bug that, left undefended, eats days.

## Pipelines and bind groups: wiring the shader to its data

Before the GPU can run, you describe two things:

- A **pipeline** — "here is a compiled shader and how to run it." MirrorForge has a
  **compute pipeline** (the ray tracer) and a **render pipeline** (the final
  copy-to-screen step), plus bloom pipelines added at the end (PLAN §9).
- **Bind groups** — "here is which buffers and textures the shader can see." They're
  organized into numbered groups (PLAN §9):
  - **group 0** — the per-frame uniforms (camera, frame number),
  - **group 1** — the scene (shapes, materials, lights),
  - **group 2** — the accumulation textures.

You can think of bind groups as plugging the right data cables into the shader
before pressing "go."

### Ping-pong textures — a clever, necessary trick

WebGPU has a restriction: a shader generally can't *read* and *write* the same
texture in the same pass. But MirrorForge's accumulation needs exactly that —
"take the image built so far, add a new sample, store the result."

The solution is **ping-pong**: keep *two* accumulation textures and swap their roles
every frame. This frame, texture A is "read the old image" and texture B is "write
the new image"; next frame they trade places (PLAN §9). Two pre-built bind groups
encode the two arrangements. This "sidesteps WGSL's restrictive rules and is
trivially portable" (PLAN §9). Notably, this scaffolding was built in **Milestone
1**, long before accumulation existed — laying the plumbing early so it's ready.

## Compute shaders and workgroups

The ray tracer is a **compute shader**: a program the GPU runs many times in
parallel, once per pixel. You launch it with a *dispatch*, and the GPU organizes the
threads into **workgroups** — small blocks that run together.

MirrorForge uses **8×8 workgroups** — blocks of 64 pixels — and dispatches enough of
them to cover the image (PLAN §9). The grid math is `ceil(width/8) × ceil(height/8)`
workgroups. Each thread computes one pixel's color completely independently.

## WGSL — the shader language

**WGSL** (WebGPU Shading Language) is the language shaders are written in. It looks a
bit like Rust or TypeScript but runs on the GPU. A few things make it distinctive,
and MirrorForge works around each:

- **No `#include`.** Unlike most languages, WGSL can't import other files.
  MirrorForge splits its shader code across files by topic — `raytrace.wgsl`,
  `intersect.wgsl`, `shading.wgsl`, `rand.wgsl`, `bloom.wgsl`, `blit.wgsl` — and the
  `ShaderManager` simply *glues the text together in order* before compiling. This
  is the standard, dependency-free fix (PLAN §9).
- **No recursion.** A function can't call itself. That's a problem for ray tracing,
  which is naturally recursive ("to color this pixel, color what the mirror
  reflects, which means color what *that* mirror reflects..."). MirrorForge rewrites
  the recursion as a **loop** that carries the ray's state forward (PLAN §13 M4). See
  Chapter 6.
- **Compile warnings are treated as errors.** Every shader compile's diagnostic
  output is surfaced via `getCompilationInfo()`, and a *warning* is treated as a
  failure to fix, not ignore (PLAN §9, §18). Because there's no GPU debugger, you
  cannot afford to let warnings slide.

### The "no vertex buffers" surprise

Traditional GPU drawing feeds the card a list of triangle corners ("vertices"). 
MirrorForge ships **zero vertex buffers** (PLAN §9). Its shapes are *mathematical*
(a sphere is a center and a radius, not thousands of triangles — Chapter 6), and its
final copy-to-screen step generates a single screen-covering triangle *from a
built-in counter* rather than from stored geometry. The entire project never hands
the GPU a single triangle mesh. This is unusual and worth pausing on: it's a direct
consequence of choosing ray tracing over rasterization.

## One frame's GPU commands

Putting it together, each frame the CPU records a short list of commands and submits
them once (PLAN §9):

1. Begin a **compute pass** → dispatch the ray tracer (one thread per pixel) → it
   writes colors into the accumulation texture.
2. *(If bloom is on)* three small compute passes to create the glow (Chapter 7).
3. Begin a **render pass** → draw the one fullscreen triangle that copies the
   accumulation texture to the canvas, applying final color adjustments.
4. Submit everything to the GPU.

One command encoder, two to five passes, one submit. Clean and predictable.

---

Next: [The Math](05-the-math.md) — vectors, matrices, and rays: the language the
whole engine actually thinks in.
