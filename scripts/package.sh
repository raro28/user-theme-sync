#!/usr/bin/env bash
# Package a built dist/ for release.
#   package.sh VERSION
# Produces:
#   user-theme-sync-VERSION.tar.gz  dir user-theme-sync@ekthor/ (dist files + LICENSE + README.md)
#   user-theme-sync-VERSION.zip     same files at the zip root (gnome-extensions install)
set -euo pipefail

VERSION="${1:?usage: package.sh VERSION}"
UUID="user-theme-sync@ekthor"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STAGE="$(mktemp -d)"
trap 'rm -rf -- "$STAGE"' EXIT

mkdir -p "$STAGE/$UUID/schemas"
cp "$ROOT"/dist/{extension.js,prefs.js,metadata.json} "$ROOT"/LICENSE "$ROOT"/README.md "$STAGE/$UUID/"
cp "$ROOT"/dist/schemas/{*.gschema.xml,gschemas.compiled} "$STAGE/$UUID/schemas/"

tar czf "$ROOT/user-theme-sync-$VERSION.tar.gz" -C "$STAGE" "$UUID"
rm -f "$ROOT/user-theme-sync-$VERSION.zip"
( cd "$STAGE/$UUID" && zip -qr "$ROOT/user-theme-sync-$VERSION.zip" . )
echo "packaged user-theme-sync-$VERSION.{tar.gz,zip}"
