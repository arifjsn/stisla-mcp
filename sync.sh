#!/bin/sh
# Pull latest Stisla docs/source and rebuild data.json. Requires network + git.
set -e
cd "$(dirname "$0")"
if [ -d repo/.git ]; then
  git -C repo pull --ff-only
else
  rm -rf repo
  git clone --depth 1 https://github.com/arifjsn/stisla repo
fi
node build-data.mjs
node build-recipes.mjs

node build-site.mjs
