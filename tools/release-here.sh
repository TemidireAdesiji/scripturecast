#!/bin/sh
# Makes the packages for this computer's own system into release/. Used by .github/workflows/release.yml.
# sh tools/release-here.sh win32-x64            on Windows
# sh tools/release-here.sh darwin-arm64 darwin-x64   on a Mac
set -e; V=$(node -p "require('./app.config.json').version"); N=$(node -p "require('./app.config.json').name"); rm -rf release; mkdir release
for t in "$@"; do
  node tools/pack.mjs "$t"
  case $t in
    win32-x64) npx electron-builder --win nsis --x64 --prepackaged "out/$N-win32-x64" --config electron-builder.config.cjs --publish never; rm -f release/*.yml release/*.yaml release/*.blockmap release/*.7z ;;
    darwin-*) k=intel; [ "$t" = darwin-arm64 ] && k=apple-silicon; A="out/$N-$t/$N.app"
      codesign --force --deep --sign - "$A"; codesign --verify --deep "$A"; ditto -c -k --keepParent "$A" "release/$N-$V-mac-$k.zip" ;;
  esac
done
ls -l release
