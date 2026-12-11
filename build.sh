#!/bin/bash
set -e
cd "$(dirname "$0")"
rm -rf dist && mkdir -p dist/free dist/pro
for f in index.html styles.css app.js manifest.webmanifest icon.svg; do
  cp src/$f dist/free/$f
  cp src/$f dist/pro/$f
done
# pro build: set the PRO flag before app.js loads
python3 - <<'PY'
import re
p='dist/pro/index.html'
s=open(p).read()
s=s.replace('<script src="app.js"></script>','<script>window.COB_PRO=true;</script>\n<script src="app.js"></script>')
open(p,'w').write(s)
PY
(cd dist/pro && zip -qr ../cake-order-book-full.zip .)
echo "built:"; ls -la dist dist/pro | sed -n 1,20p
