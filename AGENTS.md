# Flagstead — Agent Guide

Isometric strategy game in vanilla ES modules + HTML5 Canvas 2D (no bundler).
Git branch: `v2-png-buildings` (`main` is the v1 baseline).

## Quick Commands
- `npm start` — run dev server at `http://127.0.0.1:3000` (no-cache headers)
- `npm run check` — verify JS syntax, no stale `.js?v=` imports, and all manifest PNG paths
- `npm test` — run `tests/sim.test.js` (simulation & AI regression suite)
- `npm run bump` — bump `APP_VERSION` / `ASSET_VERSION`, refresh `version.json`, and update cache-bust tags before releases
- `npm run build:dmg` — package macOS `.dmg` (requires running outside sandbox for `hdiutil`)
- Sprite & animation previewer: `http://127.0.0.1:3000/tools/sprite-preview.html`

## Task → File Routing Table
Open only the 1–2 small files relevant to your task:

| Task | Files |
|---|---|
| Road pathing & failure diagnostics | `src/pathfinding.js`, `src/sim/construction.js` |
| Building placement, site rules & door clearance | `src/mapGen.js`, `src/buildBar.js`, `src/sim/construction.js` |
| Building controls, specialists & attacks | `src/sim/commands.js` |
| Carrier transport, donkeys & goods routing | `src/sim/logistics.js` |
| Building production & outdoor workers | `src/sim/buildings.js`, `src/sim/outdoorWork.js` |
| Settler movement, housing, children & school | `src/sim/settlers.js` |
| Soldiers, duels & territory borders | `src/sim/combat.js`, `src/sim/territory.js` |
| Wildlife & tree regrowth | `src/sim/wildlife.js` |
| State init & save/load serialization | `src/sim/state.js` |
| AI opponent | `src/ai.js` |
| World rendering, placement glow, ghost & door approach | `src/renderer.js`, `src/render/roadRenderer.js`, `src/render/terrainRenderer.js`, `src/render/effectsAndMinimap.js` |
| Build bar, popups, modals & classic PNG skin | `src/buildBar.js`, `src/ui/contextPopup.js`, `src/ui/modals.js`, `styles/build-bar.css`, `styles/classic-png-skin.css` |
| Building PNGs & animations | `assets/buildings/manifest.json`, `src/buildingSprites.js` *(use skill `art-and-animations`)* |
| Human, animal & world PNG strips | `assets/world_manifest.json`, `src/humanSprites.js`, `src/worldSprites.js` *(use skill `art-and-animations`)* |

## Context-Saving Rules
1. **Never read or edit `src/legacy/*` or `styles/legacy-theme-layers.css`** unless explicitly asked to touch v1 procedural fallbacks.
2. **Never append `?v=` to ES module imports.** `server.js` and `scripts/build-dmg.sh` serve with `Cache-Control: no-store`. Only bump `ASSET_VERSION` in `src/version.js` when PNGs or JSON manifests change.
3. Run `npm run check && npm test` after code or manifest edits.
4. Read `docs/STATE.md` only when starting a fresh session that needs recent milestone context; update it (keep under 80 lines) after major features.
5. For isolated art/animation tasks, activate the `art-and-animations` skill and preview in `tools/sprite-preview.html`.
6. **Always make URLs clickable** (use markdown links like [http://127.0.0.1:3000/](http://127.0.0.1:3000/) or bare URLs — never wrap URLs in backticks).
