# 2. Language, Build & Tooling

*Grounded in PLAN §2, §3, §11, §14, §17.*

Before any reflections or beams, MirrorForge needs the ordinary machinery of a
software project: a language to write in, a tool to run it, a way to test it, and a
way to track changes. This chapter covers those, and the strict rule that shapes
them all — **zero runtime dependencies**.

## TypeScript — the language

### What it is

JavaScript is the only programming language web browsers natively run.
**TypeScript** is JavaScript with a *type system* bolted on: you annotate your data
("this value is a number", "this object has fields `x`, `y`, `z`"), and a checker
verifies — *before the code ever runs* — that you never accidentally put a string
where a number belongs, or misspell a field name. The browser doesn't run
TypeScript directly; a build step strips the annotations away, leaving plain
JavaScript.

### Why MirrorForge leans on it hard

Most projects use types for general tidiness. MirrorForge uses them to defend
against a *specific, brutal* class of bug.

The GPU expects data laid out in memory in an exact byte-by-byte arrangement. The
CPU code that prepares that data must match the GPU's expectation perfectly. If the
CPU writes a number at byte offset 16 but the GPU reads it from byte offset 20, you
don't get an error message — you get *silent garbage*: geometry that's invisible,
or warped, with no clue why (PLAN §16, Risk R3).

TypeScript's "strict mode" plus a single shared `SceneData` type — used by *both*
the visual engine and the gameplay engine — eliminates a whole family of these
silent-corruption bugs (PLAN §3). The plan calls data layout the engine's
"riskiest seam," and types are the first line of defense.

> **Strict mode** means TypeScript rejects sloppy patterns (implicit `any`,
> possibly-undefined access). The one sanctioned escape hatch is the raw byte-buffer
> code in `ScenePacker`, where you genuinely are juggling untyped bytes (PLAN §18).

## Vite — the build tool and dev server

### What a build tool does

Your source is many `.ts` files plus shader files. The browser wants a small number
of optimized files. A **build tool** bridges that gap. **Vite** does two jobs:

1. **Dev server.** While you work, Vite serves the app and, the instant you save a
   file, updates the running page. This *edit → reload → look* loop happens in well
   under a second.
2. **Production build.** `vite build` bundles everything into a static folder you
   can drop on any web host (PLAN §2). MirrorForge never actually hosts it — "local
   only, deploy-ready" — but the bundle is verified to work at the final milestone.

### Why it specifically fits this project

Two reasons (PLAN §3):

- **The feedback loop is the whole workflow.** MirrorForge is built and verified by
  an AI agent in a loop of *edit → reload → screenshot → assess*. A sub-second
  reload makes that loop bearable; a slow one would dominate the build.
- **Shaders import as text for free.** Shader code lives in `.wgsl` files. Vite lets
  you write `import shaderSource from './raytrace.wgsl?raw'` and get the file's
  contents as a string, with no plugins or configuration. The `?raw` suffix means
  "give me the raw text, don't try to execute it." That string is then handed to
  the GPU to compile.

## Vitest — the testing tool

### What it is

**Vitest** is a *test runner*: you write small functions that call your code with
known inputs and assert the outputs are correct; Vitest runs them all and reports
pass/fail. It is "Vite-native," so it shares Vite's speed and configuration.

### What gets tested (and what can't)

This is a subtle, important point. You **cannot** easily unit-test "does the
reflection on the GPU look right" — GPU output is pixels, and pixel-comparison
across different machines is notoriously flaky (PLAN §14). So MirrorForge draws a
line:

- **Everything decision-bearing runs on the CPU**, where it *can* be tested: the
  vector/matrix math, the reflection formula, every ray-shape intersection, the
  beam simulator, the data packing, and — crucially — **whether the puzzle is
  solvable** (PLAN §14).
- The GPU's *math* is checked separately by a "parity harness" (Chapter 6), and the
  GPU's *looks* are judged by a human looking at screenshots.

One test deserves special mention: `tests/level.test.ts` sets the mirrors to the
known solution angles and asserts the beam reaches the core — *and* asserts the
starting angles do **not**. This means the puzzle "can never silently break" (PLAN
§11). The plan calls this test file **sacred**: if a visual tuning change ever
breaks it, the tuning change is wrong, not the test (PLAN §18).

## Git — version control

**Git** records the history of the project as a series of snapshots ("commits"). You
can see what changed, when, and why; you can go back.

MirrorForge uses Git with one unusual discipline: **one commit per milestone**, and
the commit's description *is* the milestone's worklog summary (PLAN §17). The git
history is therefore a readable logbook of the build — each of the eight commits is
a complete, verified, working stage. (You can see this in the real repo: the four
commits so far are exactly "Milestone 1" through "Milestone 4".)

## Chrome DevTools via MCP — how builds are verified

MirrorForge is verified by the building agent **driving a real Chrome browser**
through a tool bridge called the *DevTools MCP* (PLAN §14, §17). At the end of every
milestone the agent:

- starts the dev server and opens the page,
- reads the browser console (zero errors or warnings tolerated),
- runs built-in self-check modes (`?selftest`, and `?parity` for shader math),
- performs scripted interactions (e.g. click a mirror, press the rotate keys, check
  the win banner appeared),
- and saves screenshots into `docs/screenshots/` as durable proof.

The rule is blunt: *a milestone without a screenshot is not done* (PLAN §18).

## The "zero runtime dependencies" rule

This rule sits behind every choice above, so it's worth stating plainly.

A **runtime dependency** is third-party code that ships *to the user's browser* and
runs as part of the app. A **dev dependency** is a tool used only while building
(it never reaches the user). MirrorForge's entire dependency list is (PLAN §2):

- **Runtime dependencies: none.**
- **Dev dependencies: `vite`, `typescript`, `vitest`.** (The real build added one
  more — `@webgpu/types`, which is *type definitions only*, no code — justified in
  the worklog.)

Why so strict? The brief demanded that the engineering "not hide behind Three.js or
Babylon" (PLAN §3). The whole *point* is to build the engine, so importing an engine
would defeat it. There's also a practical payoff: the scene is only ~50 simple
shapes, so a mesh-loading, scene-graph, asset-pipeline library would be enormous
overkill (PLAN §3). Adding *any* dependency — even a dev one — requires written
justification (PLAN §18).

---

Next: [Graphics Foundations](03-graphics-foundations.md) — how a computer turns 3D
math into a picture, and why this project needs a brand-new browser API to do it.
