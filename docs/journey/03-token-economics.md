# 03 — Token Economics: A Transparent Cost Reveal

> The honest accounting of what it cost — in usage, in time, and in patience —
> to build MirrorForge with **Claude Fable 5 at `xhigh` effort** inside Claude
> Code. This is the centerpiece of the journey docs. Every other document defers
> to the methodology and the per-milestone table below.

This started as a curiosity sparked by the YouTube video
[*Anthropic's New Claude Fable 5 is Insanely Good at Coding*](https://www.youtube.com/watch?v=I3PYGi_tGy0&t=6s).
The video shows the capability. This document shows the **bill** — the part the
demo reels leave out. The short version: the model is extraordinary, and
`xhigh` is the most expensive way to run it, but **the cost that actually
shaped the experience was not dollars — it was a rolling usage cap that turned a
roughly one-day build into a 26-hour calendar marathon of work-then-wait.**

---

## 1. The headline numbers

| What | Value |
|---|---|
| Model / effort | Claude **Fable 5**, **`xhigh`** effort ("just below maximum") |
| Plan | Claude **Max**, with Fable 5 *promo-included* until Jun 22 ("then switch to usage credits") |
| Calendar span | ~26 hours (Jun 10 ~05:00 → Jun 11 07:25) |
| Active build time | A small fraction of that — the rest was **usage-window reset waits** |
| Planning cost | An **entire 5-hour window driven to 100%** — before one line of code |
| Milestones | 8, one git commit each |
| Code delivered | ~4,632 lines `src/` (TS + WGSL), ~1,094 lines tests (102 tests) |
| Docs delivered | PLAN.md 814 lines + a 9-file, 1,436-line technology guide |
| Largest single turn observed | **42m 13s · 74.0k output tokens** (during M5) |
| Acceptance | All 21 criteria met |

---

## 2. Methodology — what is measured vs. what is estimated

This section is the credibility core. **Read it before trusting any number in
the table.**

### 2.1 What the Claude Code CLI actually exposes

The status bar reports three live gauges and nothing else cost-related:

```
| Fable 5 | mythos_van_zyl | main | ctx 37% | 5h 48% | 7d 32% |
```

- **`5h NN%`** — fraction of the **rolling 5-hour** Max-plan allowance consumed.
- **`7d NN%`** — fraction of the **rolling 7-day** allowance consumed.
- **`ctx NN%`** — how full the *context window* is (unrelated to billing).

Sporadically, after a turn, the CLI also prints a **single-turn output-token
counter**:

```
✶ Considering… (5m 33s · ↓ 14.0k tokens · thinking more with xhigh effort)
```

That `14.0k` is **output tokens for that one turn only**. It does **not**
include the turn's input tokens, its (often much larger) *thinking* tokens, or
cache-read tokens.

### 2.2 What this means for token accounting

Three hard limitations follow, and they are why **no clean per-milestone
raw-token total exists**:

1. **No session total.** The CLI never sums tokens for a session or milestone.
   The only cumulative signal is the window-percentage gauge.
2. **The window resets.** The 5-hour gauge is a *rolling* window. Across this
   26-hour project it reset **at least four times**. So a "milestone delta" in
   `5h %` is only meaningful **within a single window** and **cannot be summed**
   across the project. (You cannot add M1's 24 points to M2's 28 points and get
   "52% of one window" — they were different windows.)
3. **The visible token counter is a floor, not a total.** It shows output only.
   At `xhigh`, *thinking* tokens and re-read/cached *input* tokens dominate the
   true cost. A turn that printed "14.0k tokens" likely billed several times that
   once thinking + input are counted.

### 2.3 The two estimation paths (and why we report both)

- **Path A — Window-percentage (primary, lived).** The `5h %` deltas the
  developer actually watched tick up. This is the *real* metric of the
  experience: it is what gated the work and triggered the pauses. Its weakness
  is that "% of a 5-hour Max allowance" is a fraction of a budget Anthropic does
  **not publish as a fixed token number**, and it resets between milestones.
- **Path B — Bottom-up per-turn counters (cross-check, a floor).** Sum the
  visible per-turn output counters and scale by a plausible multiplier for the
  unshown input + thinking + cache tokens. This produces an order-of-magnitude
  token figure that we can sanity-check *against* Path A.

When the two paths are made to agree (Section 5), the convergence is itself the
strongest validation we can honestly offer. **Any absolute token number in this
document is order-of-magnitude and carries the assumptions stated inline.**

---

## 3. The per-milestone ledger (Path A — observed)

`5h Δ` is the observed change in the 5-hour gauge **within that milestone's
window**. Where the developer's handwritten annotation disagrees with the
status-bar delta, **both are shown** — the discrepancy is real and is part of an
honest record (the annotation often reflects a glance at a slightly different
moment, or conflates "this session" with "this window").

| Phase | Commit | Wall-clock | 5h Δ (observed) | Developer annotation |
|---|---|---|---|---|
| **Planning** | *(pre-code)* | → Jun 10 11:14 | **69% → 100% (CAP)** → reset | hit the cap before any code |
| **M1** WebGPU init | `bb5ae1f` | Jun 10 11:29 | 5% → 29% (**~24 pts**) | *"Milestone 1 takes 42% in < 30 min !! stop it"* |
| **M2** Camera/scene | `b4e7482` | Jun 10 16:28 | new window → 27% (**~27 pts**) | *"28% used for milestone 2"* |
| **M3** Materials/light | `74bfbb1` | Jun 10 16:46 | 27% → 47% (**~20 pts**) | *"58% for both milestone 2,3"* |
| **M4** Reflections | `1abd51e` | Jun 10 19:55 | 48% → ~90% (**~30–42 pts**) | *"61% → 90% for Milestone4"*, *"nothing like van zyls"* |
| **M5** Beam sim | `9c4d359` | Jun 10 23:20 | new window, 2% → 56% (**~54 pts**) | contains the 42m / 74k-token turn |
| **M6** Playable puzzle | `cfc358f` | Jun 11 00:04 | *(not cleanly read)* — largest commit (914 ins) | — |
| **M7** Overlay/perf | `043a4fa` | Jun 11 06:36 | 13% → 20% (**~7 pts**) | *"18%"* |
| **M8** Bloom/audio | `a42cf11` | Jun 11 07:25 | 20% → 45% (**~25 pts**) | — |

### Reading the ledger

- **Planning was the single most expensive phase by window share** — it drove a
  full 5-hour window to **100%** producing only `PLAN.md` (an 814-line, 20-section
  design doc) and a grilling Q&A. Deep `xhigh` reasoning with no code output is
  pure thinking-token spend, and it is *not cheap*.
- **The early milestones (M1–M4) were the heaviest code phases**, each burning
  **~20–42 points** of a 5-hour window. M1 alone alarmed the developer enough to
  write *"stop it"*.
- **The later milestones (M7 especially, ~7 pts) were far cheaper** — by then the
  architecture was settled, edits were surgical, and less net-new reasoning was
  required per feature.
- **M5 was the cost spike**, including the **42-minute, 74k-output-token** single
  turn — the largest observed in the entire project.

---

## 4. The per-turn counters (Path B — observed floor)

Every per-turn token counter that appeared in the transcripts:

| Phase | Duration | Output tokens | Effort note |
|---|---|---|---|
| Planning | 18s | 0.5k | high effort |
| Planning | 1m 36s | 4.1k | xhigh |
| Planning | 1m 55s | 4.9k | — |
| Planning | 5m 33s | **14.0k** | xhigh, "thinking more" |
| M4 | 37s | 1.6k | xhigh |
| M5 | 15s | 0.7k | — |
| M5 | 5m 8s | 18.8k | — |
| **M5** | **42m 13s** | **74.0k** | the single largest turn |
| M5 | 1m 49s | 5.7k | — |
| M7 | 2m 31s | 6.9k | — |
| Docs | 25s | 1.2k | — |

These are the **only** turns where the CLI surfaced a counter — perhaps a dozen
of the *hundreds* of turns across the project. They establish a **floor**, not a
total. What they reveal:

- Substantive `xhigh` turns commonly emit **5k–19k output tokens each**.
- Outliers exist at **74k** output in a single turn.
- Output token count tracks roughly with wall-time, but not linearly —
  thinking-heavy turns are slow per output token.

---

## 5. Deriving an order-of-magnitude token estimate

> **Everything in this section is an estimate built on a stated assumption.**
> It is offered so the reader has *a* number, not *the* number.

### 5.1 Bottom-up (from Path B)

A milestone involved roughly **15–40 assistant turns** (file writes, edits,
shell commands, browser-driven verification, worklog/commit). Taking a
conservative average of **~4k output tokens/turn × ~25 turns ≈ 100k output
tokens** per milestone.

At `xhigh`, *thinking* tokens typically run several times output, and each turn
re-reads a large (cached) context. A conservative **billable-equivalent
multiplier of ~5–15×** output gives:

```
100k output × 5–15  ≈  0.5M – 1.5M total tokens per milestone
```

Across planning + 8 milestones (~9 phases):

```
9 × (0.5M – 1.5M)  ≈  ~5M – 14M total tokens for the whole project
```

**Order of magnitude: single-digit-to-low-double-digit millions of tokens.**

### 5.2 Top-down (from Path A) and the convergence check

The milestones each consumed roughly **20–40%** of a 5-hour window. If the
bottom-up figure of **~0.5M–1.5M tokens/milestone** is right, then a *full*
5-hour window implies:

```
(0.5M – 1.5M) ÷ 0.30  ≈  ~1.7M – 5M tokens per full 5-hour window
```

So **if you assume one full 5-hour Max window ≈ ~2–5M billable-equivalent
tokens** — *an assumption you must verify against your own plan; Anthropic does
not publish this as a fixed number* — then the two independent methods **agree**.
That agreement is the most honest validation available here: two different
readings of the same opaque meter land in the same range.

### 5.3 Per-milestone token ranges (derived, illustrative)

Using the **~2–5M tokens-per-window** anchor and the observed `5h Δ`:

| Phase | 5h Δ | Derived token estimate *(at 2–5M/window)* |
|---|---|---|
| Planning | ~100% (a full window) | **~2M – 5M** |
| M1 | ~24% | ~0.5M – 1.2M |
| M2 | ~27% | ~0.5M – 1.4M |
| M3 | ~20% | ~0.4M – 1.0M |
| M4 | ~30–42% | ~0.6M – 2.1M |
| M5 | ~54% | ~1.1M – 2.7M |
| M6 | *(unread)* ~est. 25–40% | ~0.5M – 2.0M |
| M7 | ~7% | ~0.14M – 0.35M |
| M8 | ~25% | ~0.5M – 1.25M |

Do **not** read these as precise. They are the window-percentage gauge
multiplied by an assumed window size. Change the assumption and every number
scales with it.

---

## 6. The real cost was throughput, not money

This is the most important finding in the document, and the demo reels never
show it.

Because Fable 5 was **promo-included** in the Max plan during this window, the
marginal **dollar** cost of each milestone was effectively zero. The binding
constraint was the **rolling 5-hour usage cap**. When you drive that gauge to
100%, you cannot continue — you **wait for the rolling window to recover**.

The git timestamps make the work-then-wait rhythm undeniable:

| From → To | Gap | What the gap was |
|---|---|---|
| M1 `11:29` → M2 `16:28` | **~5 h** | waiting for the 5-hour window to reset |
| M3 `16:46` → M4 `19:55` | ~3 h | partial reset wait |
| M4 `19:55` → M5 `23:20` | ~3.5 h | *"reset in 1hr 8min"*, *"pause till next reset"* |
| M6 `00:04` → M7 `06:36` | **~6.5 h** | overnight reset wait |

The developer's own annotations narrate it in real time:
*"pause till next reset for milestone 4"*, *"reset in 1hr 8min"*,
*"Milestone 1 takes 42% in < 30 minutes !! stop it"*.

**Active agent time across all 8 milestones was on the order of ~2 hours of
wall-clock work** (the per-milestone "✻ Cooked for…" timers ran 9–18 minutes
each). Yet the project spanned **~26 calendar hours**. The difference —
roughly 24 hours — was **almost entirely spent waiting for the meter to
refill.** At `xhigh`, you burn a 5-hour budget in well under an hour of real
work, then you are idle for hours.

That is the true face of "expensive mode": not a scary invoice, but a
**throughput ceiling** that makes a one-sitting project into a two-day one.

---

## 7. What we CAN'T claim (caveats box)

> - **No exact token totals.** The CLI exposes window percentages and sporadic
>   output-only per-turn counters. Every absolute token figure here is derived
>   under a stated, reader-verifiable assumption.
> - **Window percentages don't sum.** The 5-hour gauge reset 4+ times; cross-
>   milestone addition is invalid. Per-milestone deltas are within-window only.
> - **Output ≠ total.** The visible per-turn counters omit input, thinking, and
>   cache-read tokens — which dominate at `xhigh`. Path-B figures are floors
>   scaled by an assumed multiplier.
> - **The window-size anchor (~2–5M tokens) is an assumption,** reverse-derived
>   for internal consistency, not a published Anthropic figure. Substitute your
>   own and rescale.
> - **M6's window delta was not cleanly captured**; its estimate is inferred from
>   commit size (914 insertions, the largest) and neighboring milestones.
> - **Dollar cost was ~zero here only because Fable 5 was promo-included.** After
>   Jun 22 the same work bills against usage credits — the dollar story would be
>   entirely different and is **not** measured here.

---

## 8. The one-paragraph takeaway

Planning at `xhigh` ate a whole 5-hour window producing nothing but a design
doc. The four heaviest milestones each cost 20–42% of a window; the polish
milestones cost far less. A single turn hit 74k output tokens over 42 minutes.
Best order-of-magnitude estimate for the entire build is **single-digit-to-low-
double-digit millions of tokens**. But the number that actually governed the
experience was never tokens or dollars — it was a **rolling 5-hour cap** that
forced the developer to build in ~10-minute bursts separated by multi-hour
waits, stretching ~2 hours of real agent work across ~26 hours of calendar
time. Fable 5 `xhigh` is, in the most literal sense, *powerful but expensive* —
and the expense is paid in **waiting**.
