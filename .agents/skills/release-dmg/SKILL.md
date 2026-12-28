---
name: release-dmg
description: >-
  Use this skill when building, staging, or troubleshooting the macOS .dmg
  desktop app bundle for Settlers II: Roads of Empire.
---

# Release macOS DMG

## Steps

1. **Pre-flight checks**:
   ```bash
   npm run check && npm test
   ```
   Confirm both exit `0` before packaging.
2. **Stage-only smoke check** (works inside sandbox):
   ```bash
   bash scripts/build-dmg.sh --stage-only
   ```
   Confirms `index.html`, `style.css`, `styles/`, `src/` (including `src/sim/`, `src/render/`, `src/ui/`, `src/legacy/`), and `assets/` copy cleanly into `dist/dmg-stage/Settlers II - Roads of Empire.app/Contents/Resources/game/`.
3. **Build the DMG** (must run **outside the sandbox** because `hdiutil` attaches disk devices):
   ```bash
   npm run build:dmg
   ```
   Writes `Settlers-II-Roads-of-Empire.dmg` to the project root (~11 MB, ~20 seconds).
4. **Verify**: Check the output path exists and report its size. Remind the user that unsigned apps may require right-click → Open on first launch.
