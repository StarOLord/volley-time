#!/usr/bin/env bash
# Рендер картинок бота из src/*.html в PNG (нужен Google Chrome).
set -euo pipefail
cd "$(dirname "$0")"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
SRC="file://$PWD/src"

shot() { # <файл> <ширина> <высота> <масштаб> <url>
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files \
    --virtual-time-budget=2000 --force-device-scale-factor="$4" \
    --window-size="$2,$3" --screenshot="$PWD/$1" "$5" >/dev/null 2>&1
  echo "→ $1"
}

shot avatar-prod.png        640  640 1   "$SRC/avatar.html"
shot avatar-staging.png     640  640 1   "$SRC/avatar.html?env=staging"
# Баннер приветствия бот отправляет сам — он лежит в образе бэкенда
shot ../../backend/assets/bot/banner-prod.png    1280 720 1 "$SRC/banner.html"
shot ../../backend/assets/bot/banner-staging.png 1280 720 1 "$SRC/banner.html?env=staging"
shot description-prod.png    1280 720 0.5 "$SRC/banner.html"
shot description-staging.png 1280 720 0.5 "$SRC/banner.html?env=staging"

# Бот поддержки
shot support-avatar-prod.png          640  640 1   "$SRC/support-avatar.html"
shot support-avatar-staging.png       640  640 1   "$SRC/support-avatar.html?env=staging"
shot support-description-prod.png     1280 720 0.5 "$SRC/support-banner.html"
shot support-description-staging.png  1280 720 0.5 "$SRC/support-banner.html?env=staging"
