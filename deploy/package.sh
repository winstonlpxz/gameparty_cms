#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
npm run check
COPYFILE_DISABLE=1 tar -czf "${1:-gameparty-admin-release.tar.gz}" dist server package.json node_modules/pngjs
