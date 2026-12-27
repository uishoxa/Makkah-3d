# Masjid al-Haram 3D

- **Project** — Walkable 3D Masjid al-Haram in Three.js r187. It uses ES modules, 1 unit equals 1 meter, and `THREE.InstancedMesh` supports a 60 FPS laptop GPU target.
- **Layout** — True asymmetric four-wing footprint with the central Mataf ring, southwest King Fahd wing with three terracotta domes, eastern Mas'a gallery with Safa and Marwah octagonal pavilions, and northern King Abdullah wing with blue skylight penthouses and four pedestrian skybridges.

## Modules

- `index.html`, `css/style.css`, and `js/main.js` provide the viewer shell, styles, and scene entry point.
- `js/controls.js` handles surface-aware multi-floor raycast walking, Fly (`F`), and Overview (`C`).
- `js/world.js` builds the courtyard and base world.
- `js/kaaba.js` models the Kaaba, its Kiswah with subtle wind cloth physics, Hijr Ismail, and Maqam Ibrahim. `js/kiswah.js` draws the weave, the embroidery and the chased gold of the door.
- `js/riwaq.js` builds the three-tier inner arcades, coffered ceilings, chandeliers, and Zamzam stations.
- `js/minarets.js` builds the monumental gates and minarets and integrates the detailed expansion prayer halls from `js/halls.js`, which cover the whole outer footprint. `js/nave.js` adds the raised King Abdullah nave to them.
- `js/fittings.js` holds the shared micro-details: Quran shelves, rahals, Zamzam dispensers, crowd stanchions and recessed uplights.
- `js/gates.js` adds the gate name plaques, open bronze doors, engraved panels and facade lighting. `js/wayfinding.js` owns the bundled Arabic font, the inscription helper and the direction-board atlas. `js/piazza.js` lays the banded forecourt and its rails, bollards, site maps and mist.
- `js/basin.js` builds the 360° ring of granite ridges, its own distance air and the hillside lamps. `js/life.js` holds the doves over the Kaaba and the forecourt.
- `js/dials.js` holds the uniforms shared by the scene builders and the lighting presets: window occupancy, spire pulse, aviation blink, aerial veil and valley haze.
- **Zone 2 completed** — `js/masa.js` builds the two-level Mas'a, Safa and Marwah rotundas, stairways, and green-lit jogging section. The controller registers the decks, balconies, landings, and treads. Press `M` to cycle through the gallery views.
- **Zone 3 completed** — `js/skyline.js` builds the Abraj Al Bait podium, recessed granite portal, six hotel wings, clock shaft, four dials on preset time, and jeweled spire (the crown is in `js/clocktower.js`). Use `#portal` for the walking approach and `#tower` or `#clock` for aerial views. The module also builds Jabal Omar and the Makkah mountains.
- **Zone 4 completed** — `js/atmosphere.js` manages Day (`1`), Sunset (`2`) and Night (`3`). It caches one directional shadow map, wide at sunset and covering the Mataf and inner arcades at other times. Only startup and actual lighting changes refresh the map. The cloth and its reflection continue to animate between captures. The HDR chain uses RenderPass, selective UnrealBloomPass, OutputPass with the colour grade, and FXAA. All preset values live in `PRESETS` (see Step 4). Opaque luminous materials encode their contribution in the render target alpha. When renaming or adding luminous assemblies, check `lampType` and keep ordinary marble out of bloom.
- **Quick travel** — Use `4` for Bab al-Kaaba, `5` for Hijr Ismail and Maqam Ibrahim, `6` for the second-floor Riwaq, and `7` for the expansion hall. Repeat `8` for Safa and the green section, or `9` for King Abdulaziz Gate and the Abraj portal. `H` toggles all HUD elements including the overview marker. Grounded presets use the existing floor raycaster.

## Rendering fixes completed

- After writing any batch of instance transforms, call `finishInstances` from `js/instances.js`. It marks the matrix buffer for upload and recomputes the box and sphere. Use the room-spanning option for interior walls, lighting, ceiling ribs and inlays. Only the revolving door batches change instance transforms during animation.
- The Mas’a, Riwaq and expansion halls keep the detailed assemblies in static batches without camera-dependent list compaction, distance cutoffs or interior layer switching. The primary and overview cameras have a 2,500 m far plane. Fog distances are set per preset, and never start closer than 300 m.
- Mas’a lane markings share the paving shader and use pre-wrap derivatives. Keep distinct overlay faces at least 15 mm apart and use polygon offset factor and units of −1 for floor inlays. The nosings are decorative and the tread meshes remain the walkable surfaces.
- The renderer requests the high-performance GPU and caps device pixel ratio at 1.5. Leave both shadow auto-update flags disabled and keep lamp and floodlight shadows off. For regression checks, turn around at `#green`, inspect the upper gallery, and look down the King Abdullah prayer hall. Changing view or reselecting the current lighting mode should not regenerate shadows.

## Phase 2, Step 1 — Procedural PBR surfaces

Implemented for Three.js r187. The measurements, resolutions and anisotropy below describe the Step 1 baseline. The v6.2 section replaces them. Step 2 replaces its static lighting probe at runtime.

- `js/main.js` calls `initTextures(renderer)` before scene construction. `js/textures.js` owns the seeded periodic fields, shared finish cache, texture configuration and wrapped Sobel conversion. `surface(kind)` returns material options. Artwork-driven sets are cached by input texture. Change UV scale with a cloned texture, never by changing a shared repeat. The slab variant shares the paving image sources.
- Use `configure` for sRGB albedo and pass false for linear data. Generated maps use trilinear mipmaps, linear magnification and up to 8× anisotropy. `sobelNormals` takes height samples in canvas row order and reverses the row gradient when flipY is disabled. Keep the normal and color transforms matched.
- Packed linear ORM uses red for local cavity occlusion, green for roughness and blue for metal coverage. Cavity AO uses UV0, separate from any future baked lighting. Complete channels use scalar 1. Dielectrics use scalar metalness 0. The shared brushed finish modulates each metal's nominal roughness. `shareFinishSamples` reuses the roughness fetch in the r187 AO and mixed-metal chunks. Check those chunks after a Three.js upgrade. Keep GLB export in sync with these packed channels.
- Mataf and Mas’a keep their original metre-based grout, paving boundaries and inlays. The filtered joint also controls roughness and recessed bevels. The Mas’a retains its existing analytic lamp and window reflections. Dark trim uses the existing vertex tint to select granite within the same batches. Abraj uses site-scale projection on instanced masonry, panel-varying dielectric glazing and the filtered courtyard probe. The canopy peaks and crescent lack UVs and use scalar PBR finishes.
- The prayer-row motifs supply the carpet data. The jacquard, embroidery and door artwork were redrawn on request in the Kaaba rebuild below and now live in `js/kiswah.js`. Do not redraw their Arabic again unless asked. Preserve the seeded boulder sequence in `js/masa.js` independently of the outcrop texture. The upgraded brass and steel fittings use physical materials and share the reflection probe with the gold.

| Surface | Albedo | Normal | ORM |
| --- | --- | --- | --- |
| Mataf, piazza, Mas’a paving and plain marble | 1536 | 512 | 512 |
| Coursed marble | 1024 | 1024 | 1024 |
| Limestone and granite | 512 | 512 | 512 |
| Safa and Marwah outcrops | 768 | 768 | 768 |
| Silk jacquard | 2048 | 1024 | 1024 |
| Hizam | 4096 × 2048 | 2048 × 1024 | 2048 × 1024 |
| Sitara | 2048 × 4096 | 1024 × 2048 | 1024 × 2048 |
| Lanterns, tablets and corner pieces | 2048 | 1024 | 1024 |
| Chased gold of the door | 2048 | 2048 | 1024 |
| Emerald carpet | 1024 | 512 | 512 |
| Brushed metal | Material tint | — | 256 |

Single figures are square maps, in pixels. Relief uses a 2×2 average before Sobel filtering to limit shimmer. Sharp material boundaries come from the same surface fields. Shader-only joints, trim selection, projection and reflection effects remain specific to the viewer. Blender receives the underlying PBR maps.

### Verification and performance

Compared the original `makkah-3d-final.zip` with Step 1 in headless Chromium using ANGLE SwiftShader. Inspected 16 pairs at 896 × 536 with matching camera transforms and lighting modes, including sunset and night. The Kiswah shows a distinct dark jacquard behind the gold threads, the Mataf and Mas’a show flush veins with duller joints, and the rock faces have finer mineral shading. Emerald row borders remain aligned. The Riwaq, hall, portal, glass and aerial views showed no obvious new discontinuities, inverted relief or intrusive repetition. A still comparison cannot establish shimmer during movement.

- Pixel checks covered wrapped normal orientation in both flip modes, decoded vector lengths, recessed marble joints, the embroidery mask against black fabric, linear ORM channels, dielectric glass, texture filtering and independent repeat transforms. Marble faces measured about 0.13–0.21 roughness and grout 0.68. The prayer carpet measured 0.91–0.96. No viewer console errors, shader warnings or WebGL errors appeared in the render sweep.
- With the clock fixed, 594 mesh records matched the baseline for positions, indices, normals, world transforms, instance matrices, counts and culling flags. The original builders produced different UV buffers on 41 meshes with the updated mapping. All 460 instanced batches and all 17 registered walkable surfaces remain. The HUD toggle, eight destinations on keys 4–9, lighting controls, walking and Mas’a stair ascent passed.
- All four GLB downloads validated with zero errors and imported into Blender with packed images. Full-complex export still emits Three.js’s existing warning when it normalizes a source normal attribute on the export copy. Baked UV unwrapping and lighting remain separate work.

For the paired timings, the animation loop was paused, cloth time fixed and the same scene and composer rendered with a one-pixel synchronous readback. The figures are warm mean frame times and reciprocal FPS, with the stationary mirror reused. Screenshot encoding was excluded.

| View and sample count | Original ms / FPS | Step 1 ms / FPS | Draws, both | Triangles, both |
| --- | ---: | ---: | ---: | ---: |
| Mataf, 2 | 5,285 / 0.189 | 5,749 / 0.174 | 541 | 5,584,364 |
| Green gallery, 3 | 5,663 / 0.177 | 7,085 / 0.141 | 426 | 5,195,424 |

A separate live run at `#green` with the regular animation loop and a 720 × 460 viewport measured 0.259 FPS over five frame intervals (3,864 ms on average) on SwiftShader. All 460 batches had valid bounds. Only the directional light cast shadows and both auto-update flags remained off.

Scene setup before rendering took 4.25 s originally and 5.61 s with Step 1 in this run. At the end of the sweep, Three.js reported 84 and 99 textures respectively, including render targets. Estimated storage for unique images in standard material slots rose from 438 to 506 MiB assuming RGBA8 and full mip chains. This estimate excludes render targets, shader-only images, the HDR probe, driver overhead and CPU copies. Actual GPU memory was unavailable.

The optimized version uses smaller relief maps, shared slab images and single ORM lookups. Software frame time still increased by 9% at the Mataf and 25% in the green gallery. **60 FPS on a laptop GPU remains unverified.** Before adding more maps, profile startup, texture memory, moving views and GPU frame times at the target resolution. Keep the 16.7 ms budget, existing instancing, static shadow refresh and full draw distance. Check cloth and reflective seams in motion on physical hardware.

## Phase 2, Step 2 — Environment reflections, tone mapping and contact shading

**Completed.** The Step 1 procedural maps, geometry, instance buffers, culling options and walkable meshes are unchanged. Step 2 changes the lighting and shading in the viewer. The Step 1 benchmark above is historical.

- `js/atmosphere.js` keeps one `PMREMGenerator` and a separate sky dome. It shares the visible sky shader and sun vector, and adds a simplified arcade and ground below the horizon. `setMode` captures six 256 px faces at startup and once per actual preset change. Bind the new target to `scene.environment`, the existing material families and the Mas’a shader before disposing of the previous target. Keep this work outside the frame and resize paths. The existing planar Mataf mirror remains independent.
- The marble deck intensity is 0.88, the main paving 0.91, the Mas’a window reflection 0.92 and Abraj teal glass 1.02. Embroidery and metallic fittings use 1.20. Matte stone, carpet and the outcrops use 0.31. A reduced diffuse sky contribution accounts for the hemisphere fill while keeping specular highlights. Three.js r187 uses a prefiltered cube texture. Recheck the shader chunks, cube sampling and mip calculation if updating Three.js.
- `js/main.js` enables ACES Filmic and native PCF filtering. Step 4 sets the exposure per preset. The sole 2048² directional shadow map covers a 224 m square around the courtyard in Day and Night, widened to 1000 m at Sunset. The normal bias is 0.048 m or 0.21 m respectively. Both shadow auto-update flags remain off.
- `js/riwaq.js` uses one apron contact atlas generated from the actual support positions and sampled on the elevated decks. The cached PCF shadows replace the previous fixed sun projection on the apron. `js/minarets.js` and `js/skyline.js` anchor stone shading to the local ground and ledge elevations. `js/masa.js` computes falloff around the rectangular piers and both octagonal column rings in the existing paving shader. The hall and Hijr/Maqam masks use polygon offset and refined falloff. The shared `groundStone` shader fades over 0.62 m at floor level and darkens undersides and cornice creases. These effects add no contact geometry, full-screen passes or shadow lights.
- The environment is a preset sky approximation. It does not capture nearby moving objects. Contact shading is analytical or precomputed and is not baked into exported GLBs. Shadows have finite resolution, especially at sunset.

### Step 2 checks

- Chromium with WebGL 2 and SwiftShader produced three distinct probe samples. A test with six mode changes after startup produced seven captures, six target disposals and a stable allocation count during the switching loop. Repeated preset selections and two consecutive frames did not rebake. One directional light supplies shadows.
- Compared the 594 mesh records with Step 1, including all 460 instanced batches. Positions, indices, normals, UVs, world and instance transforms, instance counts and culling flags matched. The 17 registered walkable surfaces, 2500 m far plane and 350–2200 m fog range were preserved.

- All eight quick-travel stops, the HUD toggle, walking and the Mas’a stairs passed. The building modules and lighting setup retain the complete Step 1 texture stack. The 60 FPS laptop target requires hardware validation. The cloud renderer runs in software.

## Phase 2, Step 3 — Macro breakup and architectural micro-details

**Completed.** Steps 1 and 2 and the existing geometry stay in place. The original rows of Zamzam carts in the halls are kept.

- **Macro breakup** — `varyLargeSurfaces(scene)` in `js/textures.js` runs once from `js/main.js`, after `shareFinishSamples`. It chains onto `onBeforeCompile` for materials whose ORM map is named `paving`, `marble`, `limestone` or `granite`, so keep those names. One 256² field is sampled in world space at 173 m and 41 m. The warm/cool drift and faint wear are clamped to ±6% in display space. It changes albedo only and costs two texture fetches. It is not exported to GLB.
- **Shelves, rahals and dispensers** — `js/riwaq.js` places them against the piers on all three levels. `js/halls.js` reuses those batches at columns without carts, and at alternate prayer blocks for the rahals. Shelves and dispensers have colliders and contact shades. Leave the hall aisles and gate routes clear.
- **Stanchions** — `BARRIERS` in `js/kaaba.js` defines a closed ring round Maqam Ibrahim and paired ropes at both Hijr entrances. Posts and ropes collide. Keep the Hijr lanes open and angle the ropes in towards the mouth: ropes that flared outwards trapped a visitor circling the Kaaba.
- **Uplights** — Fixtures stand at the court piers, gate columns, minaret plinths, perimeter wall bays and the Abraj frontage. They use emissive lenses and additive wash panels, with no added lights. `lampType` in `js/atmosphere.js` recognises the lens, and `setMode` hides the washes by Day. Keep the `recessed uplights` batch name and the `Uplight wash` material name.
- Every new batch goes through `finishInstances` with `frustumCulled = false`. Most sit on layer 3, which both player cameras see and the Mataf mirror omits. Do not use that layer for distance hiding.

### Step 3 checks

- In headless Chromium with SwiftShader, 592 of the 594 earlier mesh records were unchanged. The other two are contact-shade batches that gained instances. There are now 629 meshes and 495 instanced batches. All new batches had valid boxes and spheres, uploaded matrices and culling off.
- All 14 checked views kept their camera transforms. Seven hall and gate routes, keyboard walking, both Hijr entrances and three circuits of the Kaaba in each direction were clear. The Maqam ring stops the visitor. No console or shader errors appeared.
- One directional light still casts shadows, auto-update stays off, and reselecting a mode does not refresh the map. The Kaaba, Abraj and Riwaq GLB exports ran. The full-complex export was not rerun.
- The additions cost about 30–40 draw calls and 0.4–0.6 million triangles per view, counting the shadow and mirror passes. **60 FPS on a laptop GPU remains unverified**, because only software rendering was available.

## Phase 2, Step 4 — Atmosphere, bloom hierarchy and colour grading

**Completed. Phase 2 (Steps 1–4) is complete.** Geometry, instance buffers, culling, layouts and teleports are unchanged. The Step 2 fog and exposure figures are historical.

- **Presets** — `PRESETS` in `js/atmosphere.js` holds every value that differs between Day, Sunset and Night. `presetMixer` flattens it once and interpolates into the live uniforms, lights and passes without allocating. Add a new dial to all three presets and to the target list in `createAtmosphere`.
- **Transitions** — `setMode` switches the sun direction, shadow map and PMREM at once and disposes of the old target. Colours, lamps, bloom, grade and exposure ease over 0.35 s in `render(view, dt)`. Tests that render with `dt = 0` must call `setMode(mode, true)` to skip the fade.
- **Sky** — One shader blends zenith, mid-sky and a horizon band, with Henyey–Greenstein halos round the sun or moon. The PMREM probe reuses its uniforms. City glow points at the Abraj. The 1,900 stars are one static `Points` draw above the horizon and fade in that glow. Night sky and fog colours are lifted in linear light so that the requested hex values survive the ACES toe.
- **Light** — The Day sun keeps its 38° elevation because the baked roof, street and piazza shadows depend on it. `roomLight` adds warm ambient light inside the existing hall, Riwaq and Mas’a materials. The shared piazza slab uses a plan of the roof as a mask. It adds no light objects. `skyShare` scales the diffuse sky per preset.
- **Bloom** — `lampType` tags true sources and `EMISSION` gives their peak radiance and bloom weight. The peak luminance tiers are floodlights, Abraj crescent, crown and green tubes (3–11), then dials, calligraphy, minaret rings, crescents and uplights (1.8–2.2), then chandeliers (1.5). The Maqam gold and Kiswah belt get a faint edge light. The silk gets none.

| Preset | Exposure | Bloom threshold / strength / radius | Fog near / far | Sun / sky fill |
| --- | ---: | ---: | ---: | ---: |
| Day | 0.96 | 1.35 / 0.16 / 0.35 | 380 / 2400 | 2.9 / 0.75 |
| Sunset | 1.04 | 1.15 / 0.30 / 0.48 | 300 / 2100 | 2.6 / 0.55 |
| Night | 1.16 | 1.02 / 0.48 / 0.60 | 420 / 2500 | 0.48 / 0.35 |

- **Grade** — Moved to the Cinema Pass by the Clock Tower overhaul below. The vignette, S-curve and shadow/highlight balance used to run inside `OutputPass`, before tone mapping. A half-step dither hides banding.
- **Shader hooks** — The wind cloth calls its base material's `onBeforeCompile`, so a wrapped hook can run twice on one shader. Guard any new uniform declaration, as `environmentBaker` does.

### Step 4 checks

- In headless Chromium with SwiftShader, all 629 mesh records and 14 view transforms matched Step 3. All 495 instanced batches kept valid bounds. Walking, hall routes, Hijr, Maqam and tawaf collision passed, and the Kaaba, Abraj and Riwaq GLB exports ran. No console or shader errors appeared.
- Twelve further mode changes left texture, geometry and program counts unchanged. Shadow auto-update stayed off, one directional light casts shadows, and an interrupted fade settled on the right preset. At a device ratio of 2 the renderer clamped to 1.5 and the composer and bloom sizes matched the drawing buffer.
- In Day, no Mataf pixel entered the bloom pass.
- The stars add one draw call at Night. Shader programs rose from 120 to 134. Paired software frame times changed by about +4% at the Mataf and −4% in the hall. **60 FPS on a laptop GPU remains unverified**, and so does the hitch from the shadow and PMREM rebuild when a preset changes.

## Expansion prayer halls — completed interior

**Completed.** `js/halls.js` now finishes every bay under the outer roof, from the perimeter to the outer face of the Riwaq. The Mas’a strip beyond 140 m east keeps its own module.

- **Footprint** — `footprint` is the roof outline without the Mas’a strip, and `riwaq.roofEdge` is its hole. `wing(p)` names the hall a point belongs to and sets which way its rows face. Columns, arches, coffers and fixtures fill the whole footprint. Columns on the steps to the court stand on longer footings.
- **Walls** — `wallBay` builds two storeys: a deep arch with a brass mashrabiya or a bronze doorway, and a `mezzanine` with three arched openings and a railing. `courtWall` lines the back of the Riwaq from `riwaq.rearBays` without editing the Riwaq’s batches. `gateLining` covers the gates and the four skybridge mouths. `wallCorners` wraps facade ends that project into the hall. The corridor and gallery views are painted on flat plates behind real reveals.
- **Floor** — Carpet blocks are 15.84 × 14.3 m, with shallow rows along the nave and cross-aisles. Rahals stand on the front carpet border and shelves stand against columns or walls. Keep both off bare walkways. Inlays and brass vents sit 8–9 mm above the slab with polygon offset. The polished sheen film uses the terrace edge as its hole.
- **Light** — `hallFill` in `PRESETS` sets the ambient colour under the hall roof. `roomLight` removes direct sun and moon there, since the halls lie outside the courtyard shadow square. The material name `Recessed gallery light` is tagged `cove`. Keep it.
- **References** — Photographs `refs/08a`–`08g` set the look. Saudipedia records marble-clad columns with floor air-conditioning vents, mashrabiyas, lanterns and chandeliers in the second Saudi expansion. Archnet describes brass mashrabiya framed by carved white marble. No published drawing was found for the wall bays, so their dimensions are estimates.

### Hall checks

- In headless Chromium with SwiftShader, every mesh outside the halls matched Step 4 except the passage posts, roof ribs and gate uplights that this work replaces. All 14 view transforms matched. There are 670 meshes and 536 instanced batches, all with valid bounds and uploaded matrices. All hall batches have culling off.
- The seven earlier routes, four new naves and four bridge mouths were clear. All 348 rahals stand on carpet. All GLB exports used in the checks ran, including the full complex at about 140 MB, with only the known normal-attribute warning. No viewer console errors appeared.
- Hall views rose from 5.4 to 6.9 million triangles and from 442 to 483 draw calls. The Mataf rose from 6.1 to 7.6 million, because the halls are never culled. Software frame times rose by about 12% at the Mataf and 13–58% in the hall over three frames each. **60 FPS on a laptop GPU remains unverified.**

## v3.0 — Hyper-Realism

**Completed.** Layouts, teleports, collisions, the presets and the single cached shadow map are unchanged.

- **Mataf reflection** — The existing `Reflector` target is now half resolution, at most 512 lines high. `js/world.js` blends it by Fresnel angle and marble roughness. Soft lanes in the roughness between about 8 and 35 m from the Kaaba stand for tawaf wear, and the outer corners are drier. The shader reads the interpolated vertex normal for the Fresnel term, not the relief map.
- **Mas’a reflection** — `galleryMirror` in `js/masa.js` drives one `Reflector` by hand from `atmosphere.mirrors`. It follows the visitor between the two gallery levels, renders layer 5 only, runs only while the camera is inside, and is reused while nothing has changed. Its paving meshes must be hidden during the pass, because they sample the target. Outside, the old analytic reflections remain. All lights have layer 5 enabled, so both passes share the same shader programs.
- **Kaaba precinct** — `js/kaaba.js` has bevelled Shadherwan blocks with rings in brass sockets, a lacquered silver surround with cords, beads and rivets, silk sheen, raised gold bands, the flanged Mizab with its tongue, and gilt fillets on the Hijr. The Maqam shows a stone with two lined footprints. Its glass blends by Fresnel. Do not use `transmission`: Three.js would render the whole site again.
- **Light bounce** — `bounceFinishes` in `js/fittings.js` supplies additive floor, ceiling and wall decals. `bounce` and `bounceTint` in `PRESETS` drive every material whose name starts with `Light bounce`. They add no lights.
- **Skyline** — `litGlass` in `js/skyline.js` traces one box per window for the hotels and fades small windows to their mean colour. City blocks use a flat version. `windows` in `PRESETS` sets the occupancy. The Abraj crescent pulses at Sunset and Night, and stays still under reduced motion. Three haze rings at 640, 1010 and 1460 m share the fog colour.
- **Props** — Bilingual sign stands flank the open passages, and cooler stacks stand at rear Riwaq piers. The halls gain linear floor diffusers and gilded wall medallions. Recessed step lights mark the terrace and Mas’a stairs. Planters, bollards, tactile strips and expansion joints frame King Abdulaziz Gate. Ground props have colliders.

### v3.0 checks

- In headless Chromium with SwiftShader, all 14 view transforms matched the previous version. There are 727 mesh records and 580 instanced batches, all with valid bounds and uploaded matrices. The hall routes, both Hijr entrances, tawaf and the Maqam ring were clear. No viewer console errors appeared while switching all three presets at keys 4, 5, 7, 8 and 9.
- Six further preset changes left texture, geometry and program counts unchanged. One light casts shadows and auto-update is off. The new per-frame code allocates nothing. Three.js itself still allocates about 50–200 KB per frame, the same range as before.
- Paired software frame times rose by about 1–4% at the Mataf, 5% in the hall, 3% at the tower view and 22% in the Mas’a, where the mirror draws the gallery a second time while the camera moves. **60 FPS on a GTX 1650 remains unverified.** If the Mas’a is too slow, lower its mirror height first.
- The Kaaba GLB grew from 48.6 to 53.6 MB and now emits the known normal-attribute warning. The full-complex export ran at about 146 MB.

## v3.5 — Photorealism micro-refinement

**Completed.** Layouts, teleports, walkable floors, presets and the single cached shadow map are unchanged.

- **Honed marble** — Both reflective floors gate the mirror by Fresnel angle, roughness, the calcite veins in the albedo and the joints. Grout and expansion joints use roughness 0.68 and lose nearly all of the image. The blur grows as the view turns down. At a low angle the measured contrast of the Kaaba’s reflection fell by about 25% in Day. The Mataf adds a faint warm and cool ring tint.
- **Kiswah** — The silk tint is `#34343c`. The weave map averages 0.18 on its ground, so the result is a ground albedo of `#121216` with a jacquard about four times lighter. Setting the material colour itself to `#121216` would crush it again. Sheen is 0.85, sheen roughness 0.55 and sheen colour `#2c303a`. A faint emissive copy of the weave keeps shaded faces out of the ACES toe.
- **Skyline** — `towerCrown` in `js/skyline.js` adds setbacks, parapets, plant rooms, tanks and masts. It draws from its own random generator, so no existing block moved. City windows now vary by block, storey and room, with dark floors and lit bands. `aerialVeil` thins contrast from about 190 m on Jabal Omar and the valley only. The mosque and the Abraj keep full contrast. Red aviation lights follow `dials.blink`. Keep their radiance low, or ACES turns them orange.
- **Mas’a** — Lane dividers stand on the centre line in 6 m lengths with 3 m gaps. Handrails run along the window bays, with flush linear vents behind the inlay. All rails have colliders. The pier contact shade is stronger at the plinth and also dims the mirror.
- **Floodlights** — Each head has six lenses in a dark reflector under a visor, with a lower bloom weight.

### v3.5 checks

- In headless Chromium with SwiftShader, all 14 view transforms matched v3.0. The only earlier batches that changed are the floodlight masts and the Jabal Omar and city stone. There are 748 mesh records and 601 instanced batches, all with valid bounds. Both sa’i lanes, the divider gaps, the upper gallery, the hall routes, the Hijr, tawaf and the Maqam ring were clear. No viewer console errors appeared at keys 4, 5, 7, 8 and 9 in all three modes.
- Six further preset changes left texture, geometry and program counts unchanged. One light casts shadows and auto-update is off.
- Paired software frame times were within about 10% of v3.0 at the Mataf, the hall and the Mas’a, which is inside the noise of this machine. The aerial tower view rose from 718 to 930 ms in one run. **60 FPS on a laptop GPU remains unverified.**

## v4.0 — Monumental gates, piazza and transition zones

**Sections 1–4 complete. Section 5, the Safa and Marwah bedrock, follows the part of the brief that arrived: it was cut off in the middle of the crevice and ridge colours.** Layouts, teleports, presets, walkable floors and the single cached shadow map are unchanged. The brief also names `js/life.js`, a drone mode (`O`) and audio (`U`). None of these exists in this repository.

- **Lettering** — Amiri Bold (OFL, `vendor/fonts`) is loaded by a top-level `await` in `js/wayfinding.js` before any new canvas is painted. It is a classical Naskh. No freely licensed Thuluth was found, so `inscribe` gives it taller proportions. If the font fails to load, a system face is used.
- **Gates** — All five gates share one plaque atlas, with a coverage plate for relief, gilding and polish. The door leaves stand open at 72° against the jambs and leave 5.4 m clear. Keep that opening: the passages are walking routes. Leaves rotate rather than mirror, because an instanced mirror would flip its faces. Exit boards hang under the centre soffits.
- **Direction boards** — One atlas row per direction and quarter of the ring. Clockwise walkers have the Kaaba on their right. Boards hang at least 3.8 m above the floor. The material name `Illuminated direction board` selects the `sign` lamp type.
- **Piazza** — `paving` cuts all bands into one non-overlapping sheet 7 mm above the slab, clipped to `openPavement`. Do not add another inlay across it. Rails, bollards and maps register circles in `poles`. Lantern pools are the shared `Light bounce` decals. The mist is one `Points` draw over the planters, drawn only by Day through `dials.mist`, and still under reduced motion.
- **Upper gallery** — `balustrade` has a bevelled capstone and a pierced bronze screen in place of the glass. Its height and collider are unchanged. `kerbAccents` holds the two emissive lines (`Gallery ledge light`, lamp type `trace`) and the contact strip. Start any new `THREE.Shape` with `moveTo`, or the outline includes the origin.
- **Bedrock** — The seeded sequence still places every boulder: `boulder` consumes the draws of the original mesh before it builds the finer one. Displacement adds ridged octaves, bedding terraces and fissures, and the vertex colours darken the hollows.

### v4.0 checks

- In headless Chromium with SwiftShader, all 14 view transforms matched v3.5. The only earlier batches that changed are the balustrade, the two outcrops, the piazza inlays and the piazza lanterns, which gained poles. There are 806 mesh records and 652 instanced batches, all with valid bounds and uploaded matrices. New batches have culling off.
- All gate passages, the forecourt axis, the hall naves, the bridges, both sa’i lanes, the Hijr, tawaf and the Maqam ring were clear, and the door leaves and rails stop the visitor. In front of the two side doors of King Abdulaziz Gate the v3.0 bollards still stand on the straight line.
- Six further preset changes left texture, geometry and program counts unchanged. One light casts shadows, auto-update is off and reselecting a mode does not refresh the map. All exports ran. The full complex grew from 146 to 171 MB, with only the known normal-attribute warning.
- Views gain about 60–95 draw calls and 0.3–0.5 million triangles. Paired software frame times were within the noise of this machine in most views, and about 20% higher in the hall. **60 FPS on a laptop GPU remains unverified.**

## v4.5 — Visual polish pass

**Completed.** Layouts, teleports, walkable floors, colliders and the single cached shadow map are unchanged. `js/life.js` still does not exist here, and the Safa dome had no sunbeam or dust before this pass, so both are new in `js/masa.js`.

- **Street lanterns** — `hexLantern` in `js/skyline.js` builds a tapered six-sided cage with ribs, a stepped cap and amber panes. The material name `Amber lantern glass` selects the `amber` lamp type, whose glow follows the painted pane instead of a flat colour.
- **Upper windows** — `screenedLancet` in `js/minarets.js` stands a bronze lattice in front of a painted dim room, with a moulded reveal between them. It serves the gates and the wings.
- **Minaret bases** — A stepped collar rings the drum above the merlons. `Tower crease shade` decals darken the lines under the cornices and above the wing parapets.
- **Upper gallery** — The arch soffits, the gallery side of the piers and the balcony capstone use veined cream marble (`cream` in `js/riwaq.js`) with thin gold trim.
- **Hijr** — The analytic contact mask adds a tight line along the outer curve only.
- **Bedrock** — `solidNoise` colours the boulders in shared site coordinates, so the tone runs on between them. Much of the old brown and grey split came from the guard glass tinting the lower half. `guardGlass` is now nearly clear face-on, with a teal Fresnel edge. The guard uses its own `steel` finish at metalness 0.9 and roughness 0.22.
- **Sunbeam** — `sunShaft` adds one cone and one `Points` draw under the Safa oculus, driven by `shaft` in `PRESETS` (Day 0.62, Sunset 0.80, Night 0). Its blending keeps the bloom weight in the target alpha. The dust is still under reduced motion.

### v4.5 checks

- In headless Chromium with SwiftShader, all 14 view transforms matched v4.0. There are 822 mesh records and 667 instanced batches, all with valid bounds. The gate passages, forecourt, hall routes, both sa’i lanes, the Hijr, tawaf and the Maqam ring gave the same results as v4.0.
- Six further preset changes left texture, geometry and program counts unchanged. One light casts shadows and auto-update is off. No viewer console errors appeared. All exports ran, the full complex at 171 MB.
- Views gain about 20–40 draw calls and 0.1–0.4 million triangles. **60 FPS on a laptop GPU remains unverified.**

## v5.0 — Mountain basin, doves and lived-in surfaces

**Completed.** The mosque layout, teleports, walkable floors, colliders and the single cached shadow map are unchanged. `js/life.js` now exists. The `O` drone mode and `U` audio still do not.

- **Basin** — `basinRelief` in `js/basin.js` replaces the terrain from 700 m outwards. It sums two crests: near hills at about 1.13 km and a rear range at about 1.83 km. `NEAR` and `FAR` place Abu Qubays, Khandama, Ajyad, Quaiqian, al-Nour and Thawr on their real bearings. Distances are compressed and heights exaggerated. Ridged noise, run-off gullies and dipping benches shape the slopes. `clear` keeps the Abraj and Jabal Omar sites level. City blocks beyond 700 m sit on the new ground, so many of them moved.
- **Rock colour** — Vertex colours come from the form: charcoal in hollows and on cliffs, umber faces, ochre crests and talus fans. The shader projects the rock texture on three axes. Its tone is deliberately dark.
- **Distance air** — `ridgeAir` in `PRESETS` is the start and scale of the air, in metres. The ridges fade towards the live sky gradient, shared through `dials`, and are gone by 2430 m, inside the far plane. The same term dims the city in `aerialVeil`. `ownAir` in a material's `userData` keeps the veil off it. Only the 640 m ring from `addHaze` remains.
- **Hillside lamps** — One `Points` draw of switchback lanes and house clusters below 150 m, driven by `hillside` (Day 0, Sunset 0.30, Night 1).
- **Doves** — 202 birds in one `InstancedMesh`. The vertex shader computes orbit, bank from v²/(g·r), bobbing, speed drift and 5.6–7.3 Hz flapping in bursts, all from `dials.time`. Under reduced motion they hang still. Court rings stay between 18 and 42 m and inside 42.2 m of the Kaaba, short of the floodlight masts at 46.7 m. A second party of 30 turns 18–28 m up in front of King Abdulaziz Gate, inside the view from key `9`. Rays through both volumes met no solid mesh. Birds are drawn about 1.5 times life size to read from the ground. Recheck those clearances before changing a tier.
- **Weathering** — `varyLargeSurfaces(scene, zones)` takes `[group, floor levels, soiling, outdoors]`. Standing faces get a dust film over 0.6–1.2 m above each level, which tans pale stone and greys dark granite. Outdoor walls add faint run-off lines. Floors get smoother worn paths and patches of renewed slabs. Interiors are cleaner than the street because the Haram is washed constantly. Lying surfaces only change in tone by a few per cent.
- **Modular kits** — `shareModules` in `js/instances.js` runs last in `js/main.js`. It shares equal geometry between assemblies, joins batches of the same module under one parent, and instances loose copies inside the groups named there. Walkable floors are excluded. Batches with dynamic matrices and meshes with `userData` are left alone. Code that looks up a mesh by name must run before it.
- **Research** — Rock types, summit bearings, dove behaviour and bank angles come from published sources. No survey of soiling on the Haram was found, so the weathering strengths are estimates.

### v5.0 checks

- In headless Chromium with SwiftShader, all 14 view transforms matched v4.5. There are 788 mesh records, down from 822, and 671 instanced batches with valid bounds. The only batches that changed are the merged modules, the terrain, the city blocks on it, two removed haze rings and the doves.
- The gate passages, forecourt, hall routes, both sa’i lanes, the Hijr, tawaf and the Maqam ring gave the same results as v4.5.
- Six further preset changes left texture, geometry and program counts unchanged. One light casts shadows, auto-update is off and the far plane is 2500 m. All exports ran, the full complex at 167 MB. The doves are not exported.
- Paired software timings at Night, three frames each, v4.5 then v5.0. Startup rose from about 5.3 to 6.0 s in one run. **60 FPS on a laptop GPU remains unverified.**

| View | Frame ms | Draw calls | Million triangles |
| --- | ---: | ---: | ---: |
| Mataf | 1736 / 1883 | 1145 / 1089 | 11.46 / 11.77 |
| Second-floor Riwaq | 1910 / 2003 | 1155 / 1099 | 11.52 / 11.82 |
| King Abdulaziz Gate | 1750 / 1846 | 1152 / 1096 | 11.83 / 12.13 |
| Clock Tower | 1014 / 1098 | 713 / 700 | 8.11 / 8.35 |

## v5.1 — Raised central nave

**Completed.** The hall footprint, teleports, collisions on existing routes, walkable floors and the single cached shadow map are unchanged. The roof terraces and the outside of the building did not move.

- **Vault** — `js/nave.js` covers ten 18 m bays, from 180 to 360 m along the north axis. `NAVE` holds the extent. The crown is at 22 m and the side bays stay at 17.1 m. It stands in the hollow storey under the first King Abdullah terrace, whose slab starts 23.3 m above the hall floor. `slab` cuts the opening in the `Outer passage roof`, and `naveHole` cuts the same one in the hall ceiling plate. `roof.userData.covered` keeps that area inside `roofPlan`, or the nave floor would lose its room light.
- **Skylights** — One octagonal skylight per bay. They are lit panels, because the terraces lie above them. The material name `Nave skylight` selects the `oculus` lamp type.
- **Piers and chandeliers** — Paired shafts replace the slender columns at 18 m east and west of the axis. Arches next to them are shortened to start at the pier face. Five three-tier chandeliers, about 12 m across, hang in every other bay and replace ten smaller fittings.
- **Galleries** — An open gallery runs behind the piers on both sides, with its deck at 7.4 m. Every perimeter wall bay has a 1.5 m balcony at 10 m. None of them is walkable, because no stairs reach them. The decks along the nave have colliders for flying visitors.
- **Floor** — The clear marble spine is 22.2 m wide instead of 19.2 m. Two inlaid lines lead to the far arch and stop at the medallions. The carpet blocks beside the nave are 14.08 m wide, to clear the pier plinths.
- **Focal arches** — A great arch with a lit lunette closes each end of the vault. The far one frames the three doors of Al-Fath gate. Looking back, the near one frames the Kaaba.

### v5.1 checks

- In headless Chromium with SwiftShader, all 14 view transforms matched v5.0. There are 833 mesh records and 716 instanced batches, all with valid bounds and uploaded matrices. Only the hall batches, the roof slab with its opening and the roof shadow overlay changed.
- The nave axis, both edges of the spine, both side aisles, the three cross-aisles, every gate passage, both sa’i lanes, the Hijr, tawaf and the Maqam ring were clear. The new piers and arch jambs stop the visitor. All 348 rahals stand on carpet, and the hall still has 286 carpet blocks.
- Six further preset changes left texture, geometry and program counts unchanged. One light casts shadows, auto-update is off and the far plane is 2500 m. All exports ran, the full complex at 169 MB, with only the known normal-attribute warning.
- Paired software timings at Night, three frames each, v5.0 then v5.1: hall 1095 / 1129 ms with 601 / 646 draw calls, and Mataf 1985 / 1867 ms with 1089 / 1134 draw calls. The time differences are within the noise of this machine. **60 FPS on a laptop GPU remains unverified.**
- Key `7` still looked 36° up here, so it showed no floor. v5.2 tilts it down.

## v5.2 — Hall air outlets, skylight wells, light shafts and services

**Completed.** The hall layout, walkable floors, column positions, carpets and the single cached shadow map are unchanged. Only teleport `7` was tilted. The new parts are instanced, apart from one `Points` draw for the dust, and add no lights.

- **Air outlets** — `airCollar` in `js/halls.js` sinks a louvred bronze band 30 mm into the shaft between two brass lips. It is 0.72 m high from 2.0 m on the side columns and 0.88 m high from 2.15 m on the nave shafts. Tall pierced grilles stand between and outside the paired shafts. `surface('louvre')` and `surface('pierced')` in `js/textures.js` hold the matching albedo, relief and ORM maps.
- **Bases** — `skirting` and the octagonal lip lap the granite with bevelled marble. `contactMap` paints a tight dark line that follows each footprint.
- **Skylight wells** — The stepped rim hangs 1 m below the crown. Real walls stop at 22.86 m, under the storey slab. Above that, `skylightWell` in `js/nave.js` traces the coffered shaft and its glazing up to 26.6 m in the pane shader. Keep the material name `Nave skylight`. A bronze spider crosses each well and carries the chandelier rods. Steel tracks with roller carriages run beside the openings. The leaves do not move.
- **Light shafts** — `skylightAir` in `js/life.js` draws ten closed drums from their inner side and sums four jittered steps along each view ray. It also adds the floor patches and 1,500 dust motes in one `Points` draw. `beam` and `beamTint` in `PRESETS` drive the shafts and the glass: pale gold by Day, amber at Sunset, blue at Night. Everything holds still under reduced motion.
- **Chandeliers** — Pierced, lit bands sit between slim flanges, with 24, 16 and 8 glass globes on the three rings. `globe` and `filigree` are new lamp types. The outer rods run unbroken to the spider. Each fitting has a second, tighter floor pool, and `Zone 1 • hero vault glow` lights the coffers above it.
- **Services** — `js/fittings.js` adds `zamzamCounter`, `serviceCabinet` and `exitMarker`. There are 28 plumbed counters, which replace pairs of dispensers at the outer walls, 55 walnut cabinets beside the doorway bays and four in the focal arches, and a recessed wall washer in every perimeter bay. Two exit markers stand on the far arch, which leads out through Al-Fath gate.
- **Floor** — `walkedAvenue` in `js/textures.js` varies the slab roughness along the nave: smoother in a wandering path down the middle, rougher at the margins and joints. `footfall` holds the path curve, and `marbleSheen` uses it too. The film breaks at the slab joints, and its reflections keep a minimum blur along the nave.
- **Teleport `7`** — On request, `hall` in `js/controls.js` now looks 14° up the nave instead of 36°. The standing point is unchanged. One frame holds the skylight, the first chandelier, the piers with their air outlets, the far arch and the marble spine. The Zamzam counters stand at the outer walls, out of this view.
- **References** — Published accounts (Archnet, Mosques of the World, Al-Eqtisadiah) place the cooling outlets at the column bases. None gives a size or describes a collar on the shaft, so those proportions are estimates. The tall grilles, the thin gold rings with an emerald star band, the straight rods and the marble counters with gooseneck taps follow photographs `refs/08a`–`08f`. The real expansion's glazed domes are rectangular (28.5 × 17 m, movable), so the octagon stays a design choice. No source was found for the cabinets, exit signs or hall inlays.

### v5.2 checks

- In headless Chromium with SwiftShader, all 14 view transforms matched v5.1 before teleport `7` was tilted. After that, only `hall` differs, with the same standing point, and Day, Sunset and Night rendered without console errors. There are 872 mesh records and 755 instanced batches, all with valid bounds and uploaded matrices. Only hall batches changed.
- The earlier comparison script followed animated travel and stored one transform for every stop, so the view-transform results it gave for v4.0 to v5.1 proved nothing. It now uses reduced motion and requires 14 distinct transforms. Repeated on Phase 2 Step 4, the expansion halls and v3.0 to v5.1, every version gave the same 14 transforms.
- The nave routes, side aisles, cross-aisles, every gate passage, both sa’i lanes, the Hijr, tawaf and the Maqam ring gave the same results as v5.1. All 348 rahals stand on carpet, and the hall still has 286 carpet blocks.
- Six further preset changes left texture, geometry and program counts unchanged. One light casts shadows, auto-update is off and the far plane is 2500 m. All exports ran, the full complex at 172 MB, with only the known normal-attribute warning. The light shafts, patches and dust are not exported.
- Teleports `4`, `6` and `7` ran in the live loop in all three modes without console errors.
- Views gain about 40 draw calls and 0.3 million triangles. Software timings on this machine drift by up to 40%, so both versions were rendered in alternating frames at Night. The hall took 4% longer over 11 pairs (median 1150 and 1212 ms). The Mataf showed no measurable slowdown over 9 pairs. Use alternating frames for future comparisons. **60 FPS on a laptop GPU remains unverified.**

## v5.0 — Clock Tower hero overhaul, living night skyline and Cinema Pass

**Completed.** This follows v5.2. The brief calls it v5.0, so the number appears twice. Mosque layout, teleports, walkable floors and the single cached shadow map are unchanged.

- **Crown** — `js/clocktower.js` builds everything above the arcade at 393 m: two media tiers, balcony, clock house, dials, calligraphy pediments, prayer lights, corner minarets, jewel, spire and crescent. `FACES` gives bezels 43 m across to the north and south and 37 m to the east and west, in mosaic squares 45.5 m high. `extend` chains crown-space shading onto a material, and its `glow` chunk declares the radiance named in `EMISSION`. Keep the material names: `CROWN` in `js/atmosphere.js` selects the lamp types by them.
- **Dials** — White mosaic with black figures by Day, green with white figures at Night, from two canvases. The hands are 17.3 and 22.9 m long overall and stand 1 to 2 m off the glass. `clock` in `PRESETS` sets the hour (12:11, 18:37, 0:10), then it runs on. The dial shader draws the hands' shadow from `dials.hands` and `dials.sun`.
- **Prayer lights** — A 0.23 m grid of white and green diodes over the pediments and round the drum, breathing through `dials.prayer`. The count of 21,000 is the published one, not a count of this grid.
- **Jewel and crescent** — The jewel is a cut solid of 72 facets with 16 panes each, in `MeshPhysicalMaterial` without transmission. The crescent is 23 m high and its tips reach 601 m. One glint runs along it with the bearing of the eye.
- **Sky beams** — `skyBeams` draws 16 additive cones in one batch, through `skyBeam` in `PRESETS`, and keeps the bloom weight in the target alpha.
- **Six hotels** — `hotels` keeps the six positions and uses published heights: Zamzam 279 m, Hajar 276 m, Qibla and Maqam Ibrahim 232 m, Safa and Marwah 220 m. Setbacks, arched parapets, penthouses and two helipads (`Helipad marking`) tell them apart. `hotelBlock` lets the rooms in blocks.
- **Ridges** — `basinRelief` adds upright ribs and scree fans. The rock shader draws strata down steep faces only. A thin inversion layer lies between the ranges, and a ring road follows the foot of the hills.
- **Cinema Pass** — `cinemaPass` in `js/atmosphere.js` is a `ShaderPass` before `OutputPass` in linear HDR light: `lift`, `gamma`, `gain`, `saturation`, `curve`, `vignette`, and a fringe of 0.0004 of the screen in the corners only. `V` turns it off and on, because `C` is the overview. The dither stays in `OutputPass`: it only works after tone mapping. Bloom is now 1.40 / 0.15 / 0.35 by Day, 1.18 / 0.29 / 0.48 at Sunset and 1.04 / 0.46 / 0.57 at Night.
- **Sky and doves** — Stars twinkle through `dials.time`. A crescent replaces the round moon at the same bearing, at least 67° from the tower. A party of 36 doves flies 50–62 m over the Kaaba, and 18 more over the forecourt.
- **References** — SL Rasch gives the face sizes, the hands of 23 and 17 m, the mosaic and the crescent. Sotheby's Realty describes white faces by day and green at night. Project photograph `refs/06c` shows a lit green band under the clock. No source was found for two media tiers, loudspeakers inside the corner minarets, which hotel stands where, or their crown details. Those are designs. The real beams are lit on special occasions only.

### Clock Tower checks

- In headless Chromium with SwiftShader, all 14 view transforms matched the previous version. There are 919 mesh records and 818 instanced batches, all with valid bounds and uploaded matrices.
- The gate passages, forecourt, hall routes, both sa’i lanes, the Hijr, tawaf and the Maqam ring gave the same results as before. Teleports `4`, `6`, `7`, `8` and `9` rendered in all three modes without console errors.
- Six further preset changes left 140 textures, 746 geometries and 198 programs. One light casts shadows, auto-update is off and the far plane is 2500 m. `V` removes the grade and restores the same frame.
- The high dove parties meet no solid part of the mosque: only the bounding boxes of the terrain and of the merged gate plaques overlap them.
- All exports ran, the full complex at 186 MB. The sky beams are not exported.
- Views gain about 110–130 draw calls and 0.35 million triangles, counting the shadow and mirror passes. In 8 alternating frame pairs at Night the Mataf took 4% longer (1814 and 1884 ms) and the tower view 9% (1138 and 1230 ms). **60 FPS on a laptop GPU remains unverified.**

## v6.0 — Kaaba hero rebuild

**Completed.** The Kaaba and its artwork were rebuilt on request. The Maqam, the Hijr wall, teleports, presets and the single cached shadow map are unchanged. The Hijr and its rope barriers moved 0.41 m outwards with the longer wall, so the walking lane keeps its width.

- **Size** — `KAABA` is 12.86 × 11.03 × 13.10 m. In the local frame the door faces −Z, the Black Stone is at (+X, −Z) and the Hijr faces −X. `drape` turns the cloth round each corner on a 75 mm radius. Pieces that wrap a corner are drawn half on each wall and meet on its bisector.
- **Shadherwan** (replaced in v6.1 below) — 56 separate slabs, .50 m high, on a low course. Each has rolled arrises, a dished seat, a brass ring and a lashing up to the hem. The contact mask has a tighter line at the foot.
- **Black Stone** (replaced in v6.1 below) — `buildStone` centres it at 1.10 m. Its silver is swept over a corner section that is sharp at the rim and broad in the middle, so it grows out of the arris. The parts are a hammered rim, a cove, a burnished body with 22 nails, a bevelled lip and a cavity. The eight fragments and their dark paste are one height field with vertex colours. `surface('hammered')` and `surface('relic')` hold the finishes.
- **Door** — `DOOR` holds 3.18 × 1.71 m, a sill at 2.22 m and a recess .50 m deep. `moulding` sweeps stepped, mitred frames. `PANELS` in `js/kiswah.js` places every panel for both the drawing and the geometry, so change it there only. Fifteen roundels stand on the splay. `chased` in `js/textures.js` turns one grey height drawing into colour, relief and ORM maps.
- **Sitara** — `buildCurtain` parts it in a V over the door. The width lost at the opening goes into deeper pleats, and the wind is pinned at the rail.
- **Kiswah** — Silk tint `#32323b` over a weave ground of 0.18 gives an albedo near `#111115`. Sheen is .9, sheen roughness .55 and sheen colour `#2c303a`. The belt is .95 m high with eight verse panels, used twice round the building. Lanterns, tablets, corner Surah al-Ikhlas squares, five “Allahu Akbar” drops over the stone and one vine band at the Yemeni corner hang below it. Keep the `Hizam • ` prefix on the material names: it selects the `belt` lamp type.
- **Mizab** — 1.95 m clear of the wall, .26 m wide, with .23 m cheeks, an inscribed strip, four struts, a lip that rolls into a hanging tongue, and a pierced apron on the cloth.
- **References** — The web pages themselves could not be opened from the build machine, so published figures come from search extracts, and the look from `refs/02`, `02b`, `02c`, `03a` and `03c`. Sources disagree on the height of the building and on the door (3.18 × 1.71 m or 3.1 × 1.9 m). One source measures the 2.22 m from the Shadherwan, not the floor. The stone height follows the usual 1.10 m, though 1.5 m is also published. One source counts 55 rings with none on the Hijr side, while the model repeats them on all four walls. Bezel size, fragment layout, door panel sizes and corner pieces are estimates. The verses suit the House and the pilgrimage but do not copy one dated cloth. The lettering is Amiri Naskh, not true Thuluth.

### Kaaba checks

- In headless Chromium with SwiftShader, all 14 view transforms matched the previous version. There are 935 mesh records and 810 instanced batches, all with valid bounds and uploaded matrices, and no invalid vertices in the precinct.
- The Hijr lane, tawaf, the Maqam ring, hall routes, gate passages and both sa’i lanes were clear, and the Shadherwan stops the visitor. Close-ups of the stone, door, belt, Mizab and Shadherwan, and teleports `4` and `5`, rendered in all three modes without console errors.
- Six further preset changes left 152 textures, 762 geometries and 194 programs. One light casts shadows, auto-update is off and the far plane is 2500 m.
- The precinct rose from 429,000 to 639,000 triangles. In 6 alternating frame pairs at Night the Mataf showed no measurable slowdown (median 2056 and 2026 ms). The new artwork adds an estimated 110 MB of texture memory. **60 FPS on a laptop GPU remains unverified.**
- The Kaaba GLB grew from 53.6 to 113 MB and the full complex from 186 to 249 MB, mostly from the larger artwork.

## v6.1 — Black Stone and Shadherwan rebuild

**Completed.** `buildStone`, the foundation and the tie-downs in `js/kaaba.js` were rebuilt on request. The door, the embroidery, the Maqam, the Hijr wall, collisions, teleports and presets are unchanged.

- **Housing** — An uneven ovoid, broad below and narrow at the crown, centred at 1.12 m (`STONE`). `section` sweeps the hammered flange, step, burnished swell, scoop and bevelled lip. `patina` darkens the grooves and the scoop per vertex, so silver and hammered meshes in that group need a `color` attribute.
- **Corner** — `turnAt` widens the turn of the silk from 75 mm to 210 mm around the stone only. `drape` and `corner` both read it, so the housing follows the cloth without gaps. Pass `stoneSide` to `drape` for anything drawn on those two walls. A padded roll with gold stitching binds the cut edge.
- **Fragments** — Eight separate pebbles in `parts`, each a dome cut by seven random planes with noise on top. Their rims run down into the paste. `surface('relic')` is now a 1024² reddish-black mineral with amber veins and a roughness of .22 to .38. The paste is a separate material at roughness .85.
- **Slab layout** — 36 slabs of 7 cm: 13 on the wall from the Yemeni corner to the Black Stone, 15 on the back wall and 8 from the door to the next corner. The published counts leave none under the door or on the Hijr side. The door and the Multazam therefore have a stepped base of four stones (`STEPS`) and one return block at the Black Stone corner. The Hijr side has its low step, .13 m high and .45 m deep, under a dark granite course.
- **Slab finish** — `worn` multiplies the roughness by the `polish` attribute: about .22 on the upper slope, up to .66 in seams and at the foot. Vertex colours hold the grime of the lowest 10 cm and the shade under the hem. `surface('thassos')` holds the marble, and `varyLargeSurfaces` does not touch it. `grouting` puts a strip behind each joint only: a full sheet cut through the pockets.
- **Tie-downs** — `buildAnchors` draws 42 sets in two instanced batches: 36 in round pockets and 6 on the Hijr side. The square grid lines of a slab close up into circles round each pocket.
- **Contact** — The floor mask follows the new outline, with the shallower step on the Hijr side.
- **References** — Only search extracts were available, because the network blocks the pages. The slab counts and 7 cm come from the Presidency's 2016 notice (Al-Watan, Ammon). SPA and the Royal Commission for Makkah state that there is no Shadherwan under the door. The Hijr step comes from Makkawi, and the dark course with its rings from `refs/03a`. Published ring counts disagree: 41, 55 and 60. No source gives a 48.7 m perimeter, a slope angle, a pocket shape or a threshold step under the door. The walls measure 47.78 m round. Modern sources call the marble Carrara and old ones measured the Shadherwan at 22 to 50 cm high. The stone is described as black tending to red, with eight visible pieces, the largest the size of a date. Its height is given as 1.10 or 1.5 m, so 1.12 m follows the request. The published reports of the 49-gigapixel picture do not describe the outline or place of each piece, so that layout is an estimate. Eight brown marble pieces said to stand by the door are not modelled.

### Black Stone and Shadherwan checks

- In headless Chromium with SwiftShader, all 14 view transforms matched v6.0. There are 932 mesh records and 812 instanced batches, all with valid bounds, and no invalid vertices in the precinct.
- The Hijr lane, tawaf, the Maqam ring, hall routes, gate passages and both sa’i lanes gave the same results as before, and the base stops the visitor. The close-ups and teleports `4` and `5` rendered in all three modes without console errors.
- Six further preset changes left 155 textures, 759 geometries and 200 programs. One light casts shadows, auto-update is off and the far plane is 2500 m.
- The precinct rose from 639,000 to 860,000 triangles. In 6 alternating frame pairs at Night the Mataf took 4% longer (median 1950 and 2014 ms). **60 FPS on a laptop GPU remains unverified.**
- The Kaaba GLB grew from 113 to 142 MB and the full complex from 249 to 278 MB. The per-vertex polish does not show in Blender.

## v6.2 — PBR texture overhaul

**Completed.** Only textures, material definitions and their shader hooks changed. Geometry, layout, collisions, teleports, artwork, presets and the single cached shadow map are unchanged.

- **Sampling** — `initTextures` uses the renderer's full anisotropy, 16× here. Two lookups stay at 1× because they are never seen at an angle: the roof plan mask and Three.js's own BRDF table. Colour maps are sRGB and data maps linear. The `Uplight wash` ramps are additive intensity and stay linear.
- **Resolution** — Paving 2048² with 1024² relief and ORM. Marble, limestone, granite, outcrop, carpet, thassos and hammered silver 1024² throughout. The silk relief is 2048² with a 1024² ORM. The embroidery artwork keeps its sizes.
- **Relief** — `relief(source, strength, {cast})` in `js/textures.js` turns any drawn plate into a Sobel normal map plus an ORM map with cavity shade, dusty hollows and rubbed high ground. It replaced every `bumpMap`. Use it for new carved or cast ornament, not `bumpMap`. The maps are named `Carving • …` and `Cast metal • …`.
- **Stone recipes** — `stone(kind)` adds hairline veins and crystal grain to marble, chisel strokes and pits to limestone, and biotite flecks to granite. Outcrops have straight fractures from `joints`, dipping beds, and roughness from about .66 on worn faces to .97 in dust. Marble faces run from .14 to .28 and marble joints are .78 to .80.
- **Block shuffle** — Marble, limestone and granite repeat two blocks across and four up. `blockwork` deals them out again per block and per bay, with about ±4% in tone and a warm or cool shift. The joints still meet because each shift is a whole block. `unmixed` drops the shift where a derivative quad straddles two blocks, so ordinary sampling shows no seams. Do not go back to `textureGrad` there: it cost 24% of the frame in the hall. The Mataf and Mas’a paving use the same function. `block` in `js/masa.js` reads the same `stoneUv`. Set `userData.siteUv` on a material whose UVs come from the site position, or its blocks would break at every instance.
- **Micro layers** — `micro(kind)` holds three small shared tiles: `stone` (pores, scratches, scuffs, dried water rings), `metal` (drawn grain, patina, smears) and `braid` (plied thread). `varyLargeSurfaces` lays the stone tile turned and at 0.6 m or so over its two macro scales. Both fine layers fade to their mean before they are smaller than a pixel. Keep derivatives and implicit samples outside the branches.
- **Metals** — `finishFittings(scene)` in `js/main.js` finds every opaque material whose roughness map is `Drawn metal` or `Cast metal`. It projects the grain in the part's own metres, darkens undersides, and brightens the last 4 mm of flat faces and rims. Brass ages most, gold plate less and steel hardly at all.
- **Cloth** — The damask stands higher over a matte twill, with roughness about .56 on the motif and .95 on the ground. Embroidery uses metalness .965, roughness .22 to .40 and the braid tile. The carpet is a `MeshPhysicalMaterial` with a light sheen, leaning tufts, and flattened knee and foot marks from `wornCarpet`.
- **Mountains** — The ridges vary in roughness from .68 to .95, and their grain gives relief only to a camera within a few hundred metres. Further away it would shimmer.
- **Drone view** — The brief names a drone mode (`O`). It still does not exist here. The aerial check used a fixed camera.

### v6.2 checks

- In headless Chromium with SwiftShader, all 14 view transforms matched v6.1. The gate passages, forecourt, hall routes, both sa’i lanes, the Hijr, tawaf and the Maqam ring gave the same results as before. Every stop from `4` to `9` rendered by Day and Night, and thirteen close and wide views in all three modes, without console or shader errors.
- An audit of every material slot found 173 images at full anisotropy, apart from the two lookups named above, and no data map marked as sRGB. The busiest shader binds 11 textures of the 16 that WebGL 2 guarantees.
- Six further preset changes left 183 textures, 759 geometries and 218 programs. There are still 812 instanced batches. One light casts shadows, auto-update is off and the far plane is 2500 m.
- Estimated memory for unique images with mipmaps rose from 782 to 916 MiB. Render targets are not counted, and real GPU memory was not measured. Scene setup takes about 3 s longer here (roughly 10 to 13 s), and the first frame in software about 20 to 28 s.
- In alternating frame pairs at Night the hall took 6% longer (median 1621 and 1707 ms), the Mas’a 4% (1909 and 2035 ms), and the Mataf showed no measurable change in the pair ratio (0.99). **60 FPS on a laptop GPU remains unverified.**
- All exports ran. The Kaaba GLB grew from 142 to 164 MB, the Riwaq from 20 to 32 MB, the Abraj from 3 to 11 MB and the full complex from 278 to 315 MB. Block shuffle and the micro layers are shader effects and do not show in Blender.

## Blender export

- Press Esc to release the pointer, open **Export GLB** and choose a landmark. H hides the entire HUD. The local r187 exporter and `js/export-glb.js` load on the first request. Files are generated in the browser.
- The Kaaba precinct includes Hijr Ismail and Maqam Ibrahim. Safa and Marwah share the Mas’a gallery. The Abraj podium includes the entrance and revolving doors. Preserve the leading podium ranges recorded in `js/skyline.js` when editing the tower batches. The full complex includes Abraj and omits the sky, surrounding city, mountains, cameras and lights.
- Import with **File → Import → glTF 2.0** in Blender 4.3 or newer. Exports share the original site coordinates in metres. Use Frame Selected to locate an outlying landmark. Repeated parts use `EXT_mesh_gpu_instancing`. Make linked geometry single-user and create separate non-overlapping bake UVs as needed before baking unique shadows.
- Canvas textures and PBR materials are embedded. Dedicated height maps include a normal-map fallback. Custom WebGL shading, wind, mirror reflections, lamp halos and bloom do not run in Blender. Use Blender lighting for baking.

## Run locally

Three.js r187 and the required add-ons are included under `vendor/three`. From the extracted directory run `python3 -m http.server 3000 --bind 127.0.0.1` (on Windows use `py -m http.server 3000 --bind 127.0.0.1`) and open `http://127.0.0.1:3000/` in a WebGL 2 browser. No build step is needed. The 60 FPS goal depends on the GPU and display resolution.

## Rules

- Never overwrite completed zones unless explicitly asked.
- Keep all walkable floor meshes registered with `js/controls.js`.
- Build repeated detail with `THREE.InstancedMesh` and call `finishInstances` after writing transforms. Keep `frustumCulled = false` on room-spanning batches.
- Keep `shadowMap.autoUpdate = false`, the full draw distance and a single shadow-casting light.
- `CLAUDE.md` imports this file. Record project changes here and update its status line.
