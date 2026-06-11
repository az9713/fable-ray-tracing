# The MirrorForge Journey — Building with Claude Fable 5 (`xhigh`)

> A transparent, first-hand record of building **MirrorForge** — a WebGPU
> ray-traced mirror-puzzle game — across 8 milestones using **Claude Fable 5**
> in **`xhigh`** effort mode inside Claude Code. The goal of this set is honesty
> about a powerful but expensive way of working: what it produced, what it cost,
> and what it felt like the first time.

The experiment was sparked by the YouTube video
**["Anthropic's New Claude Fable 5 is Insanely Good at Coding"](https://www.youtube.com/watch?v=I3PYGi_tGy0&t=6s)**.
This is one developer's attempt to recreate it at full scale — and to measure the
bill, not just the result.

## The one-screen summary

| What | Value |
|---|---|
| Model / effort | Claude **Fable 5**, **`xhigh`** ("just below maximum") |
| Plan | Claude **Max** (Fable 5 promo-included until Jun 22) |
| Outcome | A playable ray-traced game: **8/8 milestones, 21/21 acceptance criteria, 102 tests** |
| Code | ~4,632 lines `src/` (TypeScript + WGSL), ~1,094 lines tests, **zero runtime deps** |
| Docs | 814-line `PLAN.md` + a 9-file, 1,436-line technology guide |
| Calendar span | **~26 hours** (Jun 10 ~05:00 → Jun 11 07:25) |
| Active build time | A small fraction of that — **the rest was usage-window reset waits** |
| The shock | **Planning alone drove a full 5-hour window to 100% — before one line of code** |
| The real cost | **Throughput, not dollars.** The rolling 5-hour cap, not money, was the binding constraint |
| Largest single turn | **42m 13s / 74.0k output tokens** (during Milestone 5) |

## The four documents

Read them in order, or jump to what you came for:

1. **[01 — Origin & Method](01-origin-and-method.md)**
   Where the idea came from, the `PROMPT.md` brief, and the **RAMP** method that
   made an 8-milestone build land with near-zero rework: the `CLAUDE.md` rulebook,
   the 814-line `PLAN.md`, the 9-decision `grill-me` log, and the **R6 defense**
   (the one geometry source + mirrored CPU/GPU math + parity harness that kept the
   whole thing coherent).

2. **[02 — Milestone Chronicle](02-milestone-chronicle.md)**
   The build, milestone by milestone (planning → M8 ship): what shipped, the FPS,
   and the war stories — the dual-GPU `powerPreference` trap, the recursion-free
   Whitted loop in WGSL, hand-computed beam hits matching the live render to 3
   decimals, the stale-worktree double-run, the "sacred" solvability test, and the
   occluded-window FPS false-alarm.

3. **[03 — Token Economics](03-token-economics.md)**  ← *the cost reveal*
   The centerpiece. Exactly **what the CLI measures vs. what must be estimated**,
   a per-milestone usage ledger, two independent estimation paths that converge on
   an order of magnitude (**~5–14M billable-equivalent tokens** for the project
   under a stated, reader-verifiable assumption), and the throughput-not-money
   argument. Includes a frank "what we can't claim" caveats box.

4. **[04 — The Experience and the Verdict](04-experience-and-verdict.md)**
   The human side: the planning shock, the build-a-little-then-**wait** rhythm,
   a balanced *Powerful vs. Expensive* assessment, the **rolling-window mental
   model** nobody warns you about, and an earned verdict on who `xhigh` is — and
   isn't — for.

## The per-milestone ledger (canonical)

Owned by [doc 03](03-token-economics.md); reproduced here for orientation. The
`5h Δ` column is the **directly-observed** rolling-window usage; it **resets every
5 hours**, so the deltas are clean only *within* a window and **do not sum**.

| Phase | Commit | Wall-clock | 5h Δ (observed) | The developer's note |
|---|---|---|---|---|
| Planning | *(pre-code)* | →06-10 11:14 | 69% → **100% cap** → reset | hit the cap before code |
| M1 — WebGPU init | `bb5ae1f` | 06-10 11:29 | 5% → 29% (~24 pts) | *"42% in <30 min !! stop it"* |
| M2 — Camera & scene | `b4e7482` | 06-10 16:28 | → 27% (~27 pts) | *"28% used for milestone 2"* |
| M3 — Materials & light | `74bfbb1` | 06-10 16:46 | 27% → 47% (~20 pts) | *"58% for both milestone 2,3"* |
| M4 — Reflections | `1abd51e` | 06-10 19:55 | 48% → ~90% (~30–42 pts) | *"61%→90%", "nothing like van zyls"* |
| M5 — Beam sim | `9c4d359` | 06-10 23:20 | 2% → 56% (~54 pts) | the 42m / 74k-token turn |
| M6 — Playable puzzle | `cfc358f` | 06-11 00:04 | not cleanly read | 914-insertion commit (largest) |
| M7 — Overlay & perf | `043a4fa` | 06-11 06:36 | 13% → 20% (~7 pts) | *"18%"* |
| M8 — Bloom, audio, ship | `a42cf11` | 06-11 07:25 | 20% → 45% (~25 pts) | the demo ships |

## A note on these docs

This documentation set was itself produced by a **parallel team of agents** — more
meta-cost, fittingly admitted in a transparency record. The numbers are drawn from
the actual Claude Code session transcripts (`.ignore/cc*_optics.txt`, kept out of
the repo), the git history, and the developer's own handwritten usage annotations.
Where a figure is derived rather than measured, [doc 03](03-token-economics.md) says
so and shows the arithmetic.
