#!/usr/bin/env bash
# usage: scripts/gjs-check.sh <script.js> [args...]
# Runs a gjs GTK script on a private gtk4-broadwayd display: own XDG_RUNTIME_DIR and HOME (temp
# dirs), web front end on a unix socket in it, memory GSettings backend. The user's display, dconf
# and config dirs are not used. Exit status is the script's.
set -eu
script="$(realpath "$1")"
shift
tmp="$(mktemp -d)"
chmod 700 "$tmp"
display=":$((RANDOM % 900 + 100))"
cleanup() { kill "$daemon" 2>/dev/null || true; wait "$daemon" 2>/dev/null || true; rm -rf "$tmp"; }
env -i PATH="$PATH" XDG_RUNTIME_DIR="$tmp" gtk4-broadwayd --unixsocket "$tmp/http.sock" "$display" >"$tmp/broadwayd.log" 2>&1 &
daemon=$!
trap cleanup EXIT
for _ in $(seq 50); do
  [ -S "$tmp/broadway${display#:}.socket" ] && break
  sleep 0.1
done
env -i PATH="$PATH" HOME="$tmp" XDG_RUNTIME_DIR="$tmp" XDG_CONFIG_HOME="$tmp/config" XDG_CACHE_HOME="$tmp/cache" \
  GDK_BACKEND=broadway BROADWAY_DISPLAY="$display" GSETTINGS_BACKEND=memory GTK_A11Y=none NO_AT_BRIDGE=1 \
  gjs -m "$script" "$@"
