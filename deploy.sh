#!/usr/bin/env bash
# Run on the VPS (cjoe@67.38.45.238) from this repo checkout: ./deploy.sh
# Pulls the latest index.html from GitHub and copies it into the nginx webroot.
set -euo pipefail
cd "$(dirname "$0")"
if [ -d .git ] && [ "${1:-}" != "--no-pull" ]; then
  git pull --ff-only || echo "git pull failed; deploying the local copy anyway"
fi
install -m 644 index.html /var/www/common-joe.com/radio/index.html
echo "deployed sha256 $(sha256sum index.html | cut -c1-12) -> https://radio.common-joe.com"
