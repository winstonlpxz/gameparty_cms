#!/usr/bin/env bash
set -euo pipefail
base=/opt/gameparty-admin
release_name=${1:?release name required}
case "$release_name" in *[!a-zA-Z0-9_-]*|'') echo 'Invalid release name' >&2; exit 1;; esac
release="$base/releases/$release_name"
test ! -e "$release"
previous=$(readlink -f "$base/current")
umask 077
install -d -m 700 "$base/backups"
tar -czf "$base/backups/data-before-$release_name.tar.gz" -C /var/lib/gameparty-admin .
install -d -m 755 "$release"
tar -xzf "$base/$release_name.tar.gz" -C "$release"
chown -R root:root "$release"
find "$release" -type d -exec chmod 755 {} +
find "$release" -type f -exec chmod 644 {} +
runuser -u gameparty-admin -- /opt/gameparty-admin/runtime/bin/node --check "$release/server/index.mjs"
ln -sfn "$release" "$base/current"
systemctl restart gameparty-admin
healthy=0
for attempt in $(seq 1 20); do
 if curl -fsS -H 'Host: gameparty.lpxz.work' http://127.0.0.1:4310/api/auth/session >/dev/null; then healthy=1; break; fi
 sleep 1
done
if [ "$healthy" != 1 ]; then
 ln -sfn "$previous" "$base/current"
 systemctl restart gameparty-admin
 echo 'New version failed health check; code rolled back, data backup retained.' >&2
 exit 1
fi
systemctl is-active gameparty-admin
curl -fsS -H 'Host: gameparty.lpxz.work' http://127.0.0.1:4310/catalog/current.json | /opt/gameparty-admin/runtime/bin/node -e 'let raw="";process.stdin.on("data",c=>raw+=c);process.stdin.on("end",()=>{const x=JSON.parse(raw);console.log("Catalog version",x.version,"games",x.games.length)})'
