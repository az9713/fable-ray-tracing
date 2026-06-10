# MirrorForge Worklog

Per-milestone summaries (PLAN.md §17). Each entry: what changed, verification
evidence, current performance, open issues. Newest entries at the bottom.

---

## Milestone 1 — WebGPU initializes and clears canvas (2026-06-10)

**Built:** git repo + Vite/TypeScript scaffold (zero runtime deps; devDeps: vite 7.3.5,
typescript, vitest, @webgpu/types — the latter is types-only, justified because TS does
not ship WebGPU definitions). Modules: `WebGPUDeviceManager` (adapter/device acquisition,
`?nogpu` + failure detection screen, device-loss handler, adapter-name capture),
`ShaderManager` (getCompilationInfo surfaced, warnings treated as errors),
`PipelineManager` (explicit bind group layouts locked to PLAN.md §9 numbering:
0 = frame uniforms, 1 = scene placeholder, 2 = accum ping-pong), `Renderer`
(FrameUniforms upload, compute pass → ping-pong rgba16float textures →
fullscreen-triangle blit, renderScale 0.75, resize-safe target recreation, selftest
center-pixel GPU readback), `GameLoop` (rAF). Stub shaders render an animated UV gradient.

**Verified (agent-driven via Chrome DevTools MCP):**
- Console: zero errors, zero warnings in final state.
- Gradient animating: frameCount 1805 → 1862 over 400 ms (~142 FPS; high-refresh panel,
  trivial workload — not a ray-tracing baseline).
- `?selftest`: SELFTEST PASS (frames rendered + center pixel non-black via GPU readback),
  printed to console and DOM banner.
- Resize 800×600: targets recreated (751×564 internal at dpr 1.25), rendering continued.
- `?nogpu`: styled detection screen — `docs/screenshots/m1-nogpu.png`.
- Gradient screenshot: `docs/screenshots/m1-gradient.png`.
- `npm test` exits 0 (passWithNoTests; first real suites land in M2).

**Deviations from PLAN.md (plan updated in place):**
- `powerPreference: 'high-performance'` removed from `requestAdapter()` — Chrome on
  Windows ignores it and logs a console warning (crbug.com/369219127). GPU selection on
  Windows follows Settings → Display → Graphics.
- Added a `data:` favicon link to eliminate a 404 console error.

**Findings:** the MCP-launched Chrome ran on the **Intel UHD (gen-12lp), not the RTX 3050**
— risk R1's dual-GPU scenario observed live at M1, exactly as planned for. Recording-machine
setup task: assign Chrome to High performance in Windows Graphics settings. Adapter name is
logged at boot and will appear in the M7 overlay. Machine dpr is 1.25. `timestamp-query`
is supported on this adapter.

**Open issues:** none blocking Milestone 2.
