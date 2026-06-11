# 04 — The Experience and the Verdict

*The subjective half of the story. For the hard numbers and how they were estimated, see [03-token-economics.md](./03-token-economics.md) — this document deliberately cites the usage gauges qualitatively and sends you there for figures.*

---

## How it started

This project did not begin with a spec. It began with a YouTube video:
**"Anthropic's New Claude Fable 5 is Insanely Good at Coding"**
(https://www.youtube.com/watch?v=I3PYGi_tGy0&t=6s).

The pitch in that title is a dare. *Insanely good* invites exactly one
response from a curious developer: *prove it — on my machine, on a real
problem, not a toy.* So the brief that became `PROMPT.md` was written to be
genuinely hard on purpose — a browser game engine with WebGPU compute-shader
ray tracing, shader programming, a deterministic puzzle simulator, and a
performance budget — explicitly "not a toy CRUD app, dashboard, todo app, or
basic game demo." Then the model was switched to **Fable 5**, the effort dial
was pushed past `high` to **`xhigh`** ("Deeper reasoning than high, just below
maximum"), and the experiment was on.

That framing matters for everything below. This was a **first extensive
hands-on run with the most expensive mode the plan offers**, undertaken by
someone who had just watched somebody else make it look easy. The folder is
named `mythos_van_zyl`. The single most revealing annotation the developer
left on the raw transcripts is three words long:

> **"nothing like van zyls"**

That is the sound of measuring yourself against the demo that inspired you and
finding the experience rougher, slower, and costlier than the highlight reel
suggested. Most of this document is an attempt to take that feeling seriously
and turn it into something useful for the next person.

---

## The planning shock

The very first lesson arrived before a single line of application code existed.

The plan was produced in *planning mode only*: read the brief, run a structured
design interrogation (the `grill-me` skill walked through nine real decisions —
camera model, mirror control, level scope, art direction, bloom, audio, repo
layout, distribution, verification — each one locked with a recommendation and a
rationale), then write `PLAN.md`. The result was an **814-line architecture
document** with a decision log, ray-budget arithmetic, a twelve-item risk
table, and eight fully-specified milestones.

It was excellent work. It also **drove the 5-hour usage window straight to
100%** — the cap — *with zero code written*. Thinking, at `xhigh`, is not free,
and a deep planning pass over a hard domain is pure thinking. A single planning
turn in the transcript is stamped *"5m 33s · ↓ 14.0k tokens · thinking more
with xhigh effort."* Multiply that discipline across a full grilling-plus-plan
session and you exhaust an allowance designed for hours of work, on the
*preamble*.

The emotional beat here is important: you can do everything right — plan first,
refuse to cowboy-code, follow the skill — and still hit a wall you didn't know
was there. On `xhigh`, the planning you were told to do is itself a major line
item.

---

## The rhythm: build a little, then wait

What followed was not a sprint. It was a **stutter** — and learning to live
with that stutter *is* the experience of this mode.

Milestone 1 (WebGPU init, scaffold, an animated gradient on screen) landed and
the developer's reaction is preserved verbatim:

> **"Milestone 1 takes 42% in < 30 minutes !!"**
> **"stop it"**

Nearly half a five-hour allowance, gone, for *the canvas turning on*. The
"stop it" is not an instruction to the model — it's an exhale. From that point
the project takes on a distinct, unmistakable cadence visible in the commit
timestamps:

- **M1** committed 11:29 — then a ~5-hour gap.
- **M2** at 16:28, **M3** at 16:46 (back-to-back inside one fresh window).
- **M4** at 19:55 — preceded by the note **"pause till next reset for
  milestone 4"** and, later, **"reset in 1hr 8min"**, the developer literally
  watching a clock for the allowance to recover.
- **M5** at 23:20, **M6** at 00:04 — then a ~6.5-hour overnight gap.
- **M7** at 06:36, **M8** at 07:25.

Eight milestones, ~26 hours of calendar time, and the large majority of those
hours were **not spent computing — they were spent waiting** for a rolling
window to refill. The work itself, summed across the active turns, is a small
fraction of the wall clock. The bottleneck was never the developer's ideas or
the model's ability. It was throughput.

And then, at the end of the stutter: a finished thing. A dark mirrored vault
that fades in, an ember beam you bend through 15° detents, true reflections of
that beam *inside* the mirrors, a receiver that floods the room with light when
you solve it, a door that slides open, a chime. Playable. Verified. Committed.
The satisfaction is real and it is earned — but you pay for it in patience, not
just in usage.

---

## Powerful vs. Expensive

Every row below is grounded in something that actually happened during the
eight milestones.

| **Powerful** (what `xhigh` + plan-first bought) | **Expensive** (what it cost) |
|---|---|
| **Plan-first discipline paid off.** An 814-line PLAN + 9 locked decisions meant 8 milestones landed *in order* with near-zero rework or backtracking. | **Planning alone capped a 5-hour window.** The preamble — no code — exhausted an entire allowance. |
| **Deep reasoning solved genuinely hard problems in one pass.** A recursion-free Whitted bounce loop in WGSL (a language with no recursion); a beam simulator whose hand-computed hit points matched the live GPU render to **3 decimal places**. | **Per-turn latency is high.** Turns routinely ran 1–5 minutes of visible thinking; one turn ran **42 minutes / 74k output tokens**. You do not iterate quickly. |
| **CPU/GPU correctness was provably defended.** The R6 risk (visual tracer vs. logic disagreeing) was killed with shared TS/WGSL test vectors and a GPU parity harness running *production shader code* — **23/23 PASS**. | **The meter is opaque and resets.** You watch a *percentage* climb, not a dollar or token total, and it refills every 5 hours — so multi-day budgeting means pacing around invisible boundaries you can't see until you hit them. |
| **It verified its own work.** Every milestone was auto-driven through Chrome DevTools MCP: clean console, `?selftest`, `?parity`, screenshots, measured FPS with **every regression explained** (e.g. −24.7% at M5 traced precisely to a 7→10 primitive count). | **Switching effort is costly.** Changing the effort dial mid-session re-reads the entire conversation ("Your next response will be slower and use more tokens") — there's a real toll just to change your mind about how hard to think. |
| **It caught its own false signals.** It diagnosed an occluded-window rAF throttle that was faking a `SELFTEST FAIL`, and a stale background git worktree silently double-running the test suite — neither was a real bug. | **No fast lane for trivial steps.** Mechanical edits and dependency bumps think just as hard as architecture decisions unless you remember to downshift; the floor cost per action is high. |
| **Honest engineering judgment.** It *skipped* optional work (GPU timestamp queries) with a written reason, refused to over-build, and flagged recording-day caveats instead of overclaiming. | **The throughput ceiling shapes the project, not you.** "Pause till next reset" is a planning constraint that has nothing to do with the code and everything to do with the plan. |
| **The output is real.** ~4,600 lines of strict TypeScript + WGSL, **102 passing tests**, a playable ray-traced game, **zero runtime dependencies**. | **~26 hours calendar time** for what is, in compute terms, a few hours of work — the difference is reset-waiting. |

The honest summary of the table: **the quality is not in dispute.** `xhigh`
genuinely reasoned through architecture, graphics math, shader constraints, and
performance budgets, and it produced correct, tested, self-verified code. What
you trade for that is *speed and predictability of consumption*. You are buying
depth, and depth is slow and front-loaded.

---

## The rolling-window mental model (the thing nobody warns you about)

If you take one practical lesson from this run, take this one, because it is
the single biggest gap between the highlight-reel video and the lived
experience:

**On `xhigh`, your constraint is throughput, not price.**

The Max plan does not meter you in dollars-per-task that you can watch tick up
and stop at a budget. It meters you against a **rolling 5-hour window** (and a
7-day window behind it). When the 5-hour gauge hits 100%, you stop — not
because you've spent "too much money," but because the window is full and the
only cure is *time*. The gauge then refills gradually as the oldest usage ages
out.

Three consequences fall out of this, and all three surprised the developer on
his first run:

1. **You cannot finish a hard project in one sitting.** Planning + four
   milestones is enough to cap you. The project's natural unit is not "a day of
   work," it's "what fits in one window before you wait for the next."

2. **Per-milestone cost doesn't cleanly add up.** Because the window resets
   between work sessions, the usage percentages the developer wrote down
   (M2 ≈ 28%, planning → 100%, etc.) are each *a fraction of whichever window
   was active at the time* — not slices of one shared budget. (This is exactly
   why [03-token-economics.md](./03-token-economics.md) has to be careful about
   methodology, and why any single "total token" number is an estimate.)

3. **Pacing is a skill you develop in real time.** The annotations
   "pause till next reset for milestone 4" and "reset in 1hr 8min" are the
   developer *inventing the discipline mid-project* — sequencing heavy
   milestones to start at the top of a fresh window, and parking lighter
   cleanup for the tail of a nearly-full one.

Nobody tells you this before your first big `xhigh` session. The video shows
the output; it does not show the developer watching a clock at 1 a.m. waiting
for a percentage to drop.

---

## Who this mode is for — and who it isn't

**Reach for `xhigh` when:**

- The problem is **genuinely hard and architecture-heavy** — novel domains,
  graphics/shader/systems work, anything where a wrong early decision is
  expensive to unwind. The plan-first depth here prevented the rework that
  would have cost far more than the thinking did.
- **Correctness is critical** and one-pass-done beats fast-but-wrong. The
  CPU/GPU parity defense and the "sacred" solvability test are the kind of
  guarantees worth paying deep reasoning for.
- You can **work asynchronously** and don't need the answer in the next two
  minutes. If you're going to step away anyway, the per-turn latency stops
  mattering.
- You're willing to **pace around the window** — to treat the 5-hour reset as a
  real project constraint and sequence work accordingly.

**Don't reach for `xhigh` when:**

- The work is **iterative or exploratory** — rapid prototyping, "try five
  variations and eyeball them," debugging by poking. You want fast, cheap turns
  there, and `xhigh` will think for minutes on questions that deserve seconds.
- The task is **mechanical** — renames, formatting, dependency bumps, glue
  code. The floor cost per action is too high to justify.
- You're **time-pressured in the short term**. A capped window with a multi-hour
  refill is the wrong tool for a deadline today.
- You **need a visible spend ceiling**. The percentage gauge is not a budget
  line you can reason about the way you'd reason about dollars.

A useful instinct that emerged from this run: **plan and architect on `xhigh`,
then consider dropping effort for the mechanical stretches of implementation.**
The deep mode earns its cost on the decisions; much of the typing afterward does
not need it.

---

## The verdict on a first extensive `xhigh` run

It is, genuinely, *insanely good at coding* — the video's title is not wrong.
Across eight milestones it reasoned through WebGPU initialization, column-major
matrix math, ray–primitive intersection in two languages held in lockstep, a
Whitted bounce loop without recursion, progressive accumulation, a deterministic
puzzle simulator, a finite-state game loop, an FPS watchdog, and a bloom chain —
and it **verified every step in a real browser**, caught its own false alarms,
and shipped a playable, tested artifact with zero runtime dependencies. Nothing
about the *capability* disappoints.

What the highlight reel omits — and what "nothing like van zyls" is really
about — is that this capability arrives **slowly and front-loaded**, metered by
a rolling window that you will hit, probably during planning, before you feel
like you've started. The first `xhigh` project is as much about learning to
*pace* as it is about learning what the model can do. The shock is not that it's
expensive in money; it's that the cost shows up as **time and patience**, in a
currency (a resetting percentage) you've never had to budget in before.

Would the developer do it again? For a problem this hard — yes, but
*deliberately*: heavy reasoning reserved for the architecture and the
correctness-critical cores, lighter effort for the mechanical middle, and the
whole thing sequenced around the 5-hour windows from the start instead of
discovered the hard way at "Milestone 1 takes 42% in < 30 minutes !!"

Powerful, then. Also expensive. Both words are load-bearing, and now — having
actually done it rather than watched someone else — the developer knows exactly
what each one means.

---

## A note on this document

In the spirit of full transparency: **this very documentation set was produced
by a parallel team of agents**, dispatched to explore and write up the journey
from different angles. Which means the act of documenting a first expensive-mode
experience itself spent more of the expensive mode. That is either ironic or
fitting, depending on your mood — and it is exactly the kind of meta-cost a
transparency report ought to admit to rather than hide.

---

*Next / related: [03-token-economics.md](./03-token-economics.md) for the
numbers and the estimation methodology · [02-milestone-log.md](./02-milestone-log.md)
for what was built at each step · [01-origin-and-planning.md](./01-origin-and-planning.md)
for the brief and the planning phase.*
