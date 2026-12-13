#!/usr/bin/env bash
set -euo pipefail
base=/opt/gameparty-admin
release="$base/releases/20261206-01"
test -x "$base/runtime/bin/node"
tar -xzf "$base/gameparty-admin-release.tar.gz" -C "$release"
chown -R root:root "$release"
chown -R gameparty-admin:gameparty-admin /var/lib/gameparty-admin
chmod 700 /var/lib/gameparty-admin
chmod 600 /var/lib/gameparty-admin/*.json
ln -sfn "$release" "$base/current"
install -m 644 "$base/gameparty-admin.service" /etc/systemd/system/gameparty-admin.service
systemctl daemon-reload
systemctl enable --now gameparty-admin.service
for attempt in $(seq 1 20); do
    if curl -fsS -H 'Host: gameparty.lpxz.work' http://127.0.0.1:4310/api/auth/session; then break; fi
    sleep 1
done
systemctl is-active --quiet gameparty-admin.service
cp /etc/nginx/conf.d/gameparty.lpxz.work.conf "$base/http-bootstrap.backup.conf"
install -m 644 "$base/gameparty.lpxz.work.conf" /etc/nginx/conf.d/gameparty.lpxz.work.conf
if nginx -t; then systemctl reload nginx; else
    cp "$base/http-bootstrap.backup.conf" /etc/nginx/conf.d/gameparty.lpxz.work.conf
    exit 1
fi
systemctl is-enabled gameparty-admin.service
systemctl is-active gameparty-admin.service
