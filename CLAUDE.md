# MirrorForge — Agent Rules

## Prime directives
1. PLAN.md is the architecture authority. Deviations require updating PLAN.md first, with a one-line rationale.
2. Work strictly by milestone (PLAN.md §13). Do not start milestone N+1 until N's done-criteria are met and summarized in docs/worklog.md.
3. Never jump into implementation without restating (briefly) what the current milestone step requires and which files it touches.

## Code style
- TypeScript strict mode; no `any` outside ScenePacker's raw buffer views.
- No classes where a plain function/module suffices; no inheritance hierarchies — composition only.
- Zero runtime dependencies. Adding ANY dependency (even dev) requires explicit justification in the worklog summary.
- No per-frame allocations in the frame path (GameLoop → Renderer → upload). Reuse scratch objects/arrays.
- Constants (EPS, MAX_BOUNCES, buffer capacities) live in src/math/constants.ts and are imported — never re-typed as literals, especially not separately in TS and WGSL-injection code.

## Architecture
- Dependency direction: math/ ← engine/ ← game/. shaders/ mirrors math/intersect.ts. Never violate.
- Scene is the single source of truth for geometry. BeamSimulator and ScenePacker both read from it; neither owns copies.
- BeamSimulator stays a pure function: (scene, emitter) → BeamResult. No side effects, no time, no randomness.
- Keep it simple: typed registries, no ECS, no scene graph, no event bus. If a structure feels clever, it's wrong.

## Shaders
- One WGSL file per concern (raytrace / intersect / shading / rand / bloom / blit); ShaderManager concatenates in declared order.
- Every struct layout change in WGSL requires the matching ScenePacker change AND the packer layout test update in the same commit.
- After any change to intersect.wgsl or math/intersect.ts: run npm test AND the ?parity harness. Both must pass.
- Surface getCompilationInfo() output on every compile; a shader warning is treated as an error.

## Testing & verification
- npm test must be green before any milestone is declared done. New math/logic ships with tests in the same commit.
- After each milestone: run the dev server, check the browser console is clean, run ?selftest, capture a screenshot, and append a summary to docs/worklog.md (what changed, verification evidence, current FPS, open issues).
- The level must always remain solvable: tests/level.test.ts is sacred. If a tuning change breaks it, the change is wrong.

## Performance
- Record FPS (overlay or console) in every milestone summary. A regression >15% must be explained or fixed before proceeding.
- Optimize only with a measurement in hand. The two sanctioned knobs are renderScale and maxBounces; new optimization machinery needs a recorded justification.

## Scope
- Bloom (quarter-res chain, M8) and the three procedural audio cues (M8) are IN scope per the decision log. The cut list — extra levels, refraction, meshes, BVH, fuller soundscape — is OFF the table unless every acceptance criterion is already ticked.
- New ideas go to README "Future work", not into code.

## Workflow
- One git commit per milestone; the commit message body is the worklog summary. Never declare a milestone done without committing.
- Verify each milestone in a real browser via the Chrome DevTools MCP tools: console read, ?selftest, screenshots saved to docs/screenshots/. A milestone without a screenshot is not done.
