#!/bin/bash
cd /workspace/medical-activity
rm -rf /tmp/clean-test
mkdir -p /tmp/clean-test
node scripts/init-clean-db.mjs --sqlite /tmp/clean-test/clean.db --seed-from /workspace/backups/medactivity-2026-12-22 --file /tmp/unified-sample.csv --contract DELTA 2>&1 | grep -v "ExperimentalWarning\|trace-warnings" | tail -30
