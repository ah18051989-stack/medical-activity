#!/bin/bash
cd /workspace/medical-activity
rm -rf /tmp/restore-test
mkdir -p /tmp/restore-test
node scripts/restore-backup.mjs /workspace/backups/medactivity-2026-12-22 --sqlite /tmp/restore-test/restored.db 2>&1 | grep -v "ExperimentalWarning\|trace-warnings" | tail -12
