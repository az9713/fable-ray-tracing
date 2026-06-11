# MirrorForge — Implementation Plan

A browser-based mini game engine and playable reflection-puzzle demo, built on WebGPU compute-shader ray tracing with a deterministic gameplay beam simulator.

> **Status:** Planning document. No application code exists yet. This document is the single source of truth for the implementation phase.

---

## 0. Decision Log — grilled and locked (2026-06-10)

Design-review decisions confirmed with the project owner; these override any conflicting earlier phrasing in this document.

| Decision | Locked choice |
|---|---|
| Target environment *(verified on the recording machine)* | Windows 11 laptop, **NVIDIA RTX 3050 Laptop GPU** + Intel UHD (dual-GPU), 1920×1080 display, **Chrome 149 stable** |
| Camera | **Orbit camera** (drag to rotate, wheel to zoom); no walk collision |
| Mirror control | **Yaw-only, 15° detents** (Q/E), visual lerp between detents |
| Level scope | **One polished level** (Chamber 01) — no progression plumbing |
| Art direction | **Dark vault, ember beam** — near-black brushed metal, dim cool fill, hot orange-white beam as the dominant light |
| Bloom | **Promoted to planned feature (M8)** — quarter-res bright-pass + separable blur + additive composite; auto-off in performance mode |
| Audio | **Three procedural WebAudio cues** (beam hum, detent click, win chime); zero assets; `M` mute toggle |
| Repo & workflow | **`git init` in this folder** (project root); one commit per milestone, worklog summary as commit body |
| Distribution | **Local-only, deploy-ready** — `vite build` static bundle verified at M8; no hosting in scope |
| Build verification | **Agent-driven**: Chrome DevTools MCP console reads, `?selftest`, scripted interactions, screenshots saved to `docs/screenshots/` |

---

## 1. Executive Summary

**MirrorForge** is a vertical-slice demo of a small custom browser game engine. The player stands inside a reflective chamber where a light emitter fires a beam. By selecting and rotating mirrors (in deterministic 15° increments), the player redirects the beam until it strikes a receiver core, which unlocks the chamber and completes the puzzle.

The engine is built from scratch in **TypeScript + WebGPU + WGSL** with **zero runtime dependencies**. The renderer is a **full-frame compute-shader ray tracer** over an analytic primitive scene (planes, quads, boxes, spheres, and beam capsules) — real reflections computed per pixel via Whitted-style recursive bouncing, with progressive sample accumulation when the camera is idle for anti-aliasing and soft shadows. This is *software ray tracing on the GPU via compute shaders*, **not** hardware RTX ray tracing (which browsers do not expose); the distinction is explained in §5.

Two systems share one scene description but serve different masters:

1. **The visual ray tracer (GPU, WGSL)** — makes the scene look impressive: true mirror reflections, glowing emissive beams visible *inside* reflections, metallic PBR-flavored shading, accumulation-based anti-aliasing.
2. **The gameplay beam simulator (CPU, TypeScript)** — deterministic, debuggable, unit-tested ray bouncing that drives puzzle logic and the win condition.

Keeping these in agreement (same geometry source of truth, mirrored intersection math, shared test vectors, identical epsilon and bounce parameters) is treated as a first-class engineering constraint, not an afterthought (§16, Risk R6).

The build proceeds through 8 milestones, each with a visible, verifiable result — from "WebGPU clears the canvas" to "polished playable puzzle with debug overlay and performance modes."

---

## 2. Recommended Tech Stack

| Layer | Choice | Notes |
|---|---|---|
| Language | TypeScript (strict mode) | Type safety across math, scene data, and GPU buffer layouts |
| Build tool | Vite | Instant dev server, native TS, trivial WGSL import via `?raw` |
| Graphics API | WebGPU | Compute shaders are the whole point; WebGL2 cannot express this renderer |
| Shading language | WGSL | Native WebGPU shader language; no transpilers |
| Display surface | HTML `<canvas>` with `webgpu` context | Single canvas; UI/HUD as HTML/CSS overlay on top |
| UI / HUD / overlay | Plain HTML + CSS (DOM) | Crisp text for free; no GPU text rendering needed |
| Math library | **Custom** (`Vec3`, `Mat4`, `Ray`) | ~400 lines, fully unit-tested; writing it is part of the engine work |
| Unit testing | Vitest (dev dependency only) | Fast, Vite-native, runs the CPU math/beam/intersection suites |
| Runtime dependencies | **None** | Everything that ships to the browser is ours |
| Dev dependencies | `vite`, `typescript`, `vitest` | That's the whole list |

**Browser target:** Chrome/Edge 113+ on desktop (WebGPU stable); the verified recording machine runs **Chrome 149 on an RTX 3050 Laptop GPU**. Because that machine is dual-GPU (Intel UHD + RTX 3050), the debug overlay displays the adapter name so a wrong-GPU run is immediately visible. (M1 finding: `powerPreference: 'high-performance'` is ignored by Chrome on Windows and emits a console warning — crbug.com/369219127 — so it is deliberately omitted; GPU selection follows Windows Settings → Display → Graphics, where Chrome should be set to High performance for recording.) Firefox and Safari WebGPU support is best-effort. Unsupported browsers get a clean detection screen, not a broken canvas (§4.7 justifies skipping a WebGL fallback renderer).

---

## 3. Why This Stack Is Best

**TypeScript** — The engine's riskiest seams are data layout seams: CPU-side structs must match WGSL struct layouts byte-for-byte, and the beam simulator must consume exactly the same scene description the renderer uploads. Strict typing plus a single `SceneData` type shared by both consumers eliminates an entire class of silent corruption bugs. It is also the language an agentic workflow handles most reliably for browser work.

**Vite** — Sub-second feedback loop, which matters enormously in an agentic session where the loop is *edit → reload → screenshot → assess*. WGSL files import as strings via `?raw` with zero plugin configuration. `vite build` produces a static bundle deployable anywhere.

**WebGPU over WebGL2** — The chosen renderer is a compute-shader ray tracer. WebGL2 has no compute shaders; emulating this with fragment-shader-on-a-fullscreen-quad tricks is possible but strictly worse (no storage buffers, texture-encoded scene data, painful debugging). WebGPU gives storage buffers for scene data, storage textures for accumulation, and a sane explicit API. The browser-support cost is acceptable for a tech demo (§16, Risk R1).

**Custom math + custom engine, zero runtime deps** — The brief is explicit: the engineering must not hide behind Three.js/Babylon. The scene here is ~50 analytic primitives — we don't need a mesh pipeline, a scene-graph library, or an asset loader. A custom `Vec3`/`Mat4` is small, fully testable, and is precisely the kind of foundational code that must be trustworthy (everything from camera rays to puzzle logic sits on it).

**HTML overlay for UI** — GPU text rendering is a project unto itself. The title card, controls hint, win banner, and debug overlay are DOM elements absolutely positioned over the canvas. This is the highest polish-per-effort choice available and keeps the GPU work focused on the scene.

---

## 4. Alternative Approaches Considered

All seven rendering approaches from the brief, with verdicts:

### 4.1 WebGPU rasterization with reflection approximation (planar reflections / cubemaps / SSR)
Classic raster pipeline; mirrors via render-to-texture from a mirrored camera, or screen-space reflection.
- **Pros:** Highest raw performance; well-trodden path.
- **Cons:** Planar reflection needs one extra render pass *per mirror plane* and falls apart for mirror-in-mirror (the visual soul of this game). SSR can't reflect off-screen content — in a small mirrored chamber, most of what a mirror shows *is* off-screen. Cubemaps are wrong for flat mirrors. We'd also still need a full mesh/raster pipeline (vertex buffers, depth, etc.) — *more* infrastructure than the ray tracer, for a worse-looking result.
- **Verdict: Rejected.** Most engineering, least impressive reflections.

### 4.2 WebGPU compute-shader ray tracing (Whitted-style) — ✅ CHOSEN
One compute dispatch per frame; each thread traces a primary ray and follows perfect mirror bounces, with shadow rays for direct lighting.
- **Pros:** Physically correct multi-bounce mirror reflections — exactly the game's theme. Analytic primitives mean no BVH, no mesh pipeline, no vertex buffers at all. Deterministic per-frame cost. The beams themselves (emissive capsules) appear *inside* reflections for free. The renderer and the puzzle share the same conceptual model (rays bouncing off mirrors), which makes the whole project coherent.
- **Cons:** Per-pixel cost scales with primitive count and bounce depth (mitigated by small scene + resolution scaling, §15). Hard mirror-only reflections look CG-sharp (mitigated by accumulation-based glossy jitter, §6.5).
- **Verdict: Chosen**, extended with progressive accumulation from 4.3.

### 4.3 Progressive path tracing in WebGPU
Full Monte Carlo global illumination, accumulated over frames.
- **Pros:** Most beautiful possible stills; soft GI everywhere.
- **Cons:** Noisy whenever anything moves — and this is an *interactive* game where the player constantly rotates mirrors and orbits the camera, resetting accumulation every frame. A perpetually noisy demo reads as broken, not impressive. Convergence needs hundreds of samples; denoisers are out of scope.
- **Verdict: Rejected as the base renderer; its accumulation machinery is adopted.** We accumulate *deterministically jittered* Whitted samples when idle (AA + soft shadows + glossy spread), and the image is acceptable even at 1 sample when moving. Full Monte Carlo GI is explicitly out of scope (§6.6).

### 4.4 Ray marching signed distance fields
Sphere-traced SDF scene in a fragment/compute shader.
- **Pros:** Compact shaders; easy soft shadows/AO; demoscene-pretty.
- **Cons:** Iterative marching is *slower* than analytic intersection for a scene made entirely of analytic shapes (planes/boxes/spheres have closed-form hits). Grazing rays near flat mirrors are a known sphere-tracing pathology (hundreds of steps). Gameplay needs exact hit points and normals; SDF normals via finite differences add error exactly where the puzzle needs precision.
- **Verdict: Rejected.** Wrong tool when every shape in the scene has a closed-form intersection.

### 4.5 Hybrid rasterization + ray-traced reflections
Raster the G-buffer, ray trace only reflection rays.
- **Pros:** The "modern AAA" architecture; cheaper primary visibility.
- **Cons:** Requires building *both* pipelines — full raster (vertex buffers, depth, G-buffer MRTs) *and* the ray tracer — plus the glue between them. For ~50 primitives, rasterizing primary visibility saves almost nothing; primary rays against 50 analytic shapes are cheap. Double the architecture for negligible win at this scene scale.
- **Verdict: Rejected.** The right call for big mesh worlds; over-engineering here.

### 4.6 2D / 2.5D light-beam simulation
Top-down or isometric 2D puzzle with physically correct beam reflection rules.
- **Pros:** Lowest risk; gameplay logic identical; trivially shippable.
- **Cons:** Fails the brief's rendering ambition outright — no mirror surfaces, no metallic materials, no 3D reflections. The 2D beam logic is, however, exactly the CPU beam simulator we build anyway (in 3D).
- **Verdict: Rejected as the product; absorbed as the gameplay layer.** It also serves as the documented emergency de-scope path if GPU work catastrophically stalls (§16, R10).

### 4.7 WebGL fallback
Maintain a WebGL2 second renderer for unsupported browsers.
- **Pros:** Wider reach.
- **Cons:** WebGL2 cannot run this renderer (no compute, no storage buffers); a "fallback" would be a *different, second renderer* (raster + fake reflections) — roughly doubling project scope to serve browsers that aren't the demo's target. This is a tech demo of WebGPU capability, demoed on a known machine.
- **Verdict: Rejected.** Instead: robust capability detection at startup with a styled "WebGPU required" screen listing supported browsers, so unsupported environments fail *gracefully and intentionally*. This is the justified scope decision the brief asks for.

---

## 5. Final Rendering Approach

**Whitted-style compute-shader ray tracing over analytic primitives, with idle-time progressive accumulation.**

To be precise about terminology (the brief demands honesty here): browsers expose **no hardware ray-tracing API** — no DXR/VK_KHR_ray_tracing through WebGPU. What we build is **software ray tracing executed in WGSL compute shaders**: we write the intersection loop ourselves and the GPU runs it massively in parallel. It is not RTX, not a path tracer (no Monte Carlo GI), and not screen-space reflection. It is honest, real, multi-bounce ray tracing of a compact analytic scene.

**Per-frame pipeline:**

1. **CPU:** Game logic runs; beam simulator re-traces gameplay beams if a mirror moved; dirty scene data (primitive/material arrays, camera uniform) is uploaded via `queue.writeBuffer`. If camera or scene changed, `sampleCount` resets to 0.
2. **Compute pass (`raytrace.wgsl`):** one thread per internal-resolution pixel (8×8 workgroups). Each thread:
   - generates a primary ray from the camera (jittered sub-pixel offset derived from a hash of `(pixel, frameIndex)` when accumulating),
   - loops up to `maxBounces` (default 3): finds nearest hit across all primitives, computes direct lighting with one shadow ray per light, adds emissive contribution, and — if the surface is mirror/metallic — continues along the reflection direction `R = D - 2*dot(D,N)*N`, multiplying throughput by the Fresnel-weighted reflectance;
   - blends the result into the accumulation texture: `accum = (accumPrev * n + sample) / (n + 1)` via ping-pong textures.
3. **Bloom chain (`bloom.wgsl`, lands at M8):** a bright-pass compute shader thresholds and downsamples the accumulation texture to quarter resolution, followed by two separable Gaussian blur passes (H, V), producing a glow texture (~1–2 ms GPU; skipped entirely when bloom is off or performance mode is active).
4. **Render pass (`blit.wgsl`):** fullscreen triangle samples the accumulation texture, additively composites the bloom glow texture, applies exposure + Reinhard tonemap + gamma, writes to the swap chain at full canvas resolution (internal resolution may be lower; the sampler upscales).

**What the player sees:** a near-black brushed-metal vault under a dim cool fill light; chrome and mirror surfaces with true reflections, mirrors reflecting mirrors (up to bounce cap); a hot ember beam (emissive capsules, bloom-glowing) that is the scene's dominant light source and is visible in every reflective surface; hard shadows that soften as accumulation converges; and a receiver core that floods the chamber with warm light on the win state — the dark palette exists to make that before/after dramatic.

**Gameplay beams** are emissive capsule primitives generated each frame from the CPU beam simulator's segment list — the visual beam *is* the gameplay beam by construction, so the player never sees a beam that disagrees with the puzzle logic.

---

## 6. Math and Science Breakdown

### 6.1 Coordinate Systems

The engine uses a **right-handed, Y-up** world. Spaces, in pipeline order:

| Space | Description | Transform into it |
|---|---|---|
| Object/local | Primitive defined around its own origin (e.g., unit box) | — |
| World | The chamber; everything (game logic, beams, lights) lives here | Model matrix **M** |
| View/camera | Camera at origin looking down −Z | View matrix **V** = inverse(camera world transform) |
| Clip | Homogeneous post-projection space | Projection matrix **P** |
| NDC | Clip after perspective divide; x,y ∈ [−1,1], z ∈ [0,1] (WebGPU) | divide by w |
| Screen | Pixels; y-down, origin top-left | viewport transform |

A traditional rasterizer pushes vertices *forward*: `clip = P · V · M · localPos` using **homogeneous coordinates** (positions as `(x,y,z,1)`, directions as `(x,y,z,0)` so translation never bends a direction). **Vectors** carry positions/directions; **matrices** carry transforms; the w-component is what lets one 4×4 matrix encode rotation+translation+projection together.

A ray tracer runs the same machinery *backward*: instead of projecting geometry to the screen, we unproject **pixels into world-space rays**. The **inverse view-projection matrix** `(P·V)⁻¹` maps an NDC point back to world space — this is exactly how mouse picking works (§6.7) and is the general form of camera ray generation. Where each transform shows up in MirrorForge:

- **Model matrices:** primitives are stored mostly in world space directly (analytic scene), but rotatable mirrors keep a yaw angle from which their world-space quad corners and normal are recomputed — a degenerate, cheap model transform.
- **View / projection / inverse view-projection:** camera ray generation (GPU + CPU picking), and projecting world points to screen for the debug overlay's labels.
- **NDC → screen:** `px = (ndc.x*0.5+0.5)*width`, `py = (1−(ndc.y*0.5+0.5))*height`, and its inverse for picking.

### 6.2 Camera Model

An **orbit camera** (the player orbits the chamber; no walking, no walk-collision needed):

- **State:** `target` (chamber center), `distance`, `yaw`, `pitch` (clamped to ±85° to avoid pole flip), `fovY` (default 60°), `aspect = width/height`, `near = 0.1`, `far = 100`.
- **Derived:** `position = target + distance * (cos pitch · sin yaw, sin pitch, cos pitch · cos yaw)`; **forward** `f = normalize(target − position)`; **right** `r = normalize(cross(f, worldUp))`; **up** `u = cross(r, f)`. These three orthonormal basis vectors are uploaded in the camera uniform.
- **Perspective projection** (for picking/overlay math): standard `P` from `fovY`, `aspect`, `near`, `far` with WebGPU's z ∈ [0,1] convention.

**Primary ray generation** (used identically in WGSL and TypeScript): for pixel `(i, j)` at internal resolution `(W, H)` with sub-pixel jitter `(jx, jy) ∈ [0,1)`:

```
ndcX = ((i + jx) / W) * 2 − 1
ndcY = 1 − ((j + jy) / H) * 2          // flip: screen y-down → NDC y-up
th   = tan(fovY / 2)
D    = normalize( f  +  ndcX · th · aspect · r  +  ndcY · th · u )
O    = camera position
```

Every ray in the system obeys the **ray equation**:

```
P(t) = O + t·D
```

where **O** is the ray origin, **D** is the *normalized* direction, and **t ≥ 0** is distance along the ray. Normalizing D means `t` is true world distance — required for nearest-hit comparison and beam length budgeting. The camera-basis form above is algebraically equivalent to unprojecting via `(P·V)⁻¹` and is cheaper per-thread; picking uses the same function on the CPU.

### 6.3 Ray/Object Intersections

**Primitive set:** infinite **planes** (walls/floor/ceiling), **quads** (mirrors, door panel — finite rectangles), **spheres** (decorative chrome, receiver core), **boxes/AABBs + oriented boxes** (pillars, emitter housing, frames), **capsules** (visual beam segments only — never gameplay-intersectable). Triangle meshes and SDFs are deliberately excluded (§4.4).

Each test returns `t` (or miss), and the shader/simulator keeps the **nearest hit**: smallest `t` with `t_min < t < t_max`, where `t_min = EPS = 1e-3` and `t_max` is the ray budget (default 100). The epsilon serves double duty: bounce rays start at `hit + EPS·N` (offset **along the normal**) so a reflected ray never re-hits its own surface ("shadow acne" / self-intersection).

- **Ray–plane** (plane `dot(N, P) = d`):
  `t = (d − dot(N, O)) / dot(N, D)`; miss if denominator ≈ 0 (parallel) or `t` out of range. Normal: `N` (flipped toward the ray if two-sided).
- **Ray–quad:** intersect the quad's plane as above, then project the hit point onto the quad's two edge axes `(e1, e2)` from its center: hit iff `|dot(p−c, ê1)| ≤ halfW` and `|dot(p−c, ê2)| ≤ halfH`. This is the *mirror* primitive — finite, oriented, rotatable.
- **Ray–sphere** (center C, radius r): solve `|O + tD − C|² = r²` → quadratic with `b = dot(O−C, D)`, `c = |O−C|² − r²`, discriminant `b² − c`; nearest valid root; normal `(P(t) − C)/r`.
- **Ray–AABB (slab method):** for each axis, `t1 = (min−O)/D`, `t2 = (max−O)/D` (per-component, with the swap when D is negative); `tNear = max(min(t1,t2))`, `tFar = min(max(t1,t2))`; hit iff `tNear ≤ tFar` and `tFar > EPS`. Normal: the axis of the dominant slab at `tNear`. **Oriented boxes** transform the ray into the box's local frame (inverse rotation), run the slab test, and rotate the normal back.
- **Ray–capsule** (segment A→B, radius r): standard closed-form test against the infinite cylinder about AB clamped to the segment, plus the two end-sphere caps; nearest valid root. Used **only** by the visual tracer (beams glow but don't block light or rays in gameplay; the tracer also skips capsules for shadow rays so beams don't shadow the scene).
- **Ray–triangle:** not used (no mesh geometry); noted for completeness — Möller–Trumbore would be the choice if meshes were added later.

All intersection functions are implemented **twice — once in TypeScript, once in WGSL — from this single specification**, and both implementations must pass the same shared test-vector suite (§14). This parity requirement is load-bearing (§16, R6).

### 6.4 Reflection Physics

The **law of reflection** — the angle of incidence equals the angle of reflection, measured from the surface normal, with incident ray, normal, and reflected ray coplanar — is the entire game. In vector form:

```
R = D − 2 · dot(D, N) · N
```

where **D** is the incoming (normalized) ray direction, **N** is the unit surface normal at the hit point, and **R** is the reflected direction (automatically unit-length when D and N are). Geometrically: remove the normal component of D twice, flipping the ray across the surface plane.

One formula, four consumers:

- **Mirror surfaces (visual):** the GPU tracer continues the radiance ray along R with throughput scaled by the mirror's Fresnel reflectance — this is what makes mirrors *be* mirrors.
- **Metallic surfaces (visual):** same R, but throughput is tinted by the metal's F0 color and the accumulated samples jitter R within a roughness cone (§6.5) for brushed-metal gloss.
- **Light beams (gameplay):** the CPU simulator applies the identical formula at each mirror hit to build the beam's polyline (§6.7).
- **Player-visible reflections & puzzle mechanics:** because renderer and simulator share the formula *and* the geometry, the player can visually plan bounces ("that mirror faces the receiver…") and the puzzle behaves exactly as the picture implies. Reflection physics is the game mechanic.

**Bounce budgets:** visual tracer — `maxBounces = 3` by default (mirror-in-mirror-in-mirror; configurable 1–5, reduced to 2 in performance mode); gameplay beams — `maxBeamBounces = 8` (cheap on CPU, generous headroom for puzzle design; the demo level needs 2–3). No progressive path-traced bounce accumulation (renderer choice, §4.3/§6.6).

### 6.5 Lighting Model

A compact, physically *inspired* model — full PBR is explicitly approximated, not implemented:

- **Ambient:** small constant term (≈0.03) plus a two-tone gradient by normal.y (fake sky/floor bounce) so unlit areas read as geometry, not voids.
- **Directional light:** one dim cool fill light so the chamber is legible before the puzzle is solved.
- **Point lights:** the emitter aperture and (when lit) the receiver core; **physically inspired falloff** `1/(1 + k·d²)` — true inverse-square is harsh at chamber scale, the `1+` keeps it bounded and tunable.
- **Emissive objects:** beam capsules, emitter face, receiver when energized — emissive radiance is added directly when hit by any ray, which is precisely why beams glow *in reflections*.
- **Diffuse:** **Lambertian** — `albedo · max(0, dot(N, L)) · lightColor · falloff · shadow`, one shadow ray per light per hit.
- **Specular / reflection:** for metallic/mirror surfaces, the recursive reflection ray *is* the specular term (Whitted). Dielectrics get a small Blinn-Phong-style highlight (`pow(max(0,dot(N,H)), shininess)`) rather than a full GGX microfacet BRDF — visually sufficient, far simpler in WGSL.
- **Roughness:** implemented as **reflection-cone jitter under accumulation** — each accumulated sample perturbs R inside a cone of half-angle ∝ roughness (deterministic hash-based offsets, §6.6). Converges to convincing brushed metal when idle; at 1 sample (moving) surfaces are simply sharper, an acceptable artifact.
- **Metallic factor:** binary-ish material switch — metals tint reflections by albedo-as-F0 and have near-zero diffuse; dielectrics use F0 = 0.04 and full diffuse.
- **Fresnel:** the **Schlick approximation**

  ```
  F = F0 + (1 − F0) · (1 − cosθ)^5
  ```

  with `cosθ = dot(−D, N)`. Implemented fully (it's three lines and free) — it makes glancing-angle floor reflections bloom realistically, one of the cheapest "looks expensive" effects available.
- **Energy conservation:** approximated, not enforced: reflection throughput multiplies by F ≤ 1 each bounce so recursion always loses energy (no runaway brightness); diffuse and specular aren't strictly normalized against each other. Honest summary: **Lambert + Schlick + recursive mirror term, fully implemented; microfacet specular and strict conservation, approximated; anything spectral, deferred indefinitely.**

### 6.6 Rendering Equation / Path Tracing

The rendering equation, simplified: **outgoing light at a point = emitted light + all incoming light integrated over the hemisphere, weighted by the BRDF**. Full path tracing approximates that integral by Monte Carlo: sample random rays, accumulate over frames, average, reset on change, cap bounce depth, and pay for low noise with sample count — quality traded directly for speed.

**Monte Carlo path tracing is the wrong fit for this project**, and the reasoning matters: random hemisphere sampling buys you *diffuse global illumination* — color bleeding, soft indirect light. But this scene's identity is **specular** transport: mirrors and beams, where the "integral" collapses to a single delta direction (the reflection ray). Whitted tracing computes that exactly, with zero noise. Meanwhile MC's cost (noise during the constant interaction this game demands) lands on exactly the frames the player watches most. We'd pay path tracing's worst cost for benefits this scene barely exhibits.

What we **keep** from the path-tracing playbook is the accumulation engine, fed with *deterministic low-discrepancy jitter* instead of Monte Carlo randomness: per-sample sub-pixel offsets (AA), area-light sample points on the emitter disc (soft shadows), and roughness-cone offsets (gloss), all derived from a PCG hash of `(pixelIndex, sampleIndex)` — reproducible, seedable, screenshot-stable. Accumulation resets when camera or scene changes and caps at 256 samples (then pauses — free idle power savings). Moving image: clean 1-sample Whitted. Idle image: converges toward soft-shadowed, anti-aliased, glossy within ~1 second.

### 6.7 Gameplay Ray Simulation

The puzzle's source of truth is `BeamSimulator.trace(scene, emitter)` — pure CPU TypeScript, **separate from the visual tracer**, deterministic, synchronous, unit-testable:

```
segments = [];  O = emitter.position;  D = emitter.direction;  hitReceiver = false
for bounce in 0 .. maxBeamBounces:
    hit = nearestHit(O, D, gameplayPrimitives)      // same math as §6.3; capsules excluded
    if no hit:           segments.push(O → O + tMax·D); break
    segments.push(O → hit.point)
    if hit is RECEIVER:  hitReceiver = true; break   // win signal
    if hit is MIRROR:    D = reflect(D, hit.N);  O = hit.point + EPS·hit.N;  continue
    else:                break                       // wall/obstacle absorbs the beam
return { segments, hitReceiver, terminationReason }
```

Properties that make it debuggable and stable:

- **Pure function** of scene state — no time, no randomness, no GPU readback. Same mirror angles ⇒ same beam, every frame, every machine.
- Runs **only when invalidated** (mirror rotated, level loaded/reset), not per frame.
- Output `segments` directly generates the emissive **capsule primitives** the renderer draws — the visible beam cannot disagree with puzzle logic *by construction*.
- `hitReceiver` flips `PuzzleSystem` into the solved state (debounced ~200 ms so a beam swept across the receiver mid-rotation doesn't flicker-win).
- Debug affordances: `terminationReason` ('absorbed' | 'receiver' | 'maxBounces' | 'escaped'), console dump of the segment polyline, and overlay display of bounce count.
- Uses the **same intersection functions, EPS, and reflection formula** as specified in §6.3–6.4, enforced by the shared test-vector suite.

The visual renderer may approximate (resolution scale, bounce caps, jitter); the gameplay simulator never does.

### 6.8 Performance Constraints

Budgets and the arithmetic behind them:

- **Target:** 60 FPS interactive (≤ ~12 ms GPU of the 16.6 ms frame) on the verified recording machine (RTX 3050 Laptop GPU, Chrome 149); 30 FPS absolute floor on integrated GPUs (the machine's own Intel UHD is the test case) in performance mode. Dual-GPU caveat: surface the adapter name in the overlay — a silent fallback to the UHD would otherwise masquerade as a perf regression. (`powerPreference` is ignored on Chrome/Windows per crbug.com/369219127 and omitted; the recording machine must assign Chrome the high-performance GPU in Windows Graphics settings.)
- **Canvas & device pixel ratio:** canvas at CSS size × `min(devicePixelRatio, 2)`; the ray tracer runs at **internal resolution = canvas × renderScale** (default 0.75, range 0.5–1.0) and the blit upscales. Resolution scale is the #1 knob: cost is linear in pixel count.
- **Ray budget math** (the honest version): at 1280×720 canvas, scale 0.75 ⇒ ~518k traced pixels. Worst case per pixel: 1 primary + 3 bounces, each with up to 2 shadow rays ⇒ ≤ 12 rays. At ~48 primitives, brute-force nearest-hit ⇒ ~576 intersection tests per ray ⇒ worst case ~3.6×10⁹ tests/s at 60 FPS. Discrete GPUs handle this; integrated GPUs are marginal — hence: most pixels terminate early (non-reflective walls stop the bounce loop after 1–2 hits), shadow rays exit on *any* hit, capsules are skipped for shadow rays, and performance mode (scale 0.5, 2 bounces, 1 shadow ray) cuts worst case ~4×.
- **Primitive cap:** hard ceiling **64 primitives** (fixed-size GPU buffer; brute-force loop stays cheap; no BVH needed or wanted). Demo level uses ~30 including beam capsules. Beam capsule cap: 16 (`maxBeamBounces`-bounded).
- **Other caps:** bounces 1–5 (default 3), samples 1/frame (accumulation amortizes across frames, capped at 256 then **paused** — idle costs almost nothing), GPU scene buffers all fixed-size and small (≈20 KB total — `writeBuffer` upload cost is noise).
- **Fallback ladder**, in order of application: ① drop renderScale → ② cap bounces at 2 → ③ disable bloom, 1 shadow ray, no roughness jitter → ④ surface a "performance mode" toggle in the debug overlay → ⑤ documented worst case: WebGPU absent ⇒ detection screen (§4.7). An FPS watchdog (rolling 60-frame average < 50 FPS for 3 s) auto-suggests performance mode rather than silently degrading — predictability beats magic.
- **Monitoring:** the debug overlay (§8) shows the GPU adapter name, FPS, frame ms (CPU-timed; GPU timestamp queries used if the adapter exposes `timestamp-query`, gracefully skipped otherwise), sample count, internal resolution, bounce cap, and primitive count — performance is *visible* from Milestone 7 onward, not guessed.

---

## 7. Gameplay Design

**Fantasy in one line:** *you are locked in a mirrored vault; bend the light to its core to open the door.*

**The 10-second read:** the scene fades in, a beam is already firing from the emitter and dying against a wall; the receiver core sits dark and obvious; one HUD line reads **"Rotate the mirrors. Feed the light to the core."** Mirrors pulse faintly when hovered. Nothing else is interactive. There is exactly one verb.

**Controls (shown on the start overlay and in a persistent corner hint):**

| Input | Action |
|---|---|
| Left-drag | Orbit camera |
| Scroll wheel | Zoom |
| Click mirror | Select it (selection glow) |
| `Q` / `E` (or `←`/`→`) | Rotate selected mirror ±15° about its vertical axis |
| `R` | Reset level |
| `M` | Mute/unmute audio |
| `` ` `` | Toggle debug overlay |
| `P` | Toggle performance mode |

**Mirror rotation is in 15° increments** (24 detents), with the *visual* mirror lerping smoothly (~120 ms ease-out) to each detent while the *logical* angle snaps instantly and re-runs the beam simulator. Decision rationale: discrete states make the puzzle solvable by reasoning rather than pixel-hunting, make win states robust (no "almost aligned" flicker), and make beam-sim unit tests exact. Continuous rotation with snap assist was considered and rejected as harder to test and no more fun at this puzzle size. The beam re-traces per detent, so feedback is instant and stepwise-readable.

**The demo level — "Chamber 01: Ignition":** one octagonal-ish chamber (~12×6×12 m). Contents: the **emitter** (wall-mounted housing, beam firing on level load), **Mirror A** (rotatable, on a pedestal mid-room), **Mirror B** (rotatable, near the far wall), one **fixed mirror** (ceiling-angled — teaches that some mirrors are environment, and enables the satisfying 3-bounce solution), a **central pillar** (blocks the naive direct line from emitter to receiver — the reason the puzzle exists), the **receiver core** (dark glass sphere in a wall alcove), the **door** (glowing-seamed wall panel), and two decorative chrome spheres whose only job is looking spectacular in a ray tracer. Solution path: emitter → Mirror A → Mirror B → receiver (with a discoverable alternate 3-bounce route via the fixed mirror). Solvable in ~30–90 seconds.

**Feedback ladder (the polish core):**
- *Beam:* white-hot core with colored halo (emissive capsules); visibly *dies* on absorbing surfaces with a soft glow decal-like hot spot (brightened hit-point lighting).
- *Mirror states:* faint pulse on hover, rim glow while selected, beam reflections on a mirror light it up naturally (the renderer does this for free).
- *Near-miss:* if the beam terminates within 1 m of the receiver, the receiver emits a faint flicker — "warmer/colder" steering without any UI.
- *Audio:* three procedural WebAudio cues, zero asset files — a low beam hum (gain tied to total beam length), a mechanical click per mirror detent, and a rising win chime layered under a door rumble. Audio context initializes on first user gesture (browser autoplay policy); `M` toggles mute; a muted icon shows in the HUD corner.
- *Win:* receiver hit (debounced) → core emissive ramps 0→full over 0.6 s, flooding the chamber with new light (point light activates — the ray tracer makes this transformative), door panel slides open over 1.2 s revealing bright volume, win chime + door rumble play, HUD shows **"CHAMBER UNLOCKED"** with elapsed time + bounce count, then a **Restart** button. Camera does a slow 5° auto-orbit during the win state.
- *Reset/restart:* `R` or the button restores level-defined mirror angles, clears solved state, re-traces the beam, resets accumulation.

**Win condition, precisely:** `BeamSimulator` reports `hitReceiver === true` continuously for 200 ms ⇒ `GameState` transitions `playing → solved`. Deterministic, unit-testable, no GPU involvement.

---

## 8. Engine Architecture

**Decision: plain typed object registries — no ECS, no general scene graph.** A `Scene` owning typed arrays (`mirrors: Mirror[]`, `staticGeometry: Primitive[]`, `lights: Light[]`, plus singletons `emitter`, `receiver`, `door`, `camera`). Justification: the world is ~30 objects of ~6 well-known kinds with no dynamic composition needs; an ECS would be résumé-driven abstraction that delays the demo (the brief explicitly warns against this), while a naive scene graph adds hierarchy the scene doesn't have (nothing parents anything). Typed registries give the beam simulator and the GPU uploader exactly the queries they need (`scene.gameplayPrimitives()`, `scene.packForGPU()`) with zero indirection. The seam is honest: if the engine ever outgrew this, `Scene`'s interface is the migration boundary.

**Modules** (≈ one file each; names = responsibilities):

```
Engine            — composition root; owns subsystems; boot/shutdown
GameLoop          — rAF loop; fixed-step logic updates + render-when-ready; frame timing
WebGPUDeviceManager — adapter/device acquisition, capability checks, canvas config, loss handling
ShaderManager     — loads WGSL (Vite ?raw imports), compiles modules, surfaces compile errors loudly
PipelineManager   — builds compute + render pipelines, bind group layouts, rebuild on resize
Renderer          — frame orchestration: dirty-upload → compute pass → blit pass → submit; accumulation state
Scene             — typed registries (above); dirty flags; GPU packing
Camera            — orbit state, basis vectors, view/projection matrices, ray generation (shared with picking)
Material          — material table (albedo, roughness, metallic, emissive, F0) referenced by index
Geometry          — primitive type definitions + the TS intersection library (§6.3)
Transform         — minimal: position + yaw for rotatable mirrors; world-space corner/normal recompute
Light             — light descriptors packed for GPU
InputManager      — pointer/keyboard/wheel → semantic events (orbit, select, rotateCW, reset, …)
Picking           — CPU ray-cast from mouse via Camera.rayThrough(px,py) against selectable primitives
BeamSimulator     — §6.7; pure function of scene
CollisionSystem   — thin shared nearest-hit core used by both Picking and BeamSimulator
PuzzleSystem      — consumes beam result; debounce; win/reset transitions
GameState         — explicit FSM: boot → title → playing → solved (transitions logged)
LevelLoader       — validates level config, instantiates Scene, applies material table
DebugOverlay      — DOM panel: stats, beam termination reason, parameter toggles
PerformanceMonitor— rolling FPS/frame-time stats; watchdog (§6.8); feeds DebugOverlay
HUD               — DOM: title card, controls hint, win banner, restart button, mute indicator
AudioCues         — procedural WebAudio (beam hum, detent click, win chime); lazy init on first gesture; mute state
```

**Data flow per frame:** `InputManager → Camera/PuzzleSystem mutations → (if scene dirty) BeamSimulator.trace → Scene rebuilds beam capsules → Renderer uploads dirty buffers + resets accumulation → compute → blit → PerformanceMonitor sample → DebugOverlay/HUD DOM patch`. Strictly one-directional; no subsystem reaches backward.

---

## 9. WebGPU/WGSL Architecture

**Initialization sequence** (`WebGPUDeviceManager`): `navigator.gpu` presence check → `requestAdapter()` (no `powerPreference` — ignored + warns on Chrome/Windows, crbug.com/369219127) → `requestDevice()` (requesting optional `timestamp-query` feature, proceeding without it) → `canvas.getContext('webgpu')` → `context.configure({device, format: navigator.gpu.getPreferredCanvasFormat(), alphaMode:'opaque'})`. WebGPU has no explicit swap chain object — `configure` + per-frame `context.getCurrentTexture()` *is* the swap chain. `device.lost` is handled with a visible error screen (no silent black canvas). Any failure before first frame ⇒ the styled unsupported-browser screen.

**Pipelines:**
- **Compute pipeline** — `raytrace.wgsl`, entry `main`, workgroup 8×8, dispatched `ceil(W/8) × ceil(H/8)` at internal resolution.
- **Bloom pipelines (M8)** — `bloom.wgsl`: a bright-pass/downsample compute pipeline (accumulation → quarter-res glow texture with luminance threshold) plus a separable Gaussian blur compute pipeline dispatched twice (horizontal, vertical). All three dispatches skipped when bloom is off or performance mode is active.
- **Render pipeline** — `blit.wgsl`, vertex entry emits a fullscreen triangle from `@builtin(vertex_index)` (no vertex buffer — the entire project ships **zero vertex buffers**), fragment samples accumulation, additively composites the glow texture, tonemaps, writes swap-chain format.

**Bind groups:**

| Group | Used by | Contents |
|---|---|---|
| 0 (per-frame) | compute | `FrameUniforms` (uniform buffer) |
| 1 (scene) | compute | primitives, materials, lights (storage, read) |
| 2 (accum) | compute | `accumPrev` (texture_2d, sampled) + `accumNext` (storage texture, write-only, rgba16float) — **ping-pong**: two textures swap roles each frame via two prebuilt bind groups |
| 0 (blit) | render | latest accumulation texture + linear sampler + small blit uniforms (exposure) |

Ping-pong sidesteps WGSL's restrictive read_write storage-texture format rules and is trivially portable.

**CPU vs GPU ownership:** CPU owns truth — scene objects, game state, beam polyline, camera state. GPU owns derived per-pixel work — accumulation contents and the swap-chain image, and never feeds anything back (zero readbacks in the product; a readback path exists only in the dev-time parity harness, §14). Per frame the CPU uploads at most: `FrameUniforms` (always, ~200 bytes) and dirty scene buffers (~20 KB worst case) via `queue.writeBuffer`.

**GPU-side data shapes** (WGSL; all layouts mirrored by a TS packing module with explicit byte offsets — §10):

```wgsl
struct FrameUniforms {            // group(0) — uniform
  camPos: vec3f,  _p0: f32,
  camFwd: vec3f,  tanHalfFov: f32,
  camRight: vec3f, aspect: f32,
  camUp: vec3f,   _p1: f32,
  resolution: vec2f, frameIndex: u32, sampleCount: u32,
  maxBounces: u32, primCount: u32, lightCount: u32, flags: u32, // flags: accumulate, perf mode
}

struct Primitive {                // group(1) — storage; one struct for all kinds
  kind: u32,                      // 0 plane, 1 quad, 2 sphere, 3 box, 4 capsule
  materialIdx: u32, flags: u32, _pad: u32,
  p0: vec4f, p1: vec4f, p2: vec4f, // kind-dependent: e.g. quad: center+normal+edges+halfsize
}

struct Material {                 // group(1) — storage
  albedo: vec4f,                  // rgb + roughness
  emissive: vec4f,                // rgb + strength
  params: vec4f,                  // metallic, F0/reflectivity, flags, pad
}

struct Light { position: vec4f, color: vec4f, params: vec4f }  // radius, falloffK, enabled
```

**Frame encoding:** one `device.createCommandEncoder()` → `beginComputePass` (timestamp writes if available) → dispatch → end → *(bloom enabled: three small compute passes — bright-pass, blur H, blur V)* → `beginRenderPass(swapchain view)` → blit draw(3) → end → `queue.submit([encoder.finish()])`. One encoder, two to five passes, one submit per frame.

**WGSL organization:** `raytrace.wgsl` (entry + bounce loop), `intersect.wgsl` (all §6.3 functions), `shading.wgsl` (Lambert/Schlick/tonemap helpers), `rand.wgsl` (PCG hash), `blit.wgsl`. WGSL has no `#include` — `ShaderManager` performs naive string concatenation in declared order, which is the standard, dependency-free solution; compile errors are surfaced with `getCompilationInfo()` mapped back to the concatenated source with file-boundary line offsets logged.

---

## 10. Data Structures

**TypeScript scene types (CPU truth):**

```ts
type Vec3 = { x: number; y: number; z: number };            // class with methods; shown structurally

interface MaterialDef { id: string; albedo: Vec3; roughness: number; metallic: number;
                        emissive: Vec3; emissiveStrength: number; reflectivity: number; }

type PrimitiveDef =
  | { kind: 'plane';  normal: Vec3; d: number;                       material: string }
  | { kind: 'quad';   center: Vec3; normal: Vec3; up: Vec3; halfW: number; halfH: number; material: string }
  | { kind: 'sphere'; center: Vec3; radius: number;                  material: string }
  | { kind: 'box';    center: Vec3; halfExtents: Vec3; yaw?: number; material: string };

interface Mirror     { id: string; quad: QuadRuntime; yawDeg: number; rotatable: boolean;
                       detentDeg: 15; selected: boolean; visualYawDeg: number /* lerped */ }
interface Emitter    { position: Vec3; direction: Vec3; color: Vec3 }
interface Receiver   { sphere: SphereRuntime; energized: boolean }
interface BeamResult { segments: Array<{ a: Vec3; b: Vec3 }>; hitReceiver: boolean;
                       bounces: number; terminationReason: 'absorbed'|'receiver'|'maxBounces'|'escaped' }
```

**GPU packing (`ScenePacker`):** one module owns the byte layout. Fixed-capacity `ArrayBuffer`s (64 primitives × 64 B = 4 KB; 16 materials × 48 B; 8 lights × 48 B) with `Float32Array`/`Uint32Array` views; explicit offset constants checked by unit tests (`expect(PRIM_STRIDE).toBe(64)` and round-trip pack/unpack tests). All structs aligned to 16-byte boundaries per WGSL rules; `vec3f` fields are padded to 16 B — the layout tests exist precisely because WGSL struct alignment is a classic silent-failure source.

**Dirty-flag model:** `Scene` keeps `dirtyPrimitives / dirtyMaterials / dirtyCamera` booleans; anything mutating scene state must set them; `Renderer` consumes-and-clears each frame and resets accumulation when primitives or camera changed. Coarse per-buffer granularity (re-upload the whole 4 KB buffer) — at these sizes, finer tracking is complexity with no payoff.

**Game state FSM:** `'boot' | 'title' | 'playing' | 'solved'` with an explicit `transition(to)` that logs and rejects illegal moves. Win debounce lives in `PuzzleSystem` as `receiverHeldMs` accumulated from frame dt.

---

## 11. Level Format

**Decision: levels are TypeScript modules** exporting a typed `LevelDef` — not JSON. Rationale: compile-time validation against the schema, named constants and light arithmetic (`WALL_X = 6`), comments, and no parser/loader code at all. There is exactly one level; designing a JSON interchange format for it is speculative generality. `LevelLoader` still runtime-validates (range checks, material-reference resolution, exactly-one emitter/receiver) so errors fail loudly at load with a named-field message.

```ts
// src/game/levels/chamber01.ts
export const chamber01: LevelDef = {
  name: 'Chamber 01 — Ignition',
  camera:  { target: v(0, 2, 0), distance: 14, yawDeg: 35, pitchDeg: 22 },
  materials: [
    { id: 'wall',    albedo: v(0.09, 0.10, 0.12), roughness: 0.85, metallic: 0, emissive: V0, emissiveStrength: 0, reflectivity: 0.04 },  // near-black vault steel (dark-vault art direction)
    { id: 'mirror',  albedo: v(0.95, 0.97, 1.00), roughness: 0.02, metallic: 1, emissive: V0, emissiveStrength: 0, reflectivity: 0.92 },
    { id: 'chrome',  albedo: v(0.85, 0.88, 0.90), roughness: 0.08, metallic: 1, emissive: V0, emissiveStrength: 0, reflectivity: 0.85 },
    { id: 'beam',    albedo: V0, roughness: 1, metallic: 0, emissive: v(1.0, 0.45, 0.15), emissiveStrength: 6, reflectivity: 0 },
    /* 'floor', 'emitterBody', 'receiverDark', 'receiverLit', 'door' ... */
  ],
  emitter:  { position: v(-5.4, 2.2, -3.0), directionYawDeg: 90, color: v(1.0, 0.5, 0.2) },
  receiver: { center: v(5.2, 2.0, 3.4), radius: 0.45 },
  door:     { center: v(0, 2.2, 5.9), halfW: 1.2, halfH: 2.2, slideAxis: 'x' },
  mirrors: [
    { id: 'A', center: v(-1.0, 2.0, 1.5), yawDeg: 30,  rotatable: true,  halfW: 0.9, halfH: 1.2 },
    { id: 'B', center: v( 3.5, 2.0, -2.0), yawDeg: 150, rotatable: true,  halfW: 0.9, halfH: 1.2 },
    { id: 'C', center: v( 0.0, 5.2,  0.0), yawDeg: 0, pitchDeg: 40, rotatable: false, halfW: 1.4, halfH: 1.0 },
  ],
  walls: [ /* plane + box defs: floor, ceiling, 6 wall segments, central pillar */ ],
  decor: [ { kind: 'sphere', center: v(-3.8, 0.9, 3.6), radius: 0.9, material: 'chrome' }, /* ... */ ],
  lights: [ { kind: 'directional', direction: v(-0.3, -1, -0.2), color: v(0.25, 0.28, 0.35) } ],
  rules:  { maxBeamBounces: 8, winHoldMs: 200, solutionHint: ['A:75', 'B:165'] /* for tests */ },
};
```

The `rules.solutionHint` field lets the test suite assert *the level is actually solvable*: a unit test sets the hinted angles and asserts `BeamSimulator` reports `hitReceiver === true` — the puzzle can never silently break.

> **M6 note:** the sketch above is illustrative; `src/game/levels/chamber01.ts` is the shipped level. Verified deviations: the vault is **open-top** (no ceiling — walls h 3.6 so the exterior orbit camera at distance 13 sees into the room; a ceiling would occlude it), the solve is `A:-45 / B:45` from initial `A:30 / B:150` (hand-verified and locked by tests/level.test.ts), and the fixed pitched mirror C bounces the initial beam skyward through the open top as the failure-state visual.

---

## 12. Project Folder Structure

```
mythos_van_zyl/                 # project root = git repo root (decision log: git init here)
├── .gitignore                  # node_modules/, dist/
├── index.html                  # canvas + HUD/overlay DOM roots
├── package.json                # deps: none; devDeps: vite, typescript, vitest
├── tsconfig.json               # strict: true
├── vite.config.ts
├── CLAUDE.md                   # agent rules file (§18)
├── PLAN.md                     # this document
├── PROMPT.md                   # original project brief
├── docs/
│   ├── math-reference.md       # §6 formulas + shared test-vector rationale
│   ├── webgpu-notes.md         # API sequence, WGSL alignment rules, gotchas
│   ├── worklog.md              # per-milestone summaries (agent context anchor)
│   ├── screenshots/            # per-milestone verification captures (DevTools MCP)
│   └── acceptance.md           # §19 checklist, ticked per milestone
├── public/                     # (empty — no assets; everything procedural)
├── src/
│   ├── main.ts                 # boot: detect WebGPU → Engine.start(chamber01)
│   ├── engine/
│   │   ├── Engine.ts  GameLoop.ts  GameState.ts
│   │   ├── gpu/  WebGPUDeviceManager.ts  ShaderManager.ts  PipelineManager.ts
│   │   │         Renderer.ts  ScenePacker.ts
│   │   ├── scene/  Scene.ts  Camera.ts  Transform.ts  Material.ts  Light.ts  LevelTypes.ts  LevelLoader.ts
│   │   ├── input/  InputManager.ts  Picking.ts
│   │   └── debug/  DebugOverlay.ts  PerformanceMonitor.ts
│   ├── math/        Vec3.ts  Mat4.ts  Ray.ts  intersect.ts  reflect.ts  hash.ts
│   ├── game/        BeamSimulator.ts  PuzzleSystem.ts  HUD.ts  AudioCues.ts
│   │   └── levels/  chamber01.ts
│   └── shaders/     raytrace.wgsl  intersect.wgsl  shading.wgsl  rand.wgsl  bloom.wgsl  blit.wgsl
└── tests/
    ├── vec3.test.ts  mat4.test.ts  intersect.test.ts  reflect.test.ts
    ├── packer.test.ts  beam.test.ts  level.test.ts
    └── vectors/intersections.json   # shared TS/WGSL test vectors (§14)
```

Rule of thumb encoded here: `math/` is pure and dependency-free; `engine/` may import `math/` but never `game/`; `game/` sits on both; `shaders/` mirrors `math/intersect.ts` function-for-function.

---

## 13. Implementation Milestones

Each milestone ends with something visible and a hard done-gate. No milestone begins until the previous one's done criteria are met and summarized. **Every milestone closes the same way:** agent-driven browser verification (start the dev server, drive Chrome via the DevTools MCP tools — read the console, run `?selftest`, capture screenshots into `docs/screenshots/mN-*.png`), a worklog entry in `docs/worklog.md`, and a **git commit** whose message body is that worklog summary. Each milestone below also carries a **Task order** line — the intended implementation sequence within the milestone.

### Milestone 1 — WebGPU initializes and clears the canvas
- **Goal:** Repo + project scaffold (`git init`, `.gitignore`, first commit); WebGPU device acquired; canvas cleared to a color via a trivial compute-write + blit; unsupported-browser screen works.
- **Files:** `index.html`, configs, `main.ts`, `engine/gpu/WebGPUDeviceManager.ts`, `ShaderManager.ts`, `PipelineManager.ts`, minimal `Renderer.ts`, `shaders/blit.wgsl`, stub `raytrace.wgsl` (writes a UV gradient), `GameLoop.ts`.
- **Key decisions:** ping-pong texture scaffolding exists from day one (even while trivial); preferred canvas format; resize handling.
- **Visible output:** full-window animated UV gradient (proves compute → texture → blit end-to-end); clean error screen when `navigator.gpu` is absent.
- **Tests/checks:** `npm run dev` serves; zero console errors/warnings; gradient animates (frameIndex uniform reaches the shader); resize doesn't crash.
- **Task order:** `git init` + `.gitignore` → package.json/tsconfig/vite.config/index.html → WebGPUDeviceManager (+ `?nogpu` fail screen) → ShaderManager → PipelineManager + ping-pong textures → gradient `raytrace.wgsl` stub + `blit.wgsl` → GameLoop + resize handling → DevTools MCP verification → worklog + commit.
- **Risks:** WGSL/bind-group boilerplate errors — kept trivial on purpose so plumbing bugs surface against the simplest possible shader.
- **Done:** gradient on screen, console clean (verified via DevTools MCP, screenshot saved), detection screen verified (`?nogpu`), summary written, committed.

### Milestone 2 — Camera and scene render basic geometry
- **Goal:** Real ray tracer skeleton: camera rays, nearest-hit over packed primitives, flat normal-shaded output, orbit camera.
- **Files:** `math/` (Vec3, Mat4, Ray, intersect.ts), `Camera.ts`, `Scene.ts`, `ScenePacker.ts`, `LevelTypes.ts`/`LevelLoader.ts` (minimal), `InputManager.ts`, `shaders/intersect.wgsl`, real `raytrace.wgsl` (0 bounces, color = N*0.5+0.5); hardcoded test scene (floor plane, 2 spheres, box, quad).
- **Key decisions:** camera-basis ray generation (§6.2); 64-primitive fixed buffers; struct layouts locked and tested *now*.
- **Visible output:** normal-colored 3D scene; orbit/zoom works; geometry is correct from every angle.
- **Tests/checks:** vec3/mat4/intersect unit suites green (incl. shared vectors v1); packer layout tests green; visual check — sphere silhouettes round, plane horizon straight, no acne speckle.
- **Task order:** Vec3/Mat4/Ray + unit tests → `intersect.ts` + tests + shared vectors v1 → Camera (orbit + `rayThrough`) → Scene + hardcoded test scene → ScenePacker + layout tests → `intersect.wgsl` + normal-shaded `raytrace.wgsl` → InputManager (orbit/zoom) → build and run `?parity` harness → DevTools MCP verification + screenshots → worklog + commit.
- **Risks:** **WGSL struct alignment mismatch** (top plumbing risk of the whole project — geometry garbage/invisible). Mitigation: layout unit tests + a single-sphere debug scene to bisect.
- **Done:** orbitable normal-shaded scene, all tests green, summary written.

### Milestone 3 — Materials and lighting render correctly
- **Goal:** Lambert diffuse + shadow rays + point/directional lights + emissive + Reinhard tonemap; material table live.
- **Files:** `shaders/shading.wgsl`, `raytrace.wgsl` (lighting loop), `Material.ts`, `Light.ts`, packer extensions, `blit.wgsl` (tonemap/exposure/gamma).
- **Key decisions:** falloff `1/(1+k·d²)`; shadow-ray any-hit early exit; tonemap in blit (accumulation stays linear HDR).
- **Visible output:** lit scene with correct hard shadows; an emissive sphere glows; materials visibly differ.
- **Tests/checks:** shadow geometry sanity (light directly above box ⇒ shadow directly below); no negative/NaN flicker; console clean.
- **Task order:** Material/Light types + packing → `shading.wgsl` (Lambert + shadow rays + falloff) → emissive support → tonemap/exposure in `blit.wgsl` → test-scene material pass → unit suite green → DevTools MCP verification (shadow-sanity screenshots) → worklog + commit.
- **Risks:** shadow acne / energy blowups — EPS offsets per §6.3, clamp accumulated radiance.
- **Done:** lit shadowed scene matches checklist, summary written.

### Milestone 4 — Mirror/reflection effect works  ⟵ *the signature moment*
- **Goal:** Whitted bounce loop with Schlick Fresnel; mirror and chrome materials; accumulation online (AA + soft shadows + roughness jitter when idle).
- **Files:** `raytrace.wgsl` (iterative bounce loop with throughput — WGSL has no recursion, so the loop carries `(O, D, throughput)`), `rand.wgsl`, `Renderer.ts` (accumulation reset on camera/scene dirty), ping-pong wiring completed.
- **Key decisions:** maxBounces = 3 default; Fresnel-weighted throughput; jitter only when `flags.accumulate`; 256-sample cap then pause.
- **Visible output:** *the money shot* — chrome spheres reflecting the room, mirrors reflecting mirrors, image visibly refining when the camera stops.
- **Tests/checks:** reflect() unit tests vs hand-computed cases (45° plane, etc.); visual — reflections move correctly with orbit, accumulation resets on move; FPS ≥ 60 on dev machine at scale 0.75, measured.
- **Task order:** `rand.wgsl` (PCG hash) → iterative bounce loop with throughput + Schlick → accumulation reset wiring (scene/camera dirty → sampleCount 0) → sub-pixel AA jitter → emitter-disc soft shadows → roughness cone jitter → measure + record FPS at standard settings → DevTools MCP verification (money-shot screenshots) → worklog + commit.
- **Risks:** first real perf wall (§6.8 math); bounce-loop throughput bugs (energy gain). Mitigation: knobs already exist — measure, drop scale/bounces, record numbers.
- **Done:** screenshot-worthy reflective scene at ≥60 FPS (dev machine), tests green, perf numbers recorded in summary.

### Milestone 5 — Beam simulation works
- **Goal:** CPU `BeamSimulator` end-to-end: emitter beam traced, reflected by mirrors, rendered as emissive capsules; mirror rotation re-traces live.
- **Files:** `game/BeamSimulator.ts`, `math/reflect.ts`, capsule support in `intersect.wgsl` + packer, `Picking.ts`, mirror select/rotate in `InputManager.ts`/`Scene.ts`, detent lerp.
- **Key decisions:** beam capsules excluded from gameplay hits *and* shadow rays; re-trace only on invalidation; 15° detents land here.
- **Visible output:** glowing beam firing, bouncing off mirrors, **visible in reflections**; click-select + Q/E rotation steers it live.
- **Tests/checks:** beam unit suite — straight-line miss, 1-bounce, 2-bounce, absorb, escape, maxBounces, EPS regression (beam leaving a mirror must not re-hit it); shared test vectors v2 (TS↔WGSL parity); picking accuracy spot-check.
- **Task order:** capsule intersection TS + WGSL + shared vectors v2 → `BeamSimulator` + full unit suite → beam-capsule regeneration in Scene → Picking → select/rotate input + detent lerp → re-run `?parity` → DevTools MCP verification (beam-steering screenshots) → worklog + commit.
- **Risks:** **CPU/GPU divergence** (visual beam vs logical beam disagree — R6) and self-intersection at detent boundaries. Mitigation: parity vectors, identical EPS constants imported from one module, debug dump of beam polyline.
- **Done:** steerable multi-bounce beam, all beam tests green, beam path identical in overlay dump and on screen.

### Milestone 6 — Playable puzzle works
- **Goal:** Full game loop: real Chamber 01 level, receiver, win detection, door, HUD, reset. *The game exists.*
- **Files:** `game/levels/chamber01.ts`, `PuzzleSystem.ts`, `GameState.ts`, `HUD.ts`, `LevelLoader.ts` (full validation), door animation, receiver energize ramp.
- **Key decisions:** 200 ms win debounce; door as animated quad (slides, marks primitives dirty); win-state auto-orbit.
- **Visible output:** load → title → play → solve → "CHAMBER UNLOCKED" → restart. A stranger can solve it unprompted.
- **Tests/checks:** level test asserts `solutionHint` angles solve the level **and** initial angles don't; FSM transition tests; manual full playthrough ×3 including reset-mid-game.
- **Task order:** `chamber01.ts` + LevelLoader validation → GameState FSM + PuzzleSystem (debounce) → receiver energize + door animation → HUD (title/controls/win/restart) → solvability + FSM tests → scripted DevTools MCP playthrough (click mirror, send detent keys, assert win banner, restart) → manual playthrough ×3 → worklog + commit.
- **Risks:** puzzle too easy/unreadable (tune mirror/pillar placement — content risk, not code risk); win flicker (debounce covers it).
- **Done:** complete playthrough works, level/FSM tests green, one playtest by someone who didn't build it (or honest fresh-eyes pass), summary written.

### Milestone 7 — Debug overlay and performance mode
- **Goal:** Observability + the §6.8 fallback ladder, user-visible.
- **Files:** `DebugOverlay.ts`, `PerformanceMonitor.ts`, perf-mode plumbing through `Renderer`/uniforms (`P` toggle, scale/bounce knobs), optional GPU timestamps, FPS watchdog.
- **Key decisions:** overlay is DOM (toggle `` ` ``); watchdog *suggests* rather than auto-switches; perf mode = scale 0.5 + 2 bounces + 1 shadow ray.
- **Visible output:** overlay with GPU adapter name (catches the dual-GPU laptop silently running on the Intel UHD instead of the RTX 3050) / FPS / frame-ms / samples / internal res / bounce cap / prim count / beam termination reason; perf toggle visibly trades sharpness for speed.
- **Tests/checks:** overlay numbers sane vs devtools; perf mode hits ≥30 FPS with throttled GPU (devtools/integrated); zero per-frame allocations in steady state (heap snapshot flat).
- **Task order:** PerformanceMonitor (rolling stats) → DebugOverlay (stats incl. adapter name + termination reason + toggles) → perf-mode plumbing (`P`) → FPS watchdog toast → optional GPU timestamps → heap-flat check + throttled-GPU perf run → DevTools MCP verification → worklog + commit.
- **Risks:** GC hitches from per-frame garbage — fix by reusing buffers/objects (rule in §18).
- **Done:** overlay accurate, perf mode meets floor, no-allocation check passes, summary written.

### Milestone 8 — Bloom, audio, and final polish
- **Goal:** The two planned presentation systems (bloom, audio cues) plus feel-polish: title card, feedback ladder (§7), near-miss flicker, hit hot-spot, color/exposure tuning for the dark-vault palette, README, full acceptance pass.
- **Files:** `shaders/bloom.wgsl`, `PipelineManager.ts`/`Renderer.ts` (bloom chain + toggle), `game/AudioCues.ts`, `HUD.ts`/CSS polish (incl. mute indicator), material/lighting tuning in `chamber01.ts`, `main.ts` boot fade-in, `README.md`, `docs/acceptance.md` final pass.
- **Key decisions:** bloom = quarter-res bright-pass + separable Gaussian + additive composite in blit, auto-disabled in performance mode; audio = exactly three procedural cues (hum/click/chime), lazy-initialized on first gesture, zero assets; scope-freeze beyond that — extra levels, refraction, meshes, fuller soundscape stay cut.
- **Task order:** bloom chain + overlay toggle + perf-mode auto-off → AudioCues (hum, detent click, win chime + `M` mute) → art pass (materials, lights, exposure for the dark vault) → boot fade-in + HUD polish → near-miss flicker + hit hot-spot → README → full acceptance pass + production build verification → final screenshots → worklog + final commit.
- **Visible output:** the YouTube-ready demo: fade-in to a near-black vault, an ember beam blooming hot against the dark, a 60–90 second solve, and a dramatic light-flood win scored by the chime and door rumble.
- **Tests/checks:** **entire §19 acceptance checklist**, full unit suite, `vite build` + `vite preview` smoke test (prod bundle, not just dev), fresh-profile browser run (no cached state), bloom on/off and mute toggles verified, FPS re-measured with bloom on (≥60 on the dev machine), final screenshots + console-clean capture.
- **Risks:** bloom oversaturating the dark scene (tune threshold/strength; glow should come from emissives only); audio annoyance (cues are short and mutable); "polish" regressions breaking gameplay (re-run level tests after every tuning pass).
- **Done:** every acceptance criterion ticked with evidence, production build runs clean with bloom + audio live, final summary written and committed.

---

## 14. Testing and Verification Strategy

**Unit tests (Vitest, `npm test`, CPU-side):**
- *Math:* Vec3/Mat4 ops vs hand-computed values; matrix inverse round-trips; orthonormality of camera basis.
- *Reflection:* `R = D − 2·dot(D,N)·N` against hand-worked cases (45° incidence, normal incidence returns −D, grazing); reflected vector stays unit-length; angle-in == angle-out property test across sampled angles.
- *Intersections:* every §6.3 function — hits, misses, tangents/grazing, behind-origin, inside-primitive, EPS boundary cases.
- *Beam logic:* the Milestone-5 suite (miss/1-bounce/2-bounce/absorb/escape/maxBounces/self-intersection regression) on small fixture scenes.
- *Packing:* struct stride/offset constants; pack→unpack round-trips.
- *Level:* `chamber01` validates; `solutionHint` solves it; initial state doesn't.

**TS↔WGSL parity (the R6 defense):** `tests/vectors/intersections.json` holds ~40 cases (ray, primitive, expected t, point, normal — tolerance 1e-4). The TS suite consumes it directly in Vitest. The WGSL side is verified by a **dev-only parity harness**: a debug page (`?parity`) uploads the same vectors to a tiny compute pass running the *production* `intersect.wgsl` functions, reads back results, and prints PASS/FAIL per case to console + DOM. Run manually at Milestones 2 and 5 and after any intersection change. This is the one place GPU readback exists, and it's worth it.

**Browser smoke test:** `?selftest` boot mode runs: WebGPU init OK → pipelines compile (zero `getCompilationInfo` errors) → one frame renders → center-pixel readback is non-black → beam sim on the live level returns a result → prints `SELFTEST PASS` to console and DOM. Cheap to run after every milestone; trivially screenshot-able as proof.

**Agent-driven browser verification:** the build is verified by the agent itself driving Chrome through the DevTools MCP tools at every milestone: start `npm run dev`, open the page, read the console (zero errors/warnings tolerated), run `?selftest` (and `?parity` where required), execute scripted interactions (Milestone 6's playthrough: click a mirror, send detent keys, assert the win banner appears, restart), and capture screenshots into `docs/screenshots/mN-*.png` as durable evidence. The human only spot-checks the aesthetic gates (M4 reflections, M6 playthrough feel, M8 final).

**Manual visual checklist** (per affected milestone; kept in `docs/acceptance.md`): sphere silhouettes round at screen edges; reflections track orbit correctly; mirror-in-mirror visible at bounce 2+; accumulation refines when idle and resets on move; beam render matches beam-debug polyline dump; shadows on the correct side; no acne/fireflies/NaN speckle; win sequence fires exactly once.

**Performance checklist:** dev machine ≥60 FPS at scale 0.75 / 3 bounces; perf mode ≥30 FPS under GPU throttling; accumulation paused at 256 samples (near-idle GPU); steady-state heap flat over 60 s.

**Automated visual testing — deliberately skipped, with replacement:** pixel-perfect GPU screenshot diffing across machines/drivers is flaky, heavy infrastructure that would consume milestone time. The replacement proof: deterministic CPU tests for everything decision-bearing (the puzzle can be proven solvable without rendering a pixel), the parity harness for shader math, the selftest for plumbing, and a disciplined human screenshot checklist for aesthetics — which a human must judge anyway.

---

## 15. Performance Strategy

(Budgets and arithmetic in §6.8; this is the operating doctrine.)

1. **Measure before tuning.** PerformanceMonitor lands in skeleton form by Milestone 2 (console FPS), full overlay by Milestone 7. Every milestone summary records FPS/frame-ms at standard settings. No optimization without a number that demands it.
2. **Two primary knobs, ordered:** renderScale (linear pixel cost; 0.75 default, 0.5 perf) before bounce cap (3 → 2). Both runtime-adjustable via overlay — tuning happens live, not via rebuild guesswork.
3. **Designed-cheap by construction:** ≤64 primitives brute-force (no BVH to build or debug); early loop exits (non-reflective surfaces end bounce chains; shadow rays any-hit out); capsules skipped for shadow rays; accumulation capped + paused at idle; fixed-size buffers, `writeBuffer` only on dirty.
4. **CPU side is almost free, kept that way:** beam sim runs only on invalidation (~10 segment traces × 48 primitives ≈ microseconds); zero steady-state allocations in the frame path (reused scratch vectors/buffers — enforced by rule §18 and the Milestone-7 heap check).
5. **Degradation is explicit:** watchdog suggests perf mode via overlay toast; the user (or demo driver) flips it. No silent quality drift during a recording session.
6. **Known headroom, deliberately unspent:** half-res reflections, bounce-1-only roughness jitter, tile-based dispatch culling. Documented so future work has a path, untouched so the demo ships.

---

## 16. Risk Analysis

| # | Risk | Likelihood / Impact | Mitigation |
|---|---|---|---|
| R1 | **WebGPU availability / wrong GPU** on the demo machine | Very low / Fatal | Verified up front: the recording machine runs Chrome 149 with an RTX 3050 Laptop GPU. Residual risk is dual-GPU adapter selection (Chrome landing on the Intel UHD — observed live at M1): `powerPreference` is ignored on Chrome/Windows (crbug.com/369219127), so the mitigations are the adapter name displayed in the debug overlay (M7) and assigning Chrome the high-performance GPU in Windows Graphics settings on the recording machine. Capability check with styled fail screen (M1). |
| R2 | **WGSL shader bugs** — silent garbage, no debugger | High / High | Milestone ladder isolates shader features one at a time; debug-view modes baked into `raytrace.wgsl` (output normals / depth / bounce-count heatmap via a uniform flag); `getCompilationInfo` surfaced loudly; parity harness for the math. |
| R3 | **Struct layout mismatch** (TS packing vs WGSL alignment) | High / High (classic silent failure) | One `ScenePacker` module owns all offsets; stride/offset unit tests; vec3-padding rule documented in `docs/webgpu-notes.md`; single-sphere bisect scene. |
| R4 | **Performance below target** on weaker GPUs | Medium / Medium | §6.8 budget math done up front; knobs live from M4; perf floor tested under throttling at M7; perf mode is a feature, not an apology. |
| R5 | **Accumulation/noise artifacts** (ghosting, fireflies) | Medium / Medium | Deterministic jitter (no MC noise by design); reset-on-dirty tested explicitly; radiance clamp; emissive strengths tuned within tonemap range. |
| R6 | **CPU beam sim and GPU visuals disagree** — beam visually hits a mirror the logic says it missed (or vice versa): the game *feels broken* | Medium / High | **Single source of truth** for geometry (Scene); intersection functions mirrored TS↔WGSL from one spec (§6.3) and held together by shared test vectors + parity harness; EPS and bounce constants imported from one module on the TS side and injected into WGSL uniforms/constants from the same values; beam capsules generated *from* sim output so the drawn beam is definitionally the logical beam. |
| R7 | **Architectural over-complexity** delaying the demo | Medium / High | No-ECS/no-scene-graph decision (§8); zero runtime deps; scope-freeze list at M8; CLAUDE.md rule: simplest structure that supports the milestone. |
| R8 | **Agent losing context** across a long build | Medium / High | This PLAN.md + CLAUDE.md + `docs/` as durable external memory; per-milestone summaries; strict module boundaries (§12) so local work needs only local context; milestones sized to a session. |
| R9 | **Debugging GPU code blindly** | High / Medium | Everything decision-bearing runs on CPU where real debugging exists; GPU debug-view flag; parity harness readback; "render the simplest failing case" discipline. |
| R10 | **Visual output underwhelms** | Low–Med / High (it's a showcase) | Renderer choice maximizes wow-per-effort (true reflections + emissive beams); chrome decor exists purely for spectacle; Fresnel + accumulation polish; M4 explicitly gates on "screenshot-worthy"; documented emergency de-scope: §4.6's 2D presentation of the same beam sim if GPU work collapses (drastic, never expected, but a floor exists). |
| R11 | **Gameplay too complicated/opaque** | Low / Medium | One verb, one room, 15° detents, near-miss feedback; M6 fresh-eyes playtest; tune content, not systems. |
| R12 | **Scope creep** (level 2! refraction! meshes! fuller soundscape!) | High / Medium | Bloom and the three audio cues are now *planned* (M8, decision log) — everything else stays on the pre-written cut list; frozen milestone scope; any new idea lands in README "future work", not code. |

---

## 17. RAMP Workflow Plan

### R — Rules
Codified in `CLAUDE.md` at repo root (full draft in §18): code style, architecture boundaries, testing gates, file/shader organization, performance discipline, dependency ban, plan-before-code, verify-and-summarize per milestone.

### A — Augment (context the agent needs before building)
Durable context artifacts, created at project start and kept current:
- `PLAN.md` (this document) — architecture, math, milestones, acceptance.
- `docs/math-reference.md` — §6 formulas in implementation-ready form (ray equation, reflection formula, Schlick, every intersection routine with expected edge cases) + the shared test vectors' rationale.
- `docs/webgpu-notes.md` — exact init sequence, WGSL struct alignment rules (the vec3-padding trap), bind-group layout table, ping-pong pattern, known browser quirks/compat notes, `getCompilationInfo` usage.
- `docs/acceptance.md` — §19 checklist with per-milestone tick boxes and evidence links.
- In-plan: sample level (§11), control scheme (§7), expected final output description (§5, §7 win sequence), folder map (§12).

### M — Map
The milestone map is §13: eight ordered milestones, each carrying goal / files / key decisions / visible output / tests / risks / done-criteria. Execution discipline: one milestone per work session where possible; done-criteria are gates, not suggestions; each milestone ends with a written summary (what changed, what was verified, current FPS, open issues) appended to a running `docs/worklog.md` — this is the agent's context-recovery anchor (R8) — and a git commit whose message body is that summary.

### P — Proof
Per milestone and at the end:
- **Commands:** `npm run dev` (serve), `npm test` (unit suites), `npm run build && npm run preview` (production smoke, M8).
- **Browser checks (agent-driven via Chrome DevTools MCP):** zero console errors/warnings; `?selftest` prints `SELFTEST PASS`; `?parity` prints all-PASS (M2/M5+); the `?nogpu` path shows the detection screen; screenshots captured to `docs/screenshots/` every milestone.
- **Visual proof:** per-milestone screenshot set (the §14 visual checklist as captions); M4's reflection money-shot; M6 full playthrough recording.
- **Performance proof:** overlay screenshot showing FPS ≥60 (dev machine, standard settings) and ≥30 (throttled, perf mode); accumulation-pause confirmed at idle.
- **Gameplay proof:** scripted playthrough — load, fail-state beam visible, rotate A then B, win sequence, restart, replay; level test proving `solutionHint` solves and initial state doesn't.
- **Final acceptance:** every §19 box ticked with evidence in `docs/acceptance.md`.

---

## 18. Agent Rules File Draft

To be committed as `CLAUDE.md` at the repository root:

```markdown
# MirrorForge — Agent Rules

## Prime directives
1. PLAN.md is the architecture authority. Deviations require updating PLAN.md first, with a one-line rationale.
2. Work strictly by milestone (PLAN.md §13). Do not start milestone N+1 until N's done-criteria are met and summarized in docs/worklog.md.
3. Never jump into implementation without restating (briefly) what the current milestone step requires and which files it touches.

## Code style
- TypeScript strict mode; no `any` outside ScenePacker's raw buffer views.
- No classes where a plain function/module suffices; no inheritance hierarchies — composition only.
- Zero runtime dependencies. Adding ANY dependency (even dev) requires explicit justification in the PR/summary.
- No per-frame allocations in the frame path (GameLoop → Renderer → upload). Reuse scratch objects/arrays.
- Constants (EPS, MAX_BOUNCES, buffer capacities) live in src/math/constants.ts (or one config module) and are imported — never re-typed as literals, especially not separately in TS and WGSL-injection code.

## Architecture
- Dependency direction: math/ ← engine/ ← game/. shaders/ mirrors math/intersect.ts. Never violate.
- Scene is the single source of truth for geometry. BeamSimulator and ScenePacker both read from it; neither owns copies.
- BeamSimulator stays a pure function: (scene, emitter) → BeamResult. No side effects, no time, no randomness.
- Keep it simple: typed registries, no ECS, no scene graph, no event bus. If a structure feels clever, it's wrong.

## Shaders
- One WGSL file per concern (raytrace / intersect / shading / rand / blit); ShaderManager concatenates in declared order.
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
```

---

## 19. Acceptance Criteria

The project is **done** when every item below is verified (evidence recorded in `docs/acceptance.md`):

**Platform & plumbing**
1. `npm run dev` serves; `npm run build && npm run preview` serves an equivalent production bundle; both run with **zero console errors or warnings**.
2. On a non-WebGPU browser (or override flag), a styled detection screen appears — never a dead canvas.
3. `?selftest` prints `SELFTEST PASS`; `?parity` reports all intersection vectors PASS.

**Rendering**
4. The chamber renders with visibly correct multi-bounce reflections: chrome spheres reflect the room; mirrors reflect mirrors at ≥2 bounce depth.
5. Fresnel behavior visible (glancing reflections stronger); materials clearly differentiated (matte wall vs mirror vs chrome vs emissive).
6. Accumulation refines the image within ~1 s of camera rest (AA + soft shadows) and resets instantly on movement, with no ghosting.
7. The beam renders as a glowing element and is **visible inside reflective surfaces**.

**Gameplay**
8. A first-time player can identify the goal within ~10 seconds (HUD line + dark receiver + dying beam).
9. Click-select + Q/E rotation steers the beam with instant per-detent feedback; the drawn beam always matches the logical beam (spot-check vs debug dump).
10. The puzzle is solvable (and `tests/level.test.ts` proves the solution angles work and the initial angles don't).
11. Win sequence fires exactly once per solve: receiver energizes, chamber lighting transforms, door opens, "CHAMBER UNLOCKED" banner, restart available.
12. `R` / Restart fully restores the initial puzzle state, replayable indefinitely.

**Performance & observability**
13. ≥60 FPS at default settings (scale 0.75, 3 bounces) on the dev/recording machine; ≥30 FPS in performance mode under GPU throttling.
14. Debug overlay (`` ` ``) reports GPU adapter name, FPS, frame-ms, sample count, internal resolution, bounce cap, primitive count, beam termination reason — the numbers are sane and the adapter shows the RTX 3050, not the Intel UHD.
15. Steady-state runs allocation-flat (no GC sawtooth over 60 s).

**Presentation**
16. Bloom: emissive beam and energized receiver visibly glow (bleeding over occluding edges, not a flat halo); toggleable in the overlay; auto-off in performance mode; ≥60 FPS with bloom on (dev machine).
17. Audio: beam hum, detent click, and win chime play at the right moments; `M` mutes with a HUD indicator; no autoplay-policy console warnings.

**Engineering**
18. Full unit suite green: math, reflection, intersections, packing, beam logic, level solvability, FSM.
19. Zero runtime dependencies in `package.json`.
20. Git history shows one commit per milestone (≥8 milestone commits) with worklog summaries as message bodies.
21. `docs/worklog.md` contains all eight milestone summaries; `README.md` explains the project, controls, and how to run it; `docs/screenshots/` holds per-milestone verification captures.

---

## 20. First Implementation Prompt

The literal prompt to start the build session for Milestone 1:

> Read `PLAN.md` and `CLAUDE.md` in full before writing any code. You are implementing **Milestone 1 of MirrorForge** (PLAN.md §13, Milestone 1) — and nothing beyond it.
>
> **Goal:** a Vite + TypeScript project where WebGPU initializes and renders an animated UV gradient to a full-window canvas via a compute pass writing to a texture, blitted to the swap chain by a fullscreen-triangle render pass — proving the entire compute → storage texture → blit → present pipeline end to end. Include the ping-pong accumulation texture scaffolding (two rgba16float textures with prebuilt bind groups that swap each frame) even though this milestone only writes a gradient into them.
>
> **Create:** a git repository (`git init` in the project root, `.gitignore` covering `node_modules/` and `dist/`), `package.json` (devDeps: vite, typescript, vitest only — zero runtime deps), `tsconfig.json` (strict), `vite.config.ts`, `index.html` (canvas + HUD root divs), `src/main.ts`, `src/engine/GameLoop.ts`, `src/engine/gpu/WebGPUDeviceManager.ts`, `src/engine/gpu/ShaderManager.ts`, `src/engine/gpu/PipelineManager.ts`, `src/engine/gpu/Renderer.ts`, `src/shaders/raytrace.wgsl` (stub: writes a UV gradient animated by a `frameIndex` uniform), `src/shaders/blit.wgsl`, and `docs/worklog.md`.
>
> **Requirements:** `WebGPUDeviceManager` must check `navigator.gpu`, request a high-performance adapter and device (requesting `timestamp-query` as optional), configure the canvas with the preferred format, handle `device.lost`, and on any failure render a styled "WebGPU required" DOM screen (test it via a `?nogpu` override flag). Handle window resize (reconfigure + recreate internal textures). Surface `getCompilationInfo()` results for every shader compile; treat warnings as errors. Wire a `FrameUniforms` uniform buffer carrying at least `resolution` and `frameIndex`, uploaded each frame.
>
> **Verify before declaring done:** `npm run dev` serves the page; then drive Chrome yourself via the DevTools MCP tools — open the page, confirm the gradient is visible AND animating (proves the uniform path), read the console (zero errors, zero warnings), resize the window (no crash or distortion), load with `?nogpu` to confirm the detection screen, and save a screenshot to `docs/screenshots/m1-gradient.png`. Then append a Milestone 1 summary to `docs/worklog.md` (what was built, verification evidence, any deviations from PLAN.md), commit everything with that summary as the commit message body, and stop. Do not begin Milestone 2.

---

*End of plan.*
