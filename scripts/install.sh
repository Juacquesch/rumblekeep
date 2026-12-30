#!/bin/bash
# Builds from this folder and puts the app in Applications, for trying your tweaks.
# Your save is kept. usage: bash scripts/install.sh
set -euo pipefail
cd "$(dirname "$0")/.."

if pgrep -xq Rumblekeep; then
  echo "Quit Rumblekeep first, then run this again." >&2
  exit 1
fi
bash scripts/build.sh
DEST="/Applications"
[[ -w "$DEST" ]] || DEST="$HOME/Applications"
mkdir -p "$DEST"
rm -rf "$DEST/Rumblekeep.app"
ditto build/Rumblekeep.app "$DEST/Rumblekeep.app"
echo "Installed $DEST/Rumblekeep.app"
