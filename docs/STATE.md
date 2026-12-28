# Project State Snapshot

Last updated: 2026-12-22 (branch `v2-png-buildings`, `ASSET_VERSION = '41'`).

## Architecture
- **Simulation**: `src/simulation.js` is a thin public facade (`stepSimulation` + re-exports) over 11 focused modules in `src/sim/` (`state`, `construction`, `commands`, `shared`, `territory`, `wildlife`, `logistics`, `buildings`, `settlers`, `outdoorWork`, `combat`).
- **Rendering**: `src/renderer.js` orchestrates `src/render/` (`terrainRenderer`, `roadRenderer`, `effectsAndMinimap`).
- **Sprites**: `src/buildingSprites.js` (buildings & 4-stage framing), `src/humanSprites.js` (strips, tunic recoloring, hats), `src/worldSprites.js` (terrain, nature, animals, flags, roads, FX), `src/sprites.js` (active dispatchers).
- **UI**: `src/buildBar.js`, `src/ui.js` delegating to `src/ui/` (`helpers`, `contextPopup`, `modals`), CSS split into `styles/` (`base-layout`, `build-bar`, `classic-png-skin`).
- **Quarantined v1 Fallbacks**: `src/legacy/` and `styles/legacy-theme-layers.css` (do not read unless specifically requested).
- **Cache Busting**: centralized in `src/version.js` for fetched JSON manifests and PNG images only. `server.js` uses `Cache-Control: no-store`.

## Active v2 Features
- 4-button bottom build bar (`Small`, `Medium`, `Large`, `Mines`) with soft green/red territory glow and grey ghost building preview.
- Old map build-site icons, top resource bar, and Imperial Advisor panel hidden; Stock and Manage remain available from top bar.
- Classic 9-slice leather-brown PNG window & button skin (`assets/ui/*.png`).
- Door road-clearance check in `src/mapGen.js` ensures a building entrance flag has an exit tile.
- Straight road-to-door spurs and straight worker approach (`getBuildingDoorOffset` in `src/buildingSprites.js`, default `{ dx: 0, dy: -14 }`).
- T-junction auto-attachment when building beside a passing road, plus road tree-clearing with pathfinding penalty.
- Live road failure reason displayed in `#road-banner-text` via `diagnoseRoadFailure` (`src/pathfinding.js`).
- Per-stage `safely()` guard around `sim`, `ai`, `render`, `minimap`, and `ui` in `src/main.js` so a single error cannot freeze the loop.
- AI builds 6–8 connected roads/buildings across scenarios; 14/14 simulation tests pass.

## Next Polish Candidates
- Add building sub-element animations (`assets/buildings/<type>/anim/` + `animations[]` in `assets/buildings/manifest.json`) using `tools/sprite-preview.html`.
- Fine-tune per-building `doorDx` / `doorDy` offsets for buildings whose doors sit off-center relative to the SE flag.
- Investigate any specific coastal road edge case reported via the `#road-banner-text` message.
