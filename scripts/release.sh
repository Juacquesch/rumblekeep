#!/bin/bash
# Publishes the version in VERSION as a GitHub release. Installed copies then offer
# it under Settings > Updates.
#
#   1. put the new number in VERSION
#   2. add a "## <number>" section to CHANGELOG.md (these are the release notes)
#   3. commit
#   4. bash scripts/release.sh
#
# Needs the signing key that matches mac/Sources/UpdateKey.swift. It is looked for in
# ~/.config/rumblekeep/update-signing.key, or wherever RUMBLEKEEP_SIGNING_KEY points.
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION="$(tr -d ' \n' < VERSION)"
TAG="v$VERSION"
fail() { echo "release: $*" >&2; exit 1; }

[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail "VERSION must look like 1.2.3"
[[ -z "$(git status --porcelain)" ]] || fail "commit your changes first"
if gh release view "$TAG" >/dev/null 2>&1; then fail "$TAG is already released: raise VERSION"; fi

KEY="${RUMBLEKEEP_SIGNING_KEY:-$HOME/.config/rumblekeep/update-signing.key}"
PUBLIC="$(sed -n 's/.*static let publicKey = "\(.*\)".*/\1/p' mac/Sources/UpdateKey.swift)"
[[ -f "$KEY" ]] || fail "no signing key at $KEY (see README)"
[[ "$(swift scripts/sign.swift public "$KEY")" == "$PUBLIC" ]] ||
  fail "this key does not match mac/Sources/UpdateKey.swift: installed games would refuse the update"

NOTES="$(mktemp)"
awk -v want="## $VERSION" '
  /^## / { if (found) exit; found = ($0 == want || index($0, want " ") == 1); next }
  found { print }
' CHANGELOG.md > "$NOTES"
grep -q '[^[:space:]]' "$NOTES" || fail "add a '## $VERSION' section to CHANGELOG.md"

node --test tests/*.test.js
bash scripts/package.sh
bash scripts/selftest.sh build/selftest.png

ZIP="dist/Rumblekeep-$VERSION.zip"
swift scripts/sign.swift sign "$KEY" "$ZIP" > "$ZIP.sig"
swift scripts/sign.swift verify "$PUBLIC" "$ZIP" "$ZIP.sig"

# Over HTTPS this uses the gh login; over SSH your key, as usual.
git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push origin HEAD
gh release create "$TAG" "dist/Rumblekeep-$VERSION.dmg" "$ZIP" "$ZIP.sig" dist/SHA256SUMS.txt \
  --target "$(git rev-parse HEAD)" --title "Rumblekeep $VERSION" --notes-file "$NOTES"
git fetch --quiet --tags origin
rm -f "$NOTES"
echo "Released $TAG"
