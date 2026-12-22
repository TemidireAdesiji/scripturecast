#!/bin/sh
# Builds every package into release/. On Linux this needs wine, zip and rcodesign (set RCODESIGN). Without a certificate the packages are not signed by a known publisher.
set -e; V=$(node -p "require('./app.config.json').version"); N=$(node -p "require('./app.config.json').name"); npx tsc; npm run -s build; rm -rf release; mkdir release
for t in linux-x64 win32-x64 darwin-arm64 darwin-x64; do node tools/pack.mjs $t & done; wait
for a in arm64 x64; do ( [ $a = arm64 ] && k=apple-silicon || k=intel; cd out/$N-darwin-$a; "${RCODESIGN:-rcodesign}" sign $N.app >/dev/null 2>&1; zip -qry -5 ../../release/$N-$V-mac-$k.zip $N.app ) & done; wait
ELECTRON_BUILDER_COMPRESSION_LEVEL=5 npx electron-builder --win nsis --x64 --prepackaged out/$N-win32-x64 --config electron-builder.config.cjs; rm -f release/builder-debug.yml release/*.yml release/*.nsis.7z; ls -la release
