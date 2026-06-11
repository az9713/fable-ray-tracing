# 01 — Origin & Method

> How a YouTube video turned into a 26‑hour, eight‑milestone experiment in running **Claude Fable 5** at **`xhigh`** effort inside Claude Code — and the discipline that kept it from becoming an expensive mess.

For the cost/token accounting that accompanies this story, see [`03-token-economics.md`](./03-token-economics.md). For the subjective verdict, see [`04-experience-and-verdict.md`](./04-experience-and-verdict.md). This document covers **where the project came from** and **how it was run**.

---

## The spark

The project began with a dare. The developer watched the YouTube video **"Anthropic's New Claude Fable 5 is Insanely Good at Coding"** (<https://www.youtube.com/watch?v=I3PYGi_tGy0&t=6s>) and decided to find out, first‑hand, whether the hype survived contact with a genuinely hard task — not a CRUD app, not a to‑do list, not a basic game demo.

The brief that resulted (`PROMPT.md`) is deliberately uncompromising:

> *"You are Claude Fable 5 running inside Claude Code… This is not a toy CRUD app, dashboard, todo app, or basic game demo… design a complete implementation plan for a browser‑based mini game engine and playable demo game called MirrorForge… You are currently in **planning mode only**. Do not write implementation code yet."*

MirrorForge had to demonstrate, in one project, that an advanced coding agent could reason through **architecture, graphics programming, browser APIs, shader programming, performance constraints, and gameplay systems** — a reflective puzzle chamber where the player bends a ray‑traced light beam through rotatable mirrors into a receiver core.

The model was **Fable 5**; the effort level was pushed to **`xhigh`** — described in the CLI as *"Deeper reasoning than high, just below maximum (Fable 5, Opus 4.8/4.7 only)."* This is the expensive setting. The entire point of the experiment was to feel exactly how expensive, and what you get for it.

---

## The method: RAMP

The build was run on a **plan‑first, verify‑always** workflow. Four artifacts carried the whole project, and they are the reason eight milestones landed in order with near‑zero rework.

### R — Rules (`CLAUDE.md`)

A short, non‑negotiable rulebook the agent re‑read every session:

- **`PLAN.md` is the architecture authority.** Deviations require updating the plan first, with a rationale.
- **Work strictly by milestone.** No starting milestone N+1 until N's done‑criteria are met and summarized in `docs/worklog.md`.
- **One git commit per milestone**, and the commit message body *is* the worklog summary.
- **Zero runtime dependencies.** TypeScript strict mode. No per‑frame allocations in the render path. Constants live in one file and are injected into WGSL — never re‑typed.
- **Shaders mirror `math/intersect.ts`** function‑for‑function.
- **`npm test` green before any milestone is declared done**, and every milestone verified in a *real browser* via the Chrome DevTools MCP tools: read the console (zero errors/warnings tolerated), run `?selftest` and `?parity`, capture screenshots into `docs/screenshots/`.

### A — Augment (`PLAN.md`)

The planning phase produced an **814‑line architecture document** — 20 sections, written before a single line of application code. It contains:

- the renderer decision and *why* (Whitted compute‑shader ray tracing chosen over rasterization+SSR, full path tracing, SDF marching, and hybrids — each rejected with a reason);
- the three governing formulas, stated once and reused everywhere:
  - the ray equation **P(t) = O + tD**,
  - the law of reflection **R = D − 2(D·N)N**,
  - the **Schlick Fresnel** approximation **F = F₀ + (1 − F₀)(1 − cos θ)⁵**;
- eight milestones, each carrying *goal / files / key decisions / visible output / tests / risks / done‑criteria*;
- a **12‑item risk table (R1–R12)** with mitigations;
- the performance budget arithmetic (≈3.6 billion intersection tests/sec worst case at 720p — hence the 0.75 render‑scale default and the bounce caps);
- an 18‑point acceptance checklist.

Crucially, before the plan was frozen the agent ran a **`grill-me` session**: nine design decisions resolved through interactive Q&A rather than silent assumption, then recorded as **`PLAN.md` §0 — "Decision Log — grilled and locked"**:

| Decision | Locked choice |
|---|---|
| Camera | Orbit (drag‑rotate, wheel‑zoom), no walk collision |
| Mirror control | Yaw‑only, **15° detents** (testable discrete states) |
| Level scope | **One** polished level (Chamber 01) |
| Art direction | Dark vault, ember beam |
| Bloom | Promoted from the cut list to a planned M8 feature |
| Audio | Three procedural WebAudio cues |
| Repo | `git init` here, one commit per milestone |
| Distribution | Local, deploy‑ready static bundle |
| Verification | Agent‑driven via Chrome DevTools MCP |

That grilling is why the project never thrashed on fundamentals mid‑build.

### M — Map (the milestone ladder)

Eight ordered milestones, each sized to roughly one work session, from *"WebGPU clears the canvas"* to *"the demo ships."* The map is `PLAN.md` §13; each milestone is a gate, not a suggestion.

### P — Proof (verification culture)

Every milestone ended the same way: `npm test` green → `?selftest` (a boot smoke test that includes a real GPU center‑pixel readback) → `?parity` (the shader‑math harness) → a scripted Chrome DevTools MCP check with the console read clean → screenshots saved → a worklog entry written → one commit. FPS was measured **every milestone**, and every regression was explained, not waved away.

---

## The load‑bearing idea: the R6 defense

The single most important engineering decision in the whole project is the mitigation for **risk R6 — "the CPU beam simulation and the GPU visuals disagree, and the game feels broken."**

MirrorForge has *two* ray systems: a GPU tracer that makes the scene beautiful, and a pure‑function CPU `BeamSimulator` that decides the puzzle. If they ever disagree about where a beam goes, the game is subtly, maddeningly wrong. The defense:

1. **One source of truth.** `Scene` owns all geometry; both consumers read from it, neither copies it.
2. **Mirrored math.** Every intersection routine exists once in `math/intersect.ts` (TypeScript) and once in `shaders/intersect.wgsl` (WGSL), written function‑for‑function from the same spec.
3. **Shared test vectors.** `tests/vectors/intersections.json` holds hand‑computed cases (it grew from 17 to 23 as capsules were added). The TypeScript suite consumes them directly.
4. **A GPU parity harness.** `?parity` uploads those same vectors to a tiny compute pass running the **production** `intersect.wgsl` and reads the results back — proving the *shipping shader*, not a copy, agrees with the CPU to 1e‑4. It ended the project at **PARITY PASS 23/23**.
5. **Beams generated *from* simulator output.** The glowing capsules you see are built from the simulator's segment list, so the drawn beam *cannot* contradict the puzzle logic — it's the same data.

This is the kind of structural correctness guarantee that `xhigh`'s deep reasoning is actually good at designing, and it paid off: in Milestone 5 the live, rendered beam matched the hand‑computed hit points **to three decimal places.**

---

## How to read this set

- **[`02-milestone-chronicle.md`](./02-milestone-chronicle.md)** — the eight milestones, what each shipped, the bugs caught, the FPS numbers.
- **[`03-token-economics.md`](./03-token-economics.md)** — the transparent cost reveal and the estimation methodology.
- **[`04-experience-and-verdict.md`](./04-experience-and-verdict.md)** — what it actually felt like to run `xhigh` for the first time at this scale.
