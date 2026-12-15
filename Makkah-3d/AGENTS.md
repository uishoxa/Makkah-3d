# Masjid al-Haram 3D

- **Project** — Walkable 3D Masjid al-Haram in Three.js r187. It uses ES modules, 1 unit equals 1 meter, and `THREE.InstancedMesh` supports a 60 FPS laptop GPU target.
- **Layout** — True asymmetric four-wing footprint with the central Mataf ring, southwest King Fahd wing with three terracotta domes, eastern Mas'a gallery with Safa and Marwah octagonal pavilions, and northern King Abdullah wing with blue skylight penthouses and four pedestrian skybridges.

## Modules

- `index.html`, `css/style.css`, and `js/main.js` provide the viewer shell, styles, and scene entry point.
- `js/controls.js` handles surface-aware multi-floor raycast walking, Fly (`F`), and Overview (`C`).
- `js/world.js` builds the courtyard and base world.
- `js/kaaba.js` models the jacquard Kiswah with subtle wind cloth physics, Hijr Ismail, and Maqam Ibrahim.
- `js/riwaq.js` builds the three-tier inner arcades, coffered ceilings, chandeliers, and Zamzam stations.
- `js/minarets.js` builds the monumental gates and minarets and integrates the detailed expansion prayer halls from `js/halls.js`.
- `js/skyline.js` builds the Abraj Al Bait Clock Tower, Jabal Omar, and rocky Makkah mountains.

## Rules

- Never overwrite completed zones unless explicitly asked.
- Keep all walkable floor meshes registered with `js/controls.js`.
