#!/bin/bash
# Publishes the version in VERSION as a GitHub release. Installed copies then offer
# it under Settings > Updates.
#
#   1. put the new number in VERSION
#   2. add a "## <number>" section to CHANGELOG.md (these are the release notes)
#   3. commit
#   4. bash scripts/release.sh
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION="$(tr -d ' \n' < VERSION)"
TAG="v$VERSION"
fail() { echo "release: $*" >&2; exit 1; }

[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail "VERSION must look like 1.2.3"
[[ -z "$(git status --porcelain)" ]] || fail "commit your changes first"
if gh release view "$TAG" >/dev/null 2>&1; then fail "$TAG is already released: raise VERSION"; fi

NOTES="$(mktemp)"
awk -v want="## $VERSION" '
  /^## / { if (found) exit; found = ($0 == want || index($0, want " ") == 1); next }
  found { print }
' CHANGELOG.md > "$NOTES"
grep -q '[^[:space:]]' "$NOTES" || fail "add a '## $VERSION' section to CHANGELOG.md"

node --test tests/*.test.js
bash scripts/package.sh
bash scripts/selftest.sh build/selftest.png

# Over HTTPS this uses the gh login; over SSH your key, as usual.
git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push origin HEAD
gh release create "$TAG" "dist/Rumblekeep-$VERSION.dmg" "dist/Rumblekeep-$VERSION.zip" dist/SHA256SUMS.txt \
  --target "$(git rev-parse HEAD)" --title "Rumblekeep $VERSION" --notes-file "$NOTES"
git fetch --quiet --tags origin
rm -f "$NOTES"
echo "Released $TAG"
