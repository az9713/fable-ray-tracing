# MirrorForge — The Technology, Explained From Scratch

This folder explains **every technology used to build MirrorForge**, assuming you
have *no prior knowledge* of graphics programming, game engines, or the web
platform. If you can read a little code and you are curious how a browser tab can
produce real-time mirror reflections of a glowing light beam, you are the
intended reader.

Everything here is grounded in [`PLAN.md`](../../PLAN.md) — the project's single
architecture authority. Where this guide simplifies something, the matching
PLAN.md section is cited (e.g. "PLAN §6.4") so you can read the precise version.

## What MirrorForge is, in one sentence

A small, built-from-scratch 3D game engine that runs in a web browser and renders
a mirrored vault using *ray tracing on the graphics card*, wrapped around a
light-bending puzzle.

## How to read this guide

The chapters build on each other. Read them in order the first time.

| # | Chapter | What you'll learn |
|---|---------|-------------------|
| 1 | [What MirrorForge Is](01-what-mirrorforge-is.md) | The product, and the "two engines, one scene" idea that everything else hangs on |
| 2 | [Language, Build & Tooling](02-language-build-and-tooling.md) | TypeScript, Vite, Vitest, Git, and the "zero dependencies" rule |
| 3 | [Graphics Foundations](03-graphics-foundations.md) | How a computer draws 3D at all; what a GPU is; why WebGPU and not WebGL |
| 4 | [WebGPU & WGSL](04-webgpu-and-wgsl.md) | Talking to the graphics card: devices, buffers, pipelines, compute shaders, and the WGSL language |
| 5 | [The Math](05-the-math.md) | Vectors, matrices, coordinate spaces, and rays — the foundation under everything |
| 6 | [Ray Tracing & Reflection](06-ray-tracing-and-reflection.md) | What ray tracing actually is, how mirrors work, and the alternatives that were rejected |
| 7 | [Lighting, Materials & Presentation](07-lighting-materials-and-presentation.md) | How surfaces get their look: light models, Fresnel, tone mapping, bloom, and procedural audio |
| 8 | [Putting It All Together](08-putting-it-together.md) | One frame from start to finish, and how the CPU and GPU divide the work |
| 9 | [Why Eight Milestones?](09-why-eight-milestones.md) | The reasoning behind building in eight ordered stages |

## A note on honesty

MirrorForge's plan is unusually candid about what it is *not*: it is **not** using
the hardware "RTX" ray-tracing chips, it is **not** a film-quality path tracer, and
it does **not** implement full physically-based rendering. This guide keeps that
honesty. Each chapter marks where the engine does the real, exact thing versus
where it uses a cheaper approximation that merely *looks* right.
