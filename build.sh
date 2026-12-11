#!/bin/bash
set -e
cd "$(dirname "$0")"
V=$(date +%s)
rm -rf dist && mkdir -p dist/free dist/pro
for f in index.html styles.css app.js manifest.webmanifest icon.svg; do
  cp src/$f dist/free/$f
  cp src/$f dist/pro/$f
done
python3 - "$V" <<'PY'
import sys, re
v = sys.argv[1]
p='dist/pro/index.html'
s=open(p).read()
s=s.replace('<script src="app.js"></script>','<script>window.COB_PRO=true;</script>\n<script src="app.js"></script>')
open(p,'w').write(s)
for p in ('dist/free/index.html','dist/pro/index.html'):
    s=open(p).read()
    s=s.replace('href="styles.css"','href="styles.css?v=%s"'%v).replace('src="app.js"','src="app.js?v=%s"'%v)
    open(p,'w').write(s)
PY
(cd dist/pro && zip -qr ../cake-order-book-full.zip .)
echo "built $V"
