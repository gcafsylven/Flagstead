#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
APP_NAME="Settlers II - Roads of Empire"
DMG_NAME="Settlers-II-Roads-of-Empire.dmg"
BUILD_DIR="$ROOT_DIR/dist/dmg-stage"
APP_DIR="$BUILD_DIR/$APP_NAME.app"
DMG_OUT="$ROOT_DIR/$DMG_NAME"
STAGE_ONLY="${1:-}"
BUILD_STAMP="$(date +%Y%m%d%H%M%S)"

echo "Building $APP_NAME.app (stamp $BUILD_STAMP)..."

rm -rf "$BUILD_DIR" "$DMG_OUT"
mkdir -p "$APP_DIR/Contents/MacOS" "$APP_DIR/Contents/Resources/game"

# 1. Copy game files into app bundle
cp "$ROOT_DIR/index.html" "$ROOT_DIR/style.css" "$APP_DIR/Contents/Resources/game/"
cp -R "$ROOT_DIR/src" "$APP_DIR/Contents/Resources/game/src"
if [ -d "$ROOT_DIR/styles" ]; then
  cp -R "$ROOT_DIR/styles" "$APP_DIR/Contents/Resources/game/styles"
fi
if [ -d "$ROOT_DIR/assets" ]; then
  cp -R "$ROOT_DIR/assets" "$APP_DIR/Contents/Resources/game/assets"
fi

# 2. Generate crisp custom Roman crest AppIcon.icns directly in pure Python (Apple ICNS with PNG chunks)
python3 - "$APP_DIR/Contents/Resources/AppIcon.icns" <<'PY'
import sys, zlib, struct, math

def render_icon_png(size):
    W = H = size
    buf = bytearray(W * H * 4)
    scale = size / 512.0

    def set_px(x, y, r, g, b):
        if 0 <= x < W and 0 <= y < H:
            i = (y * W + x) * 4
            buf[i:i+4] = bytes((r, g, b, 255))

    cx, cy = W / 2.0, H / 2.0
    for y in range(H):
        sy = y / scale
        for x in range(W):
            sx = x / scale
            nx = abs(x - cx) / (W * 0.46)
            ny = abs(y - cy) / (H * 0.46)
            d = (nx**5 + ny**5)**0.2
            if d > 1.0:
                continue
            if d > 0.90:
                t = y / H
                set_px(x, y, int(230 - t*65), int(185 - t*55), int(85 - t*35))
            elif d > 0.85:
                set_px(x, y, 78, 48, 22)
            else:
                hill = 512 * 0.56 + math.sin(sx * 0.014) * 24 + math.cos(sx * 0.008) * 14
                if sy < hill:
                    t = sy / hill
                    set_px(x, y, int(85 + t * 85), int(158 + t * 62), int(224 + t * 24))
                else:
                    t = (sy - hill) / (512 - hill)
                    road_x = 256 + math.sin((sy - hill) * 0.028) * 28
                    road_w = 18 + t * 34
                    if abs(sx - road_x) < road_w:
                        set_px(x, y, int(196 - t*22), int(158 - t*22), int(102 - t*16))
                    else:
                        set_px(x, y, int(112 - t*34), int(168 - t*38), int(68 - t*20))

    def fill_rect(x0, y0, x1, y1, r, g, b):
        for y in range(int(y0*scale), int(y1*scale)):
            for x in range(int(x0*scale), int(x1*scale)):
                set_px(x, y, r, g, b)

    def fill_tri(x0, y0, x1, y1, x2, y2, r, g, b):
        x0, y0, x1, y1, x2, y2 = x0*scale, y0*scale, x1*scale, y1*scale, x2*scale, y2*scale
        minx, maxx = max(0, int(min(x0,x1,x2))), min(W-1, int(max(x0,x1,x2)))
        miny, maxy = max(0, int(min(y0,y1,y2))), min(H-1, int(max(y0,y1,y2)))
        denom = (y1 - y2)*(x0 - x2) + (x2 - x1)*(y0 - y2)
        if abs(denom) < 1e-6: return
        for y in range(miny, maxy+1):
            for x in range(minx, maxx+1):
                a = ((y1 - y2)*(x - x2) + (x2 - x1)*(y - y2)) / denom
                b_ = ((y2 - y0)*(x - x2) + (x0 - x2)*(y - y2)) / denom
                c = 1 - a - b_
                if a >= 0 and b_ >= 0 and c >= 0:
                    set_px(x, y, r, g, b)

    # Roman HQ Castle crest
    fill_rect(146, 210, 366, 342, 232, 222, 198)
    fill_rect(256, 210, 366, 342, 206, 194, 168)
    fill_rect(112, 165, 178, 342, 214, 202, 178)
    fill_rect(334, 165, 400, 342, 194, 182, 158)
    fill_tri(158, 212, 354, 212, 256, 128, 196, 74, 52)
    fill_tri(256, 212, 354, 212, 256, 128, 156, 54, 36)
    fill_tri(102, 168, 188, 168, 145, 96, 45, 120, 224)
    fill_tri(324, 168, 410, 168, 367, 96, 34, 96, 186)
    fill_rect(226, 272, 286, 342, 86, 50, 22)
    fill_rect(253, 80, 259, 134, 82, 50, 24)
    fill_tri(259, 82, 259, 114, 316, 98, 45, 120, 224)

    raw = bytearray()
    stride = W * 4
    for y in range(H):
        raw.append(0)
        raw.extend(buf[y*stride:(y+1)*stride])
    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)
    return (
        b'\x89PNG\r\n\x1a\n'
        + chunk(b'IHDR', struct.pack('>IIBBBBB', W, H, 8, 6, 0, 0, 0))
        + chunk(b'IDAT', zlib.compress(bytes(raw), 6))
        + chunk(b'IEND', b'')
    )

chunks = b''
for tag, sz in [(b'ic07', 128), (b'ic08', 256), (b'ic09', 512)]:
    png_data = render_icon_png(sz)
    chunks += tag + struct.pack('>I', len(png_data) + 8) + png_data

icns = b'icns' + struct.pack('>I', len(chunks) + 8) + chunks
with open(sys.argv[1], 'wb') as f:
    f.write(icns)
PY

# 3. Write Info.plist
cat > "$APP_DIR/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key>
  <string>Settlers II - Roads of Empire</string>
  <key>CFBundleDisplayName</key>
  <string>Settlers II - Roads of Empire</string>
  <key>CFBundleIdentifier</key>
  <string>com.settlers2.roadsofempire</string>
  <key>CFBundleVersion</key>
  <string>1.0.0</string>
  <key>CFBundleShortVersionString</key>
  <string>1.0.0</string>
  <key>CFBundleExecutable</key>
  <string>SettlersII</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>LSMinimumSystemVersion</key>
  <string>12.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
</dict>
</plist>
PLIST

# 4. Write native macOS executable launcher script inside Contents/MacOS/SettlersII
cat > "$APP_DIR/Contents/MacOS/SettlersII" <<LAUNCHER
#!/usr/bin/env bash
set -euo pipefail

APP_CONTENTS="\$(cd "\$(dirname "\$0")/.." && pwd)"
GAME_DIR="\$APP_CONTENTS/Resources/game"
BUILD_STAMP="$BUILD_STAMP"
STATE_DIR="\$HOME/Library/Application Support/SettlersIIRoadsOfEmpire"
mkdir -p "\$STATE_DIR"
PORT_FILE="\$STATE_DIR/server.port"
PID_FILE="\$STATE_DIR/server.pid"
STAMP_FILE="\$STATE_DIR/server.stamp"
DIR_FILE="\$STATE_DIR/server.dir"

# Only reuse running server if it matches THIS exact app bundle path AND build stamp;
# otherwise terminate stale background server from older DMG/app versions!
PORT=""
if [ -f "\$PID_FILE" ] && [ -f "\$PORT_FILE" ]; then
  OLD_PID="\$(cat "\$PID_FILE" 2>/dev/null || true)"
  OLD_PORT="\$(cat "\$PORT_FILE" 2>/dev/null || true)"
  OLD_STAMP="\$(cat "\$STAMP_FILE" 2>/dev/null || true)"
  OLD_DIR="\$(cat "\$DIR_FILE" 2>/dev/null || true)"
  if [ -n "\$OLD_PID" ] && kill -0 "\$OLD_PID" 2>/dev/null; then
    if [ "\$OLD_STAMP" = "\$BUILD_STAMP" ] && [ "\$OLD_DIR" = "\$GAME_DIR" ] && [ -n "\$OLD_PORT" ]; then
      PORT="\$OLD_PORT"
    else
      kill "\$OLD_PID" 2>/dev/null || true
      sleep 0.15
    fi
  fi
fi

# Start lightweight local no-cache HTTP server if not running
if [ -z "\$PORT" ]; then
  PYTHON_BIN=""
  for cand in /usr/bin/python3 /opt/homebrew/bin/python3 /usr/local/bin/python3; do
    if [ -x "\$cand" ]; then PYTHON_BIN="\$cand"; break; fi
  done

  if [ -n "\$PYTHON_BIN" ]; then
    PORT="\$("\$PYTHON_BIN" -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1]); s.close()')"
    nohup "\$PYTHON_BIN" -c '
import sys, os, http.server, socketserver
port = int(sys.argv[1])
directory = sys.argv[2]
class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=directory, **kwargs)
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        super().end_headers()
    def log_message(self, fmt, *args):
        pass
with socketserver.TCPServer(("127.0.0.1", port), NoCacheHandler) as httpd:
    httpd.serve_forever()
' "\$PORT" "\$GAME_DIR" >"\$STATE_DIR/server.log" 2>&1 &
    SERVER_PID=\$!
    echo "\$SERVER_PID" > "\$PID_FILE"
    echo "\$PORT" > "\$PORT_FILE"
    echo "\$BUILD_STAMP" > "\$STAMP_FILE"
    echo "\$GAME_DIR" > "\$DIR_FILE"
  else
    osascript -e 'display alert "Settlers II" message "Python 3 is required to run the local game server." as critical'
    exit 1
  fi

  # Wait briefly until HTTP server responds
  for _ in \$(seq 1 25); do
    if curl -fsS "http://127.0.0.1:\$PORT/" >/dev/null 2>&1; then break; fi
    sleep 0.1
  done
fi

URL="http://127.0.0.1:\$PORT/?v=\$BUILD_STAMP"

# Prefer launching in standalone desktop app window (Chrome/Brave/Edge), fallback to default browser!
if [ -d "/Applications/Google Chrome.app" ]; then
  open -na "Google Chrome" --args --app="\$URL" --window-size=1360,860
elif [ -d "/Applications/Brave Browser.app" ]; then
  open -na "Brave Browser" --args --app="\$URL" --window-size=1360,860
elif [ -d "/Applications/Microsoft Edge.app" ]; then
  open -na "Microsoft Edge" --args --app="\$URL" --window-size=1360,860
else
  open "\$URL"
fi
LAUNCHER

chmod +x "$APP_DIR/Contents/MacOS/SettlersII"

# 5. Add standard Applications shortcut inside DMG
ln -s /Applications "$BUILD_DIR/Applications"

if [ "$STAGE_ONLY" = "--stage-only" ]; then
  echo "Staged $APP_DIR successfully."
  exit 0
fi

hdiutil create \
  -volname "$APP_NAME" \
  -srcfolder "$BUILD_DIR" \
  -ov \
  -format UDZO \
  "$DMG_OUT"

echo "Successfully built: $DMG_OUT"
ls -lh "$DMG_OUT"
