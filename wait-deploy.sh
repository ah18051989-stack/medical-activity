#!/bin/bash
cd /workspace/medical-activity
KEY=$(cat /home/sandbox/.vault/render-api-key-ahmed-hosny-1e71ea/password)
for i in 1 2 3 4 5 6; do
  S=$(curl -s "https://api.render.com/v1/services/srv-dcj74pmgekts7390167g/deploys/dep-dckbnnl6e07s73fh3lng" -H "Authorization: Bearer $KEY" | python3 -c "import sys,json; print(json.load(sys.stdin).get('status'))")
  echo "$i $S"
  case "$S" in live|build_failed|canceled) break;; esac
  sleep 18
done
