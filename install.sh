#!/usr/bin/env bash
# Install the user-theme-sync@ekthor GNOME extension by symlinking (default) or copying dist/
# (built from TypeScript; the build also compiles the GSettings schema into dist/schemas)
# into the user extensions dir, then enabling it.
#   install.sh              symlink + enable
#   install.sh --copy       copy instead of symlink
#   install.sh --uninstall  disable + remove
set -euo pipefail

UUID="user-theme-sync@ekthor"
ROOT="$(cd "$(dirname "$0")" && pwd)"
SRC="$ROOT/dist"
DEST="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$UUID"

mode="symlink"
case "${1:-}" in
  --copy)      mode="copy" ;;
  --uninstall) mode="uninstall" ;;
  "")          ;;
  *) echo "usage: install.sh [--copy|--uninstall]" >&2; exit 1 ;;
esac

if [ "$mode" = "uninstall" ]; then
  gnome-extensions disable "$UUID" 2>/dev/null || true
  rm -rf -- "$DEST"
  echo "uninstalled $UUID"
  exit 0
fi

# Build dist/ (bundles + metadata.json + compiled schemas) before installing.
( cd "$ROOT" && npm ci && npm run build )

mkdir -p "$(dirname "$DEST")"
rm -rf -- "$DEST"
if [ "$mode" = "copy" ]; then
  cp -r "$SRC" "$DEST"
else
  ln -s "$SRC" "$DEST"
fi
echo "installed $UUID ($mode) -> $DEST"

gnome-extensions enable "$UUID" 2>/dev/null \
  && echo "enabled." \
  || echo "Could not enable yet. On Wayland, log out and back in, then run: gnome-extensions enable $UUID"
