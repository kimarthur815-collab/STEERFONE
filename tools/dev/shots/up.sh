#!/bin/bash
# 묶고 시험용 복사본을 새로 고침
export ESBUILD=/home/claude/tools/node_modules/esbuild/lib/main.js
cd /home/claude/steerfone && python3 tools/stamp.py | tail -1 && SNAP=/home/claude/work/snap bash tools/dev/snap.sh
curl -s -o /dev/null http://127.0.0.1:9000/ || (cd /home/claude/tools && nohup npx peerjs --port 9000 --host 127.0.0.1 > /home/claude/work/peer.log 2>&1 &)
sleep 1; curl -s -o /dev/null -w "peer %{http_code}\n" http://127.0.0.1:9000/
