# Settlers II v2 — Building PNG Artwork

Artwork is kept completely separate from game code:

```
assets/buildings/
  manifest.json            # Placement, scale, anchors & animated sub-elements
  <building_type>/
    base.png               # Static transparent building PNG
    base_ai.png            # (Optional) Rival faction variant
    anim/                  # Step 2: multi-frame sub-element PNGs (wheel_0.png, smoke_0.png, etc.)
```

## Cutting Out New Raw Artwork
Generate or paint a building at 2:1 isometric angle on a pure solid white (`#FFFFFF`) background, then run:

```bash
node scripts/cutout-sprite.mjs path/to/raw.jpg assets/buildings/<type>/base.png white 360
```

Add the building entry to `manifest.json` — the game automatically uses the PNG sprite (both on the map and in the Build Menu) and falls back to procedural art for any building not yet listed.
