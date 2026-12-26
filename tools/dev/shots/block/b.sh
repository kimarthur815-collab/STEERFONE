#!/bin/bash
# 문법 보기 → 시험용 묶음 (안 되면 멈춤)
cd /home/claude/steerfone; for f in js/*.js js/block/*.js js/env/*.js js/ult/*.js; do node --check $f 2>/tmp/chk.txt || { echo "문법: $f"; head -6 /tmp/chk.txt; exit 1; }; done
cd /home/claude/work/ult && timeout 280 bash dev.sh > /tmp/dev.log 2>&1 < /dev/null; grep -q "ERROR" /tmp/dev.log && { head -8 /tmp/dev.log; exit 1; }; tail -1 /tmp/dev.log
