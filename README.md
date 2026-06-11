# MirrorForge

> **▶ [Play it live](https://az9713.github.io/fable-ray-tracing/)** &nbsp;·&nbsp; WebGPU required (Chrome / Edge 113+)
> &nbsp;·&nbsp; Inspired by van Zyl's video **["Anthropic's New Claude Fable 5 is Insanely Good at Coding"](https://www.youtube.com/watch?v=I3PYGi_tGy0&t=6s)**

https://github.com/user-attachments/assets/7143092a-a074-4fae-a5b6-9d8bd1c9ebee

A browser mini game engine and playable reflection-puzzle demo: **WebGPU
compute-shader ray tracing** drives the visuals, a deterministic CPU beam
simulator drives the puzzle. You are locked in a dark mirrored vault — rotate
the mirrors in 15° detents and feed the ember beam to the receiver core to
open the door.

Zero runtime dependencies. Everything that ships to the browser is in this
repo: custom math library, analytic ray tracer in WGSL (planes, quads,
spheres, oriented boxes, capsules), Whitted bounce loop with Schlick Fresnel,
progressive accumulation, quarter-res bloom, and three procedural WebAudio
cues.

## Run

```
npm install      # dev deps only: vite, typescript, vitest, @webgpu/types
npm run dev      # http://localhost:5173 — requires WebGPU (Chrome/Edge 113+)
npm test         # full unit suite (math, intersections, beam, level, FSM)
npm run build && npm run preview   # production bundle smoke test
```

Dev/verification flags: `?selftest` (boot smoke test incl. GPU readback),
`?parity` (runs the production WGSL intersection code against the shared
test vectors), `?nogpu` (forces the detection screen).

## Controls

| Input | Action |
|---|---|
| Drag / wheel | Orbit / zoom |
| Click a mirror | Select it |
| `Q` / `E` (or ←/→) | Rotate selected mirror ±15° |
| `R` | Reset the level |
| `M` | Mute audio |
| `` ` `` | Debug overlay (adapter, FPS, samples, beam state) |
| `P` | Performance mode (½ resolution, 2 bounces, 1 shadow ray) |
| `B` | Bloom toggle |

## How this was built

MirrorForge was built end-to-end with **Claude Fable 5** in **`xhigh`** effort
mode inside Claude Code, one milestone per commit. The
**[development journey](docs/journey/)** documents the whole experience with full
cost transparency — including a [token-economics reveal](docs/journey/03-token-economics.md)
of what the "powerful but expensive" mode actually costs. Inspired by
["Anthropic's New Claude Fable 5 is Insanely Good at Coding"](https://www.youtube.com/watch?v=I3PYGi_tGy0&t=6s).

## Architecture in one paragraph

`Scene` is the single source of truth for geometry. The GPU tracer
(`shaders/`) makes it pretty; the pure-function `BeamSimulator` (CPU) decides
the puzzle — both use the same intersection math, mirrored function-for-
function between `math/intersect.ts` and `intersect.wgsl` and held together
by shared test vectors plus a GPU parity harness (`?parity`). Beam visuals
are generated *from* simulator output, so the drawn beam is definitionally
the logical beam. `PLAN.md` is the full architecture document;
`docs/worklog.md` records every milestone with verification evidence.

## Future work (deliberately cut — see PLAN.md §16 R12)

- Additional levels / level select (the format is data-driven and ready)
- Refraction / glass primitives
- Triangle meshes + BVH
- Fuller soundscape (ambient room tone, hover ticks)
- Half-res reflections and other unspent performance headroom
- GPU timestamp queries for the overlay (CPU frame-ms suffices for the knobs)
