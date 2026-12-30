#!/bin/bash
# Builds the app and the two downloads: a .dmg for people, a .zip for the updater.
# usage: bash scripts/package.sh
set -euo pipefail
cd "$(dirname "$0")/.."

bash scripts/build.sh
VERSION="$(tr -d ' \n' < VERSION)"
rm -rf dist
mkdir -p dist

ditto -c -k --norsrc --noextattr --keepParent build/Rumblekeep.app "dist/Rumblekeep-$VERSION.zip"

STAGE="$(mktemp -d)"
ditto build/Rumblekeep.app "$STAGE/Rumblekeep.app"
ln -s /Applications "$STAGE/Applications"
hdiutil create -quiet -volname "Rumblekeep" -srcfolder "$STAGE" -ov -format UDZO "dist/Rumblekeep-$VERSION.dmg"
rm -rf "$STAGE"

(cd dist && shasum -a 256 Rumblekeep-* > SHA256SUMS.txt)
echo "Packaged:"
ls -lh dist
