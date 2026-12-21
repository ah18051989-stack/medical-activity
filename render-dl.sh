#!/bin/bash
set -e
SRC="${1:-/downloads/ولادات-ميدرايت-بيان-الموافقات-2026-12-20-workid-card.xlsx}"
rm -rf /tmp/dlx
mkdir -p /tmp/dlx
cp "$SRC" /tmp/dlx/dl.xlsx
cd /tmp/dlx
timeout 100 soffice --headless --convert-to pdf dl.xlsx >/dev/null 2>&1 || true
pdftoppm -png -r 90 -f 1 -l 1 /tmp/dlx/dl.pdf /tmp/dlx/p1 || true
pdftoppm -png -r 90 -f 2 -l 2 /tmp/dlx/dl.pdf /tmp/dlx/p2 || true
ls /tmp/dlx
