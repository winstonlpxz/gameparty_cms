#!/usr/bin/env bash
set -euo pipefail
base=/opt/gameparty-admin
id gameparty-admin >/dev/null 2>&1 || useradd --system --user-group --home-dir "$base" --shell /usr/sbin/nologin gameparty-admin
install -d -m 755 "$base/releases/20261206-01"
install -d -o gameparty-admin -g gameparty-admin -m 700 /var/lib/gameparty-admin
if [ ! -x "$base/runtime/bin/node" ]; then
    scratch=$(mktemp -d)
    trap 'rm -rf "$scratch"' EXIT
    curl -fsSL --connect-timeout 15 --max-time 180 https://nodejs.org/dist/v24.23.0/node-v24.23.0-linux-x64.tar.xz -o "$scratch/node.tar.xz"
    printf '%s  %s\n' '2fc22187ff0f84142061112bb34fa8e1f5161172f0735b8aa98ba45917fa2369' "$scratch/node.tar.xz" | sha256sum --check -
    mkdir -p "$base/runtime"
    tar -xJf "$scratch/node.tar.xz" -C "$base/runtime" --strip-components=1
fi
"$base/runtime/bin/node" --version
