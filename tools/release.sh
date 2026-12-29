#!/bin/bash
# 打包公開版到 release/：只放執行需要的檔案。
#   bash tools/release.sh            不附三張授權未確認的圖（少了圖，畫面上那幾面海報就不掛）
#   bash tools/release.sh --images   已取得授權後，連同圖片一起放
# 不會放進去的：docs/（含 Google 衛星底圖）、baseline/、compare.html、test/、tools/
set -eu
cd "$(dirname "$0")/.."
[ -e release ] && { echo "release/ 已經存在，請先移走再執行"; exit 1; }
mkdir -p release/assets
cp -r src vendor scan release/
grep -v 'href="./compare.html"' index.html > release/index.html
for f in assets/*; do
  case "$(basename "$f")" in world-map.jpg|ai-mural.jpg|ai-sign.jpg) [ "${1:-}" = "--images" ] && cp "$f" release/assets/ || echo "未附：$f（授權待確認）" ;; *) cp -r "$f" release/assets/ ;; esac
done
echo "完成：release/（$(du -sh release | cut -f1)）"
