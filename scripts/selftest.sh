#!/bin/bash
# Launches the built app, lets it check itself and saves a picture of a battle.
# usage: bash scripts/selftest.sh [picture.png]
set -euo pipefail
cd "$(dirname "$0")/.."
PICTURE="${1:-build/selftest.png}"
DATA="$(mktemp -d)"
build/Rumblekeep.app/Contents/MacOS/Rumblekeep --selftest "$PICTURE" --data-dir "$DATA" > "$DATA/out" 2>&1 &
PID=$!
for _ in $(seq 1 90); do kill -0 "$PID" 2>/dev/null || break; sleep 1; done
if kill -0 "$PID" 2>/dev/null; then kill "$PID"; echo "Self-test timed out"; fi
wait "$PID" 2>/dev/null || true
cat "$DATA/out"
grep -q '^SELFTEST .*"booted":true' "$DATA/out"
# Aiming with a real mouse: a click must not fire and a drag must.
grep -q '^SELFTEST-MOUSE clickHolds=true dragFires=true$' "$DATA/out"
