# 홍보영상 (2026-12-20, 41.8초 · 1080p)
- **사용자가 한 말**: "홍보영상 하나만 만들어줘 공 많이 들여서" · "좀 ai 티 덜나게" · "유료 구독 애바인데" · "ai티는 폰트나 ui같은 디자인에서 나는 거니까 조심해서 최대한 게임 그래픽 자랑 하면서 인게임 자랑하자"
- 그래서: 전부 게임 '높음' 그래픽을 한 장씩 그려 찍은 진짜 게임 장면. 글자는 게임 화면(HUD·폰)과 끝의 로고·주소뿐. 유료 서비스 안 씀. 음악은 게임의 Sunstruck Drive(뒤쪽을 박에 맞춰 이음), 효과음은 그 장면에서 게임이 실제로 낸 소리
- **고친 것 (2026-12-20 낮)**: 사용자 "홍보영상 다 좋은데 윌리 장면이 좀 아쉽다 자꾸 중간에 끊겨보여서" → 윌리·떠오름·회전·내려앉음 네 컷(c0~c3)을 **자르지 않은 한 컷 `c9`**로. 카메라가 왼쪽 옆 → 앞(해를 등짐) → 해 받는 오른쪽 → 뒤로 한 바퀴 돎, 그동안 세 바퀴. 늘어지지 않게 멎은 음악에서 한 마디(앞 마디와 같은 화음)를 빼 43.7 → 41.8초. 느린 화면에서 회전이 툭툭 끊기던 건 게임 쪽 문제라 게임에서 고침(v0.164, `docs/handoff-bike.md`)
- 영상 파일은 저장소에 없음 (채팅으로 보냄). 다시 만들기·장면 바꾸기: `tools/promo/`
  1. `tools/promo/serve.sh` (촬영용 복사본을 8126에) → `python3 tools/promo/edl.py` (박에 맞춘 편집표) → `python3 tools/promo/logo.py` · `python3 tools/promo/phoneseq.py 1.2` (폰 화면)
  2. 장면 모양은 `shots.js` (차 자리·몰기·카메라·느리기), 순서와 박 수는 `edl.py` `SHOTS`. 미리 보기 `tools/promo/prev.sh desert c2,c3` · 값만 보기 `sim.py`
  3. 찍기 `python3 tools/promo/film.py coast p1,e1 --mp4 --out final` (한 장 약 4초, CPU 하나씩 쓰니 맵 둘을 같이 돌리면 45분쯤) → `python3 tools/promo/mix.py final` (소리) → `python3 tools/promo/join.py` (합치기, `/tmp/promo`에 나옴)
- 장면 하나만 바꾸면: 그 장면만 film.py → mix.py → join.py. 긴 장면은 둘로 나눠 같이 찍을 수 있음 (`--out half --part 0-124` · `--out half --part 124-228`). 불꽃 뭉치는 찍을 때마다 모양이 조금 달라서, 가운데를 한 번 더 찍어(`--out mid --part 110-138`) `seam.py`로 천천히 겹쳐 이음
- `c9`의 떠오름·내려앉음이 음악과 맞는 값은 `edl.py` `UP`·`LAND`, 느리기는 `shots.js` `R9K`·`R9M`, 카메라는 `C9K`. 바꾸면 `flips.py`로 거꾸로 선 순간을 다시 재서 `mix.py` `FLIPS`에 넣기
- `open.html`의 세로 그림(`img/open.webp`)은 장면 `o1`의 114번째 장: `film.py desert o1 --w 1080 --h 1920 --only 114 --out port` → 720×1280 webp
