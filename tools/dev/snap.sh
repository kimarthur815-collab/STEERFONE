#!/bin/bash
# 지금 저장소를 따로 복사해 8125에 띄움 (시험하는 동안 원본을 고쳐도 안 섞이게). 서버는 대화가 쉬면 꺼지니 시험 전마다 실행
S=$(cd "$(dirname "$0")/../.." && pwd); D=${SNAP:-/tmp/steerfone-snap}
rm -rf "$D.new"; mkdir -p "$D.new" "$D"; tar --exclude=.git -C "$S" -cf - . | tar -xf - -C "$D.new"; rm -rf "${D:?}"/*; mv "$D.new"/* "$D"/; rm -rf "$D.new"
curl -s -o /dev/null localhost:8125/index.html || (cd "$D" && nohup python3 -m http.server 8125 --bind 127.0.0.1 >/dev/null 2>&1 &)
sleep 1; curl -s -o /dev/null -w "8125: %{http_code}\n" localhost:8125/index.html
