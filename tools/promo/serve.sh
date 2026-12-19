#!/bin/bash
# 촬영용 복사본 (저장소는 그대로): main.js 끝에 안쪽 함수 몇 개를 밖으로 꺼내 둠 → 8126
D=$(cd "$(dirname "$0")" && pwd); R=$(cd "$D/../.." && pwd); SNAP=/tmp/steerfone-film
rm -rf "$SNAP.new"; mkdir -p "$SNAP.new" "$SNAP"; tar --exclude=.git -C "$R" -cf - . | tar -xf - -C "$SNAP.new"; rm -rf "${SNAP:?}"/*; mv "$SNAP.new"/* "$SNAP"/; rm -rf "$SNAP.new"
cat >> $SNAP/js/main.js <<'J'
window.__fx = { beginRace, setOthers, allCars, others, Car, LIVERIES, show, lightsOut, viewOf, ST, SM, JC, MIX, Damage, OFF, FX, hud, kickHit, swapStart, get screen() { return screen; }, set tod(v) { todMax = v; } };
J
# 끝 화면 로고: 어두운 바탕 + 로고(logo1), 주소(logo2) 따로
sed 's#</style>#.u{visibility:hidden}</style>#' "$D/logo.html" > $SNAP/logo1.html; sed 's#</style>#.g,.mark{visibility:hidden}</style>#' "$D/logo.html" > $SNAP/logo2.html
curl -s -o /dev/null localhost:8126/index.html || (cd $SNAP && nohup python3 -m http.server 8126 --bind 127.0.0.1 >/dev/null 2>&1 &)
sleep 1; curl -s -o /dev/null -w "8126: %{http_code}\n" localhost:8126/index.html
