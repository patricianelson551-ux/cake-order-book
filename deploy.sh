#!/bin/bash
set -e
cd "$(dirname "$0")"
./build.sh > /dev/null
rm -rf /tmp/free-build && cp -r dist/free /tmp/free-build
mkdir -p /tmp/free-build/dashboard && cp dashboard/index.html dashboard/data.json /tmp/free-build/dashboard/
git add -A && git -c user.email=patricianelson551@gmail.com -c user.name="Cake Order Book" commit -qm "update ${1:-source}" || true
git push -q origin main
git checkout -q gh-pages
git rm -rf . -q
cp -r /tmp/free-build/. .
touch .nojekyll
git add -A
git -c user.email=patricianelson551@gmail.com -c user.name="Cake Order Book" commit -qm "deploy $(date -u +%FT%TZ)"
git push -q origin gh-pages
git checkout -q main
echo "deployed"
