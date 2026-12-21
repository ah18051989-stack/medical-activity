#!/bin/bash
set -e
cd /workspace/medical-activity
git add -A
git -c user.email=dev@local -c user.name=dev commit -q -m "شاشات على جداول تجميع: act_agg_* بدل الحساب على 1.15 مليون صف" || true
TOKEN=$(cat /home/sandbox/.vault/github-token-ahmed-hosny-37d92f/password)
git push "https://${TOKEN}@github.com/ah18051989-stack/medical-activity.git" HEAD:main 2>&1 | tail -2
KEY=$(cat /home/sandbox/.vault/render-api-key-ahmed-hosny-1e71ea/password)
curl -s -X POST "https://api.render.com/v1/services/srv-dcj74pmgekts7390167g/deploys" -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" -d '{"clearCache":"do_not_clear"}' | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('id'), d.get('status'))"
