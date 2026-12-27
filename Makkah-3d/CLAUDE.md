# Masjid al-Haram 3D

The full project guide is imported here:

@AGENTS.md

## Hard rules

- Never overwrite completed zones unless explicitly asked. Keep the four-wing layout, walkability and teleports intact.
- Keep all walkable floor meshes registered with `js/controls.js`.
- Build repeated detail with `THREE.InstancedMesh`. After writing transforms call `finishInstances` (`js/instances.js`), with `frustumCulled = false` for room-spanning batches.
- Keep `shadowMap.autoUpdate = false`, the full draw distance and one shadow-casting light. The target is 60 FPS on a laptop GPU, which has not been measured on real hardware.
- Keep the Step 1 PBR textures, Step 2 PMREM reflections and contact shading, Step 3 macro tint and fittings, and Step 4 presets, bloom tiers and grade.
- Change lighting only through `PRESETS` and `EMISSION` in `js/atmosphere.js`. Only tagged light sources may bloom.
- Keep the expansion halls finished up to every wall: no bare slab, no black bays, and rahals only on carpet.
- Keep the gate doors open and every gate passage walkable.
- Keep both planar mirrors at 512 lines or less, and never use `transmission` or extra lights for realism. Use the light-bounce decals.
- Check for zero console errors before committing.

## Status

- Zones 1–4: complete.
- **Phase 2 (Steps 1–4): complete.** Step 1 PBR surfaces, Step 2 reflections and contact shading, Step 3 macro breakup and micro-details, Step 4 atmosphere, bloom and colour grading.
- **Expansion prayer halls: complete.** Full ceiling, two-storey walls, carpets, inlays and fittings across the whole footprint.
- **v3.0 Hyper-Realism: complete.** Planar marble reflections, hero craftsmanship, baked light bounce, parallax hotel rooms and street-level props.
- **v3.5 Photorealism micro-refinement: complete.** Honed marble reflections, readable Kiswah weave, varied skyline with aerial veil, Mas’a rails and vents, tighter floodlights.
- **v4.0 Gates, piazza and transition zones: sections 1–4 complete.** Named gates with bronze doors, direction boards, banded piazza and pierced gallery railings. The Safa and Marwah bedrock is upgraded, but that part of the brief was cut off.
- **v4.5 Visual polish: complete.** Hexagonal amber lanterns, bronze-screened upper windows, minaret collars, veined cream gallery piers, noise-blended bedrock, clearer guard glass and a Safa sunbeam.
- **v5.0 Mountain basin, doves and lived-in surfaces: complete.** Dark 360° granite ridges with hillside lights, a GPU-animated dove flock (`js/life.js`), shared instanced modules and washed-stone weathering.
- **v5.1 Raised nave in the expansion hall: complete.** Vaulted King Abdullah nave with octagonal skylights, paired piers, five hero chandeliers, galleries and balconies (`js/nave.js`).
- **v5.2 Hall air outlets, skylight wells, light shafts and services: complete.** Louvred column collars, traced octagonal wells with a bronze spider, volumetric shafts with dust, plumbed Zamzam counters and a walked-in floor (`js/nave.js`, `js/halls.js`, `js/life.js`).
- **v5.0 Clock Tower hero overhaul, living night skyline and Cinema Pass (after v5.2): complete.** New crown with green and white dials, media bands, jewel, minarets, crescent and beams (`js/clocktower.js`), six distinct hotels, twinkling stars, crescent moon and a graded lens pass on `V`.
- **v6.0 Kaaba hero rebuild: complete.** True 12.86 × 11.03 × 13.10 m block, sculpted silver bezel with eight stone fragments, recessed gold double doors, parted Sitara, redrawn Kiswah and belt, new Mizab and Shadherwan (`js/kaaba.js`, `js/kiswah.js`).
- **v6.1 Black Stone and Shadherwan rebuild: complete.** Ovoid hammered-silver housing with eight sculpted fragments at 1.12 m, 36 separate marble slabs with ringed pockets and braided cords, stepped base under the door and a low Hijr step (`js/kaaba.js`).
- **v6.2 PBR texture overhaul: complete.** Full anisotropy, larger Sobel relief maps, shuffled stone blocks, shared micro layers for stone, metal and thread, pile carpets and fractured granite (`js/textures.js`).
