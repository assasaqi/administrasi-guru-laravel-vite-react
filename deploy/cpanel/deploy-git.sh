#!/usr/bin/env bash
# Deploy update dari Git di server cPanel.
# Pemakaian:
#   bash deploy/cpanel/deploy-git.sh
# Jika document root memakai public_html (Skenario B):
#   PUBLIC_HTML=~/public_html bash deploy/cpanel/deploy-git.sh
# Jika PHP 8.3 memakai path khusus:
#   PHP_BIN=/usr/local/bin/php8.3 bash deploy/cpanel/deploy-git.sh
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PHP_BIN="${PHP_BIN:-php}"
PUBLIC_HTML="${PUBLIC_HTML:-}"

cd "$APP_DIR"

echo ">> Menarik update dari Git..."
git pull --ff-only origin main

echo ">> Membersihkan penanda dev dan cache Laravel..."
rm -f public/hot
"$PHP_BIN" artisan optimize:clear

echo ">> Menjalankan migrasi database..."
"$PHP_BIN" artisan migrate --force

if [ -n "$PUBLIC_HTML" ]; then
  echo ">> Menyalin aset build ke $PUBLIC_HTML..."
  mkdir -p "$PUBLIC_HTML/build"
  cp -a public/build/. "$PUBLIC_HTML/build/"
  cp -a public/logo-horizontal.png public/logo-vertical.png "$PUBLIC_HTML/"
fi

echo ">> Menyimpan cache produksi..."
"$PHP_BIN" artisan config:cache
"$PHP_BIN" artisan route:cache
"$PHP_BIN" artisan view:cache

echo ">> Deploy selesai."
