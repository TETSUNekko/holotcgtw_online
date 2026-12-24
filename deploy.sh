#!/bin/bash

# === HoloTCG GitHub Pages 一鍵部署腳本 ===

echo "🛠️ [1/5] 建立 dist"
npm run --prefix client build || { echo "❌ 建置失敗，停止部署"; exit 1; }

echo "📂 [2/5] 進入 dist 資料夾"
cd client/dist
set -e  # 之後任何一步失敗就停止，不會誤報部署完成
# 專案放在隨身碟時，不加 safe.directory git 會拒絕執行
g() { git -c safe.directory='*' "$@"; }

echo "🔧 [3/5] 初始化 git repo"
g init
g checkout -B gh-pages
g remote remove origin 2>/dev/null || true
g remote add origin https://github.com/TETSUNekko/holotcgtw.git

echo "📦 [4/5] 加入檔案並 Commit"
g add .
g commit -m "🚀 Deploy $(date '+%Y-%m-%d %H:%M:%S')"

echo "📤 [5/5] 推送 gh-pages（--force）"
g push -f origin gh-pages

echo "✅ 部署完成！請查看 👉 https://tetsunekko.github.io/holotcgtw"
