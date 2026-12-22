#!/bin/sh
set -eu

# Keep the entry point at the archive root. Stream a new archive so older
# hashed assets cannot linger after rebuilding.
mkdir -p release
cd dist
test -s index.html
zip -Xqr - index.html assets models textures audio title.webp double-shift.svg NOTICES.txt > ../release/double-shift-web.zip
unzip -tq ../release/double-shift-web.zip
