# Masjid al-Haram 3D — project guide

Walkable 3D model of Masjid al-Haram in Three.js r187. ES modules, no build step, 1 unit is 1 metre.

- **Layout:** true asymmetric four-wing footprint. The Mataf ring is in the centre, the King Fahd wing with three terracotta domes to the southwest, the Mas’a gallery with the octagonal Safa and Marwah pavilions to the east, and the King Abdullah wing with skylight penthouses and four pedestrian skybridges to the north.
- **Version:** v7.5 (29 December 2026). All zones and every upgrade listed below are complete.
- **Source of truth:** the `main` branch of `uishoxa/Makkah-3d`. The app is in the `Makkah-3d/` folder.
- **This file** holds the current state and the rules for every coding tool. `CLAUDE.md` only imports it. Codex reads at most 32 KiB of project instructions by default, so keep this file under 28 KiB.
- **`docs/HISTORY.md`** holds the design notes, measurements, references and checks for each version. Read the section on a part before you change that part.

## Hard rules

- Never overwrite completed zones unless explicitly asked. Keep the four-wing layout, walkability and teleports intact.
- Keep all walkable floor meshes registered with `js/controls.js`.
- Build repeated detail with `THREE.InstancedMesh`. After writing transforms call `finishInstances` (`js/instances.js`). `partition` in `js/detail.js` then cuts every batch into clusters with exact bounds and culls them, so builders do not cull. The user authorised this in place of the old rule against culling.
- Do not add, move or repaint a static mesh after `partition` has run in `js/main.js`. It would keep its old bounds.
- Full detail stays near the camera, for the Kaaba and in every export. A change of detail must stay below a pixel or two on screen.
- Keep `shadowMap.autoUpdate = false`, the full draw distance (`camera.far = 2500`) and one shadow-casting light. The target is a stable 60 FPS at 1080p on a GTX 1650. Use `benchmark.bat` to measure the full route.
- Allocate nothing per frame in the animation loop. Never render the scene from inside another render: it makes Three.js look up every program twice per frame.
- Change lighting only through `PRESETS` and `EMISSION` in `js/atmosphere.js`. Only tagged light sources may bloom.
- Keep the PBR textures, PMREM reflections, contact shading, macro tint, fittings, presets, bloom tiers and grade.
- Keep the expansion halls finished up to every wall: no bare slab, no black bays, and rahals only on carpet.
- Keep the gate doors open and every gate passage walkable.
- Keep both planar mirrors at 512 lines or less, and never use `transmission` or extra lights for realism. Use the light-bounce decals.
- Do not redraw the Arabic artwork unless asked.
- Check for zero console errors before committing.
- After an upgrade, compare it with the previous version from the same cameras in Day, Sunset and Night, and show the user the before and after.

## Git workflow

The user set these rules for every tool, so that Claude Code and Codex always start from the same code. `CLAUDE.md` repeats them. Keep both copies the same.

1. Work directly on `main`. Pull the latest `main` before starting any work.
2. Do not create other branches or pull requests unless technically required.
3. After each task is complete and tested, commit and push directly to `main`.
4. Update `AGENTS.md` and `docs/HISTORY.md` when appropriate.
5. Never force-push or overwrite existing work. If a push is rejected, fetch and merge first.
6. After pushing, verify that GitHub's `main` contains the latest changes.
7. If the environment blocks direct pushes to `main`, tell the user explicitly.

In this file, update the version, feature table, limitations and next steps. Add the details of each new version to the end of `docs/HISTORY.md`.

## Completed features

| Version | What it added | Main files |
| --- | --- | --- |
| Zones 1–4 | Mataf, Kaaba, three-tier Riwaq, gates and minarets, two-level Mas’a, Abraj Al Bait and skyline, three lighting presets | `world`, `riwaq`, `minarets`, `masa`, `skyline`, `atmosphere` |
| Phase 2, Steps 1–4 | Procedural PBR surfaces, PMREM sky reflections, contact shading, macro breakup, fittings, HDR bloom and grade | `textures`, `atmosphere`, `fittings` |
| Expansion halls | Ceiling, two-storey walls, carpets and fittings across the whole footprint | `halls` |
| v3.0, v3.5 | Planar marble reflections, light bounce, parallax hotel rooms, varied skyline, Mas’a rails | `world`, `masa`, `fittings`, `skyline` |
| v4.0, v4.5 | Named gates with bronze doors, direction boards, banded piazza, pierced gallery railings, hexagonal lanterns, Safa sunbeam | `gates`, `wayfinding`, `piazza`, `riwaq`, `masa` |
| v5.0 basin | 360° granite ridges, hillside lamps, GPU-animated doves, weathering, shared instanced modules | `basin`, `life`, `instances` |
| v5.1, v5.2 | Vaulted King Abdullah nave with skylights, piers and hero chandeliers, then air outlets, light shafts, Zamzam counters and a tilted teleport `7` | `nave`, `halls`, `life` |
| v5.0 Clock Tower | New crown, dials, media bands, jewel and crescent, six distinct hotels, twinkling stars, Cinema Pass. Built after v5.2, so the number appears twice | `clocktower`, `skyline`, `atmosphere` |
| v6.0, v6.1 | Kaaba at 12.86 × 11.03 × 13.10 m, recessed gold door, Sitara, Kiswah, Mizab, then the Black Stone housing and 36-slab Shadherwan | `kaaba`, `kiswah` |
| v6.2 | Full anisotropy, larger Sobel relief maps, shuffled stone blocks, micro layers for stone, metal and thread, pile carpets, fractured granite | `textures` and most builders |
| v7.0 | Performance: culled clusters, up to six levels of detail, scheduled mirrors, folded post passes, grid floor lookup, warm-up behind the start button, `F3` overlay, Graphics panel and benchmark | `detail`, `simplify`, `reflections`, `floors`, `warmup`, `quality`, `profiler`, `benchmark` |
| v7.1 | Olive floral carpets throughout the halls and Riwaq, paired marble pillars and alternating patterned and three-tier nave chandeliers | `hall-models`, `carpets`, `nave`, `halls`, `riwaq`, `atmosphere` |
| v7.2 | Separate carpet runners with bare marble between them, a second pillar and lantern in the side aisles, teachers' chairs and slatted oak Quran bookcases | `halls`, `hall-models`, `bookcase`, `nave` |
| v7.3 | Black Stone corner from the supplied GLB with its gold-bordered arch, GLB mushafs on every shelf, long joined carpets and eight study circles with the only sheikh chairs | `kaaba`, `mushaf`, `halls`, `tools/black-stone-corner.mjs` |
| v7.4, v7.5 | Prayer hall ceilings carved from `Ornamental-Ceiling.glb`: one panel fills each bay, and one curved panel each side of every King Abdullah vault bay | `ceilings`, `halls`, `nave`, `tools/ornamental-ceiling.mjs` |

## Controls

| Key | Action |
| --- | --- |
| `W` `A` `S` `D`, `Shift`, `Space` | Walk, sprint, jump or ascend |
| `F`, `Q` | Walk or fly, descend while flying |
| `1` `2` `3` | Day, Sunset, Night |
| `4` `5` `6` | Mataf, Hijr and Maqam, second-floor Riwaq |
| `7` `8` `9` | Expansion hall, Safa and green section, King Abdulaziz Gate and Abraj portal |
| `M` | Cycle the Mas’a views |
| `C`, `V`, `H` | Overview, Cinema Pass on or off, HUD on or off |
| `F3` | Performance overlay on or off |

URL hashes open a stop directly: `mataf`, `hijr`, `riwaq`, `hall`, `safa`, `masa`, `green`, `marwah`, `upper`, `dome`, `gate`, `portal`, `tower`, `clock`.

## Modules

- `index.html`, `css/style.css`, and `js/main.js` provide the viewer shell, styles, and scene entry point.
- `js/controls.js` handles surface-aware multi-floor walking on the height index of `js/floors.js`, Fly (`F`), and Overview (`C`).
- `js/world.js` builds the courtyard and base world.
- `js/kaaba.js` models the Kaaba, its Kiswah with subtle wind cloth physics, Hijr Ismail, and Maqam Ibrahim. `js/kiswah.js` draws the weave, the embroidery and the chased gold of the door.
- `js/riwaq.js` builds the three-tier inner arcades, coffered ceilings, chandeliers, and Zamzam stations.
- `js/minarets.js` builds the monumental gates and minarets and integrates the detailed expansion prayer halls from `js/halls.js`, which cover the whole outer footprint. `js/nave.js` adds the raised King Abdullah nave to them.
- `js/hall-models.js` loads the nine case-sensitive GLB paths under `./models/` once, before the Kaaba and the galleries are built. `Marble-pillar.glb` and `marble_pillar.glb` are different models. Select only the separate `Chandelier` child of the ornamental file, never its ceiling. `fitModel` centres each model on its footprint. `js/carpets.js` shares the GLB pile and binding across all levels and supplies the walking surfaces to the floor index.
- **Hall furnishing rules** — `Marble-pillar.glb` and the ornamental chandelier belong to the nave. `marble_pillar.glb` takes every second column line beside it and alternates with the luminous columns. `chandelier.glb` alternates with the tiered brass fittings by aisle. Prayer carpets are joined, row to row and bay to bay along each line of columns. Only the eight study circles (`STUDY` in `js/halls.js`) have separate runners, 0.55 m apart, and only they have a sheikh's chair: one each, on its own rug, facing the students. Keep the spine, cross-aisles, doorways, wall paths and plinths bare. `js/bookcase.js` builds the tall bookcase from two pictures, because no bookcase GLB exists. `js/mushaf.js` fills it and the low shelves with copies of `quran_3d_free.glb`. That model is CC BY 4.0, so keep the credit in `models/CREDITS.md`.
- **Black Stone** — `buildStone` in `js/kaaba.js` places `models/Hajar-al-Aswad-Corner-scene.glb`, and the silk is cut to the outline stored in that file. After changing `Hajar-al-Aswad-Corner.glb`, run `tools/black-stone-corner.mjs` again. Do not edit the scene file by hand.
- **Hall ceilings** — `js/ceilings.js` places `models/Ornamental-Ceiling-scene.glb`. One panel fills a bay; the user rejected smaller tiles. `hallCoffers` places the panels and hangs the lamps at the height of the carving. `bendCoffer` curves one panel along each side of a vault bay. The panels rise into pockets in the underside of the roof slab (`pockets` in `js/minarets.js`). The roof surface is at 17.72 m above the hall floor, so nothing may rise higher outside the nave. After changing `Ornamental-Ceiling.glb`, run `tools/ornamental-ceiling.mjs` again.
- `js/fittings.js` holds the shared micro-details: Quran shelves, rahals, Zamzam dispensers, crowd stanchions and recessed uplights.
- `js/gates.js` adds the gate name plaques, open bronze doors, engraved panels and facade lighting. `js/wayfinding.js` owns the bundled Arabic font, the inscription helper and the direction-board atlas. `js/piazza.js` lays the banded forecourt and its rails, bollards, site maps and mist.
- `js/basin.js` builds the 360° ring of granite ridges, its own distance air and the hillside lamps. `js/life.js` holds the doves over the Kaaba and the forecourt.
- `js/dials.js` holds the uniforms shared by the scene builders and the lighting presets: window occupancy, spire pulse, aviation blink, aerial veil and valley haze.
- **Zone 2 completed** — `js/masa.js` builds the two-level Mas'a, Safa and Marwah rotundas, stairways, and green-lit jogging section. The controller registers the decks, balconies, landings, and treads. Press `M` to cycle through the gallery views.
- **Zone 3 completed** — `js/skyline.js` builds the Abraj Al Bait podium, recessed granite portal, six hotel wings, clock shaft, four dials on preset time, and jeweled spire (the crown is in `js/clocktower.js`). Use `#portal` for the walking approach and `#tower` or `#clock` for aerial views. The module also builds Jabal Omar and the Makkah mountains.
- **Zone 4 completed** — `js/atmosphere.js` manages Day (`1`), Sunset (`2`) and Night (`3`). It caches one directional shadow map, wide at sunset and covering the Mataf and inner arcades at other times. Only startup and actual lighting changes refresh the map. The cloth and its reflection continue to animate between captures. The HDR chain uses RenderPass, selective UnrealBloomPass, one output pass with the colour grade, and FXAA. All preset values live in `PRESETS` (see Step 4). Opaque luminous materials encode their contribution in the render target alpha. When renaming or adding luminous assemblies, check `lampType` and keep ordinary marble out of bloom.
- **Quick travel** — Use `4` for Bab al-Kaaba, `5` for Hijr Ismail and Maqam Ibrahim, `6` for the second-floor Riwaq, and `7` for the expansion hall. Repeat `8` for Safa and the green section, or `9` for King Abdulaziz Gate and the Abraj portal. `H` toggles all HUD elements including the overview marker. Grounded presets use the same floor lookup.

## Performance system

- **Clusters and detail** — `partition` splits batches at about 10,000 triangles or 40 m. `js/simplify.js` makes the coarser levels in web workers with the bundled meshoptimizer (`vendor/meshoptimizer`). They share the vertices of the full mesh. `scene.onBeforeRender` calls `select` for each pass, with a separate lane and hysteresis for each mirror. `detail.all()` restores the builders' geometry before an export.
- **Mirrors** — `mirrorClock` decides when a mirror is drawn again: up to 30 times a second while walking, never while only the head turns a little, and at once after a teleport, preset, resize or floor change. The Mataf mirror is drawn ahead of the frame and skipped when an occlusion query says that its floor is hidden.
- **Post-processing** — `gradedOutput` in `js/atmosphere.js` does the bloom add, Cinema Pass, tone mapping and dither in one pass.
- **Walking** — `floorIndex` in `js/floors.js` answers floor heights from a 4 m grid. Floors must be registered before it is built.
- **Warm-up** — `js/warmup.js` compiles all programs, uploads all textures and draws every cluster and level once, then waits for the GPU to finish before the start button opens.
- **Settings** — `js/quality.js` holds the presets Auto, Ultra, High, Balanced and Performance. Auto starts at High, steps down to Balanced, and only then lowers the render scale, never under 75% and never while the processor is the limit. `?quality=balanced` in the URL overrides the saved choice.
- **Measuring** — `benchmark.bat` serves the folder on Windows, fetches v6.2 into the ignored `.baseline` folder and opens `benchmark.html`, which runs one camera route through 16 places for both versions. Elsewhere, serve the folder and open `benchmark.html`. Compare versions only on the same machine and window size.

## Technical decisions to keep

- **Three.js upgrade** — Shader hooks replace r187 chunks by text and chain through `onBeforeCompile`. Recheck every hook, the PMREM sampling and the GLB export before changing the vendored version. The wind cloth can run a hook twice on one shader, so guard new uniform declarations.
- **Order in `js/main.js`** — `initTextures` runs before any builder. After the scene is built come `varyLargeSurfaces`, then `finishFittings`. `shareModules` runs last, because code that finds a mesh by name must run before it.
- **Names that select behaviour** — Keep the ORM map names that start with `paving`, `marble`, `limestone` or `granite`, the roughness map names `Drawn metal` and `Cast metal`, and the `Hizam • ` material prefix. Also keep the material names `Uplight wash`, `Recessed gallery light`, `Nave skylight`, `Illuminated direction board`, `Amber lantern glass`, `Gallery ledge light`, those starting with `Light bounce`, and those listed in `CROWN`. `lampType` in `js/atmosphere.js` maps names to lamps.
- **Shadows** — One cached 2048² directional map, refreshed only at startup and on a real preset change. The Day sun stays at 38° because the baked roof, street and piazza shadows depend on it.
- **Presets** — A new dial goes into all three presets and the target list in `createAtmosphere`. Tests that render with `dt = 0` call `setMode(mode, true)` to skip the 0.35 s fade.
- **Post-processing** — RenderPass, selective bloom weighted by target alpha, one output pass with bloom add, Cinema Pass and dither, then FXAA. Pixel ratio is capped at 1.5.
- **Relief** — Use `relief()` in `js/textures.js` for carved or cast ornament, not `bumpMap`. Colour maps are sRGB and data maps linear.
- **Stone sampling** — `blockwork` shuffles whole blocks and `unmixed` hides the seams with ordinary sampling. Do not return to `textureGrad`: it cost 24% of the frame in the hall. Keep derivatives outside branches.
- **Inlays** — Keep overlay faces at least 15 mm apart, or use polygon offset −1 for floor inlays.
- **Reflections** — The Mas’a mirror renders layer 5 only, and hides its own paving during the pass. Layer 3 is skipped by the Mataf mirror and must not be used for distance hiding.

## Known limitations

- **60 FPS across the site is unverified.** The v7.1 GTX 1650 checks at 1080p High averaged above 60 at teleport `7`, with slower frames in the Riwaq. v7.2 to v7.5 have not been measured on that card. See `docs/HISTORY.md` for the sample lengths and hardware.
- Startup requires the nine GLBs (about 38 MiB combined). The full carpet model runs beside the marble spine. Other blocks fit the same artwork, normal map and bound edges to lighter surfaces.
- GPU memory, counted from every WebGL allocation at 1920 × 1080, is about 1.1 GiB. Most of it is textures.
- The busiest views (aerial, King Abdulaziz Gate, piazza) still take 1,700–2,000 draw calls and 3–4 million triangles when a mirror refreshes.
- The start button opens later than in v6.2 (38 s against 12 s in software), because everything is compiled, uploaded and drawn once first. Even frames come sooner than before.
- The viewer needs WebGL 2 and a keyboard to walk. Without pointer lock it falls back to drag-to-look. There are no touch controls for walking.
- There is no drone mode (`O`), no audio (`U`) and no human crowd. Earlier briefs name the first two, but they were never built here.
- Inscriptions use Amiri Naskh, because no freely licensed Thuluth was found.
- Many dimensions are estimates, marked as such in `docs/HISTORY.md`. Examples are the Black Stone fragment layout, the hall wall bays, the clock crown details and the mountain distances.
- The nave galleries and hall balconies cannot be reached on foot.
- The v4.0 brief was cut off in its bedrock section. Bedrock was finished later in v4.5 and v6.2.
- GLB exports carry the PBR maps only. Block shuffle, micro layers, wind, reflections, sky beams, light shafts, doves and bloom stay in the viewer. The full complex is about 315 MB, and export emits one known normal-attribute warning.
- The repository has no automated tests or CI. The version checks were run with temporary Playwright scripts that are not stored here.

## Recommended next steps

1. Run the full `benchmark.bat` route on the GTX 1650 and compare its saved JSON with the fixed-camera checks, especially the Riwaq gallery and the hall.
2. If the processor is the limit, merge small batches that share a material, first around the gate and piazza. If the GPU is, lower the mirror lines and texture filtering for Balanced.
3. Add a small Playwright smoke test and CI: load the page, visit the 14 stops in all three presets and fail on any console error.
4. Check moving views on real hardware for shimmer in the cloth, stone joints and reflections.
5. Only then add new scope, such as ambient audio, a guided camera path, touch controls or crowds.

## Checks before a push

- The page loads and all 14 stops render in Day, Sunset and Night with no console or shader errors.
- One light casts shadows, `shadowMap.autoUpdate` is false and `camera.far` is 2500.
- Texture, geometry and program counts stay the same after six more preset changes.
- The gate passages, hall routes, both sa’i lanes, the Hijr, tawaf and the Maqam ring are clear to walk.
- Compare speed with alternating frames of the old and new versions, because single runs drift by up to 40%.

## Blender export

- **Standalone ceiling** — `models/Ornamental-Ceiling.glb` contains only the coffered panel, in the same coordinates as `Ornamental-Ceiling-and-Chandelier.glb`. It is a separate download. The scene uses the lighter `Ornamental-Ceiling-scene.glb` made from it, and only the chandelier of the combined model.
- **Standalone Black Stone models** — `models/Hajar-al-Aswad-Corner.glb` includes the fitted Kiswah, raised gold vines, granite and marble. `models/Hajar-al-Aswad.glb` contains the same silver and stone alone. Both are in metres, centred locally on the opening with +Y up and +Z outward. They are not loaded at startup. The scene uses the lighter `Hajar-al-Aswad-Corner-scene.glb` made from the first. See the [preview](docs/Hajar-al-Aswad.jpg) and the scale notes in `docs/HISTORY.md`.
- Press Esc to release the pointer, open **Export GLB** and choose a landmark. H hides the entire HUD. The local r187 exporter and `js/export-glb.js` load on the first request. Files are generated in the browser.
- The Kaaba precinct includes Hijr Ismail and Maqam Ibrahim. Safa and Marwah share the Mas’a gallery. The Abraj podium includes the entrance and revolving doors. Preserve the leading podium ranges recorded in `js/skyline.js` when editing the tower batches. The full complex includes Abraj and omits the sky, surrounding city, mountains, cameras and lights.
- Import with **File → Import → glTF 2.0** in Blender 4.3 or newer. Exports share the original site coordinates in metres. Use Frame Selected to locate an outlying landmark. Repeated parts use `EXT_mesh_gpu_instancing`. Make linked geometry single-user and create separate non-overlapping bake UVs as needed before baking unique shadows.
- Canvas textures and PBR materials are embedded. Dedicated height maps include a normal-map fallback. Custom WebGL shading, wind, mirror reflections, lamp halos and bloom do not run in Blender. Use Blender lighting for baking.

## Run locally

Three.js r187 and the required add-ons are included under `vendor/three`. From the extracted directory run `python3 -m http.server 3000 --bind 127.0.0.1` (on Windows use `py -m http.server 3000 --bind 127.0.0.1`) and open `http://127.0.0.1:3000/` in a WebGL 2 browser. No build step is needed. The 60 FPS goal depends on the GPU and display resolution.
