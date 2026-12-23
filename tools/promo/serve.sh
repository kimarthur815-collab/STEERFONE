#!/bin/bash
# 촬영용 복사본 (저장소는 그대로): main.js 끝에 안쪽 함수 몇 개를 밖으로 꺼내 둠 → 8126
D=$(cd "$(dirname "$0")" && pwd); R=$(cd "$D/../.." && pwd); SNAP=/tmp/steerfone-film
rm -rf "$SNAP.new"; mkdir -p "$SNAP.new" "$SNAP"; tar --exclude=.git --exclude=node_modules -C "$R" -cf - . | tar -xf - -C "$SNAP.new"; rm -rf "${SNAP:?}"/*; mv "$SNAP.new"/* "$SNAP"/; rm -rf "$SNAP.new"
cat >> $SNAP/js/main.js <<'J'
import * as THREE_ALL from 'three'; window.__three = THREE_ALL;
window.__fx = { beginRace, setOthers, allCars, others, Car, LIVERIES, show, lightsOut, viewOf, ST, SM: SMS[0], JC: { done: JDONE }, MIX, Damage, OFF, FX, hud, kickHit, swapStart, get screen() { return screen; }, set tod(v) { todMax = v; } };
J
(cd $SNAP && ESBUILD=${ESBUILD:-$R/node_modules/esbuild/lib/main.js} node tools/build.mjs >/dev/null) # (게임은 dist를 엶)
curl -s -o /dev/null localhost:8126/index.html || (cd $SNAP && nohup python3 -m http.server 8126 --bind 127.0.0.1 >/dev/null 2>&1 &)
sleep 1; curl -s -o /dev/null -w "8126: %{http_code}\n" localhost:8126/index.html
