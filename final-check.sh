#!/bin/bash
cd /workspace/medical-activity
DB_PATH=/tmp/clean-test/clean.db node scripts/rebuild-aggregates.mjs --verify 2>&1 | grep -v "ExperimentalWarning\|trace-warnings" | tail -14
echo "--- restored db check"
node check-restored.mjs 2>&1 | grep -v "ExperimentalWarning\|trace-warnings" | tail -3
