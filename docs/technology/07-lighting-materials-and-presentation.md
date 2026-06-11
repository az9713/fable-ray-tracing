# 7. Lighting, Materials & Presentation

*Grounded in PLAN §6.5, §5, §9, §0, §7.*

Chapter 6 found where each ray hits and which way it bounces. This chapter is about
what *color* comes back: the lighting model, the material system, the final
color-grading, the bloom glow, and the procedural audio. Together these turn bare
geometry into the moody, ember-lit vault the demo is selling.

## The lighting model — "physically inspired," honestly approximate

MirrorForge uses a compact lighting model that *looks* convincing without
implementing full physically-based rendering (PBR). The plan is explicit that this
is an approximation, not the real physics (PLAN §6.5). Here are its ingredients,
each a small addition to a surface's color:

- **Ambient** — a tiny constant brightness (~0.03) plus a faint two-tone tint based
  on whether a surface faces up or down. This fakes the gentle light that bounces
  around any real room, so unlit corners read as *geometry*, not pure black voids
  (PLAN §6.5).
- **Directional light** — one dim, cool fill light, like distant overcast sky, so the
  chamber is *legible* even before you solve the puzzle (PLAN §6.5).
- **Point lights** — the emitter aperture and, once you win, the receiver core. Their
  brightness falls off with distance using `1/(1 + k·d²)` — a *tamed* version of
  real inverse-square falloff that stays bounded and tunable at room scale (PLAN
  §6.5).
- **Emissive** — surfaces that *emit* light: the beam, the emitter face, the
  energized receiver. Their glow is added directly whenever *any* ray hits them —
  which is precisely why the beam appears *inside reflections* (PLAN §6.5). A
  reflected ray that lands on the beam picks up the beam's glow automatically.
- **Diffuse (Lambert)** — the matte component: a surface lit in proportion to how
  directly it faces the light, computed with a dot product (`dot(N, L)`), then
  darkened if a shadow ray finds something blocking the light (PLAN §6.5).
- **Specular / reflection** — for mirrors and metals, the *reflection ray itself* is
  the shiny highlight (that's the Whitted bounce from Chapter 6). Non-metals get a
  cheap fake highlight (Blinn-Phong) instead of expensive true microfacet physics
  (PLAN §6.5).

### Fresnel — why glancing angles shine

Here's a real-world effect MirrorForge implements *exactly*, because it's nearly
free and looks expensive (PLAN §6.5): surfaces reflect *more* at glancing angles.
Look straight down at a still pond and you see the bottom; look across it at a low
angle and it becomes a mirror. That's the **Fresnel effect**.

MirrorForge uses the **Schlick approximation**, a three-line formula:

```
F = F0 + (1 − F0) · (1 − cosθ)^5
```

where `F0` is the surface's head-on reflectivity and `θ` is the viewing angle. It
makes grazing reflections along the floor "bloom realistically" and is, in the
plan's words, "one of the cheapest 'looks expensive' effects available" (PLAN §6.5).

### Roughness without the cost

A perfect mirror gives a crisp reflection; brushed metal gives a slightly blurry
one. MirrorForge fakes *roughness* not with expensive math but by reusing the
accumulation engine from Chapter 6: each accumulated sample wobbles the reflection
ray slightly within a cone whose width is the material's roughness. Average many
samples and you get convincing brushed metal when still; at one sample (while
moving) surfaces just look sharper — an acceptable trade (PLAN §6.5).

### Honest energy accounting

The plan is candid: this model isn't strictly energy-conserving real physics. It
clamps reflection energy below 1 each bounce so brightness can never run away, but
diffuse and specular aren't perfectly balanced against each other. The honest
summary from the plan: *"Lambert + Schlick + recursive mirror term, fully
implemented; microfacet specular and strict conservation, approximated; anything
spectral, deferred indefinitely"* (PLAN §6.5).

## The material system

Each surface points at a **material** in a small table, describing how it looks
(PLAN §6.5, §10, §11). A material carries: an **albedo** (base color), **roughness**,
a **metallic** flag (metals tint their reflections and have almost no matte
component; non-metals do the opposite), **emissive** color and strength, and
**reflectivity**. The demo level defines a handful — near-black "wall" steel, a
near-perfect "mirror", glossy "chrome", and the hot orange "beam" (PLAN §11). Swapping
a few numbers in this table is what gives the dark vault its distinct look.

The whole **art direction** is one deliberate choice (PLAN §0): a *dark vault with an
ember beam* — near-black brushed metal, a dim cool fill, and a single hot
orange-white beam that is the brightest thing in the room. The darkness is a setup:
it makes the moment you win — when the receiver floods the chamber with warm light —
genuinely dramatic.

## Tone mapping — fitting bright light into a screen

The renderer computes light in **high dynamic range** (HDR): the glowing beam can be
many times "brighter than white," with values far above what a screen can show. A
monitor can only display values from black to white (0 to 1). **Tone mapping**
squeezes the unlimited HDR range into the displayable range without everything bright
just clipping to a flat white (PLAN §5, §13 M3).

MirrorForge applies, in its final copy-to-screen step (`blit.wgsl`): an **exposure**
multiply (overall brightness), a **Reinhard tone map** (the squeeze), and a **gamma**
correction (matching how displays represent brightness) (PLAN §5). Critically, the
accumulation texture stays *linear HDR* the whole time; tone mapping happens only at
the very end, so averaging stays mathematically correct (PLAN §13 M3).

## Bloom — making light glow

Real bright lights bleed a soft halo into their surroundings (look at a streetlamp
in fog). That glow is **bloom**, and MirrorForge adds it as a final touch
(Milestone 8) to make the ember beam and the energized receiver feel genuinely *hot*
(PLAN §0, §5).

It's a three-step GPU process on the finished image (PLAN §5, §9):

1. **Bright-pass + downscale** — find just the *brightest* pixels (the emissive beam
   and lights) and shrink them to quarter resolution.
2. **Blur** — soften that bright layer with two Gaussian blur passes (one horizontal,
   one vertical).
3. **Add back** — additively composite that soft glow over the main image during the
   final blit.

Doing it at quarter resolution keeps it cheap (~1–2 ms), and it's **automatically
turned off in performance mode** (PLAN §5, §9). The tuning goal is that glow comes
*only* from genuinely emissive things — the beam and lights — not a flat wash over
the whole dark scene (PLAN §13 M8).

## Procedural audio — three sounds from pure math

MirrorForge ships **zero audio files**. Instead it generates three sound cues at
runtime with the browser's **Web Audio API**, which lets you build sound from
mathematical oscillators and filters (PLAN §0, §7):

- A low **beam hum**, whose volume rises with the total length of the beam.
- A mechanical **click** each time a mirror snaps to a new angle.
- A rising **win chime** layered under a door rumble when you solve the puzzle.

Two browser realities shape this (PLAN §7): browsers block audio until the user
interacts with the page (the *autoplay policy*), so the audio system initializes
lazily on your first click; and pressing **`M`** mutes everything, with a muted icon
shown in the HUD. Generating sound from math, like generating the scene from
equations, keeps with the project's zero-assets spirit.

## A note on scope discipline

Bloom and exactly three audio cues are *in scope*; a fuller soundscape, extra levels,
refraction, and triangle meshes are firmly *out* (PLAN §0, §16 R12). The plan's rule:
new presentation ideas go to a README "Future work" list, not into the code (PLAN
§18). This is what keeps a "polish" phase from quietly ballooning into a second
project.

---

Next: [Putting It All Together](08-putting-it-together.md) — one complete frame, and
how the CPU and GPU split the labor.
