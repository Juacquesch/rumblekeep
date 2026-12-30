#!/bin/bash
# Builds build/Rumblekeep.app (Apple silicon and Intel). Needs only Apple's command
# line tools. usage: bash scripts/build.sh
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION="$(tr -d ' \n' < VERSION)"
APP="build/Rumblekeep.app"
rm -rf "$APP" build/obj
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" build/obj

echo "Compiling $VERSION…"
for arch in arm64 x86_64; do
  swiftc -swift-version 5 -O -target "$arch-apple-macos13.0" \
    -o "build/obj/Rumblekeep-$arch" mac/Sources/*.swift
done
lipo -create build/obj/Rumblekeep-arm64 build/obj/Rumblekeep-x86_64 -output "$APP/Contents/MacOS/Rumblekeep"

sed "s/@VERSION@/$VERSION/g" mac/Info.plist > "$APP/Contents/Info.plist"
cp -R web "$APP/Contents/Resources/web"
find "$APP/Contents/Resources" -name '.DS_Store' -delete

swift scripts/makeicon.swift build/obj/AppIcon.iconset
iconutil -c icns build/obj/AppIcon.iconset -o "$APP/Contents/Resources/AppIcon.icns"

# Ad-hoc signature: seals the bundle so the updater can tell it is intact.
codesign --force --sign - --timestamp=none "$APP"
codesign --verify --deep --strict "$APP"
echo "Built $APP ($VERSION)"
