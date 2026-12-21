#!/bin/sh
set -eu
cd "$(dirname "$0")"
dest="ORBIT.app/Contents"
mkdir -p "$dest/MacOS" "$dest/Resources"
swiftc -parse-as-library -module-cache-path "${TMPDIR:-/tmp}/orbit-swift-cache" -O ORBIT.swift -o "$dest/MacOS/ORBIT"
cp ORBIT.html "$dest/Resources/"
cat > "$dest/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleName</key><string>ORBIT</string>
<key>CFBundleIdentifier</key><string>app.exenos.deepscience.orbitchat</string>
<key>CFBundleExecutable</key><string>ORBIT</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>CFBundleVersion</key><string>1</string>
<key>CFBundleIconFile</key><string>ORBIT.icns</string>
<key>LSMinimumSystemVersion</key><string>26.0</string>
<key>NSHighResolutionCapable</key><true/>
</dict></plist>
PLIST
if [ -f ORBIT.icns ]; then cp ORBIT.icns "$dest/Resources/"; fi
plutil -lint "$dest/Info.plist"
codesign --force --sign - ORBIT.app
codesign --verify --strict ORBIT.app
