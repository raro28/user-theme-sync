#!/usr/bin/env bash
# Package a built dist/ for release. dist/ is copied wholesale; `npm run build` cleans it first.
#   package.sh VERSION
# Produces:
#   user-theme-sync-VERSION.tar.gz  dir user-theme-sync@ekthor/ (all of dist/ + LICENSE + README.md)
#   user-theme-sync-VERSION.zip     same files at the zip root (gnome-extensions install)
set -euo pipefail

VERSION="${1:?usage: package.sh VERSION}"
UUID="user-theme-sync@ekthor"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STAGE="$(mktemp -d)"
trap 'rm -rf -- "$STAGE"' EXIT

for f in extension.js prefs.js metadata.json schemas/gschemas.compiled; do
  [ -f "$ROOT/dist/$f" ] || { echo "package.sh: dist/$f missing; run npm run build" >&2; exit 1; }
done

mkdir -p "$STAGE/$UUID"
cp -r "$ROOT"/dist/. "$STAGE/$UUID/"
cp "$ROOT"/LICENSE "$ROOT"/README.md "$STAGE/$UUID/"

tar czf "$ROOT/user-theme-sync-$VERSION.tar.gz" -C "$STAGE" "$UUID"
rm -f "$ROOT/user-theme-sync-$VERSION.zip"
( cd "$STAGE/$UUID" && zip -qr "$ROOT/user-theme-sync-$VERSION.zip" . )
echo "packaged user-theme-sync-$VERSION.{tar.gz,zip}"
