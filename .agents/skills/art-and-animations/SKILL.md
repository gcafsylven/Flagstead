---
name: art-and-animations
description: >-
  Use this skill when generating, cutting out, slicing, aligning, animating,
  recoloring, or previewing PNG artwork for Settlers II (buildings, construction
  stages, worker strips, tunic masks, hats, animals, flags, roads, resources,
  or UI panels).
---

# Art & Animations Workflow

Keep artwork changes strictly decoupled under `assets/` and its two manifests. Do **not** read simulation files (`src/sim/*`) or quarantined fallbacks (`src/legacy/*`). See [assets/README.md](../../../assets/README.md) for full manifest schemas.

## Workflow Steps

1. **Stage raw art**: Save raw generated sheets or images in `assets/_staging/` (gitignored).
2. **Cut out & clean**:
   - Single white-background building or prop:
     `node scripts/cutout-sprite.mjs assets/_staging/<raw>.jpg assets/buildings/<type>/base.png white 360`
   - Building grid sheets: `node scripts/slice-building-grid.mjs`
   - Trapped white pockets inside building roofs/walls: `node scripts/clean-building-pockets.mjs`
   - Flags: `node scripts/build-flag-strips.mjs assets/_staging/<sheet>.jpg`
   - Procedural/composed strips: `scripts/build-human-anim-strips.mjs`, `scripts/build-worker-hats.mjs`, `scripts/build-animal-pngs.mjs`, `scripts/build-construction-pngs.mjs`, `scripts/build-ui-pngs.mjs`.
3. **Wire building activity & sub-element animations** (repeatable 4-stage pipeline for windmill, sawmill, well, bakery, etc.):
   - **Character-Consistency & 1:1 Scale Rule (mandatory for every worker pose)**:
     - Always generate building worker poses from a composed **in-game Style-4 figurine reference** — extract a frame from `assets/humans/villager_walk_strip.png`, apply the role's `ROLE_APPEARANCE[role].tunicHex` tint using `villager_walk_tunic.png`, and overlay its profession hat (`assets/humans/hats/hat_*.png`). **Never** use the legacy 2D ink-outlined `assets/humans/villager.png` as a reference.
     - Always verify **1:1 head, torso & boot scale** by rendering the actual standing Style-4 worker (`25 * 0.95 = 23.75 world px`) directly beside the new building-activity worker pose in a `3×` diagnostic contact sheet and inspecting it via `read_file`.
   - **Stage & Decouple** under `assets/_staging/<type>/`: split the static building (`base.png`) from moving mechanism strips (e.g. `sails_strip.png`) and worker activity strips (e.g. `miller_sleep_strip.png`) using pure painterly PNGs (no vector blades/props).
   - **Sidewindow Preview First**: build `<Artifact Directory Path>/<type>_animation_preview.html` (standalone Generative UI HTML artifact with Active vs Inactive, Live Toggle, cycle phase scrubber/readout, and decoupled PNG layer grid) and inspect diagnostic contact sheets via `read_file` *before* touching tracked game files.
   - **Wire via Manifest** under `assets/buildings/<type>/anim/` and `assets/buildings/manifest.json` `buildings.<type>.animations[]`:
     ```json
     {
       "strip": "assets/buildings/<type>/anim/<name>_strip.png",
       "frameCount": 16,
       "fps": 14.1,
       "x": 0.64,
       "y": 0.39,
       "w": 1.25,
       "anchorX": 0.5,
       "anchorY": 0.5,
       "mode": "spin",
       "coastSec": 0.6,
       "showInThumb": true,
       "phaseStart": 0.14,
       "phaseEnd": 0.80,
       "fadePhase": 0.05,
       "particles": { "kind": "zzz", "x": 0.42, "y": 0.90 }
     }
     ```
     - `mode`: `"spin"` (smoothly coasts down to rest when inactive via per-building state in `src/buildingSprites.js`), `"active"`, `"inactive"`, or `"always"`.
     - `phaseStart` / `phaseEnd` (`0..1`, optional): tie worker activity to the building's `workTimer / cycleTime` production cycle (e.g., miller sleeps outside during `0.22..0.74` while grinding, then walks back in to pick up the flour bag).
     - `walkRoute` (optional): `{ "role": "miller", "enterStart": 0.04, "enterEnd": 0.22, "exitStart": 0.74, "exitEnd": 0.92, "waypoints": [{ "x", "y" }, ...] }` — walks the real tinted villager strip + hat out of the doorway before `phaseStart` and back inside after `phaseEnd` (no teleporting!).
     - `showInThumb: true`: draws frame `0` on the Build Bar thumbnail (automatic for `mode: "spin"`).
     - `particles`: optional ambient effect (`{ "kind": "zzz", "x", "y" }`).
     - Coordinates `x`, `y` are normalized (`0..1`) within the drawn building sprite; `w` is normalized relative to `drawW`. Single-frame arrays (`frames[]`) also remain supported.
   - **Verify in Workbench & Sim**: bump `ASSET_VERSION`, run `npm run check && npm test`, test live in `http://127.0.0.1:3000/tools/sprite-preview.html` (which simulates a `6.5 s` active work cycle) and in the game.
4. **Align front doors & smoke**:
   - Adjust `doorDx` / `doorDy` (world px offset from SE flag) and `smoke` (`[{ "x", "y" }]` normalized) in `assets/buildings/manifest.json`.
5. **Human & animal strips**:
   - Update `assets/world_manifest.json` (`humans.villager.*Strip`, `*Tunic`, `headAnchors`, `animals.<kind>`, or `flags.<color>`).
   - Role tunic colors and hat keys live in `ROLE_APPEARANCE` / `getWorkerAppearance` in `src/humanSprites.js`.
6. **Bump asset version & preview**:
   - Increment `ASSET_VERSION` in `src/version.js`.
   - Start dev server if not running (`npm start`) and visually inspect in:
     `http://127.0.0.1:3000/tools/sprite-preview.html`
7. **Validate**:
   - Run `npm run check` to confirm zero syntax errors and that every PNG path in both manifests exists.
