# Masjid al-Haram 3D

The full project guide is imported here:

@AGENTS.md

## Hard rules

- Never overwrite completed zones unless explicitly asked. Keep the four-wing layout, walkability and teleports intact.
- Keep all walkable floor meshes registered with `js/controls.js`.
- Build repeated detail with `THREE.InstancedMesh`. After writing transforms call `finishInstances` (`js/instances.js`), with `frustumCulled = false` for room-spanning batches.
- Keep `shadowMap.autoUpdate = false`, the full draw distance and one shadow-casting light. The target is 60 FPS on a laptop GPU, which has not been measured on real hardware.
- Keep the Step 1 PBR textures, Step 2 PMREM reflections and contact shading, and Step 3 macro tint and fittings.
- Check for zero console errors before committing.

## Status

- Zones 1–4: complete.
- Phase 2, Step 1 (PBR surfaces), Step 2 (reflections and contact shading) and **Step 3 (macro breakup and micro-details)**: complete.
