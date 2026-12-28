# Settlers II v2 — Decoupled Artwork & Animation Pipeline

All visual assets live under `assets/` and are wired to the game purely via two JSON manifests. Separate art/animation chat sessions can generate, align, and preview sprites without reading simulation code.

## Live Animation Workbench
With `npm start` running, open:
`http://127.0.0.1:3000/tools/sprite-preview.html`

Preview all 31 buildings (including smoke, sub-element animations, construction stages 0–3, and front-door `doorDx`/`doorDy` crosshairs), human strips with role tunic tinting + profession hats, animals, and road flags over tiled `grass.png`.

## Folder Layout
```text
assets/
  _staging/            # Gitignored drop-zone for raw generated sheets before cutout
  buildings/
    manifest.json      # Scale, anchors, smoke, door offset, construction group & animations
    <type>/
      base.png         # Static transparent building PNG
      base_ai.png      # Optional rival (red) variant
      dirt.png         # Ground contact dirt skirt
      shadow.png       # Soft cast shadow
      anim/            # Optional multi-frame overlay PNGs (wheel_0.png, saw_0.png, ...)
  construction/        # stage0_site.png + 5 shared framing groups x 3 stages
  humans/              # villager_*_strip.png + matching *_tunic.png masks
    hats/              # 9 profession hat PNGs positioned via headAnchors
  animals/             # 14 horizontal 4-frame transparent strips
  flags/               # Blue & red road flag strips
  nature/              # Trees, granite, decor props, border stones
  resources/           # 31 resource & tool icons (also used in UI HTML)
  roads/               # Dirt & weathered gray road textures/stamps
  shadows/ ground/ fx/ sites/ terrain/
  ui/                  # 9-slice leather panel & button PNGs
  world_manifest.json  # Manifest for terrain, humans, hats, animals, flags, nature, roads
```

## Manifest Schemas

### `assets/buildings/manifest.json`
```json
"woodcutter": {
  "base": "assets/buildings/woodcutter/base.png",
  "width": 100,
  "anchorX": 0.52,
  "anchorY": 0.72,
  "doorDx": 0,
  "doorDy": -14,
  "smoke": [{ "x": 0.56, "y": 0.09 }],
  "animations": [
    {
      "frames": ["assets/buildings/woodcutter/anim/smoke_0.png"],
      "fps": 6,
      "x": 0.5,
      "y": 0.4,
      "w": 0.25,
      "onlyWhenActive": true
    }
  ],
  "dirt": "assets/buildings/woodcutter/dirt.png",
  "dirtBox": { "x": -0.588, "y": -0.088, "w": 1.128, "h": 0.272 },
  "shadow": "assets/buildings/woodcutter/shadow.png",
  "shadowBox": { "x": -0.54, "y": -0.12, "w": 1.2, "h": 0.328 },
  "frameGroup": "cottage"
}
```
- `doorDx` / `doorDy`: optional world-pixel offset from the entrance flag to the front door (defaults to `{ dx: 0, dy: -14 }`).
- `animations[]`: overlay coordinates `x`, `y` are normalized (`0..1`) within the drawn building sprite; `w` is normalized width relative to `drawW`.

### `assets/world_manifest.json`
- `humans.villager`: horizontal strips (`walkStrip`, `carryStrip`, `carryArmStrip`, `chopStrip`, `mineStrip`, `buildStrip`), matching cloth masks (`*Tunic`), frame counts (`frames`, `carryFrames`, `workFrames`), `height`, `stridePx`, and per-frame `headAnchors`.
- `animals.<kind>`: `{ strip, frames, fps, width, anchorX, anchorY }`.
- `flags.<blue|red>`: `{ base, strip, frames, fps, height, anchorX, anchorY }`.

## CLI Scripts
- `node scripts/cutout-sprite.mjs <raw.jpg> <out.png> white 360` — cut out a single white-background sprite.
- `node scripts/slice-building-grid.mjs` — slice generated building sheets into `assets/buildings/<type>/`.
- `node scripts/clean-building-pockets.mjs` — remove trapped white background pockets in buildings.
- `node scripts/build-human-anim-strips.mjs` — rebuild human strips & tunic masks.
- `node scripts/build-worker-hats.mjs` — rebuild profession hat PNGs.
- `node scripts/build-animal-pngs.mjs` — rebuild animal 4-frame strips.
- `node scripts/build-flag-strips.mjs <raw_sheet.jpg>` — rebuild waving road flag strips.
- `node scripts/build-construction-pngs.mjs` — rebuild 4-stage framing PNGs.
- `node scripts/build-ui-pngs.mjs` — rebuild 9-slice leather UI panel & button PNGs.
- `npm run check` — verify JS syntax and confirm every manifest PNG path exists.
