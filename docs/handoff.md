# STEERFONE 인수인계 (v0.180, 2026-12-21)

새 대화에서 작업을 이어 갈 때 먼저 읽는 문서. 판마다의 자세한 기록과 사용자 결정은 `README.md` (맨 위 '지금은' 줄, '기록').

## 다음에 할 것 (v0.180까지, 2026-12-21 사용자 "다 하면 기록 저장되게좀")

- **궁극기** (사용자 "궁극기같은 거 추가하고 싶음"): 발동 조건 세 안(① 궁극기 칸 따로 — 추월·드리프트 GREAT·점프·차 부수기·지름길로 6칸, 추천 ② 뒤에 있을수록 빨리 참 ③ 마지막 바퀴에 한 번)과 탈것마다 능력 안(스포츠카 불길 · 클래식 로봇이 앞차를 던짐 · 말 떼 · 마라토너 1등 탈것 뺏기 · 썰매 눈보라 · RC카 전파 방해 · 오토바이 8초 풀 스로틀(부딪히면 날아감) · 8비트 벽 뚫기)을 보여 줬음. **아직 안 고름** — 고르면 두세 개씩 나눠 만들기
- **실제 기기로 확인 못 한 것**: v0.175 맵 바꾼 뒤 페달 · v0.176 자리 뺏기와 새 탈것(온라인 두 기기) · v0.178 컴퓨터 '높음' 실제 플레이 · v0.179 폰 핸들 드리프트 브레이크(뗀 소식을 놓쳐도 풀리는 안전장치만 — 진짜 원인은 못 찾음) · v0.180 폰 자판으로 방 코드
- **제안만 한 것**: '높음' 그림자 가장자리 간단히(−1.5ms, 끝이 조금 딱딱) · 링크 미리보기 그림(og:image 없음, 인스타 홍보 전에) · 도시맵(트리포, 주간 한도가 찬 뒤) · 노트북 발열(모델명을 받으면)
- 사용자가 한도를 아끼라고 함: 하나하나 짧게 설명하고 바로 올리기

## 성능을 잴 때 (v0.177)

- 소프트웨어 그래픽(이 작업 공간)으론 비율만 봄. 진짜 숫자는 사용자 PC(인텔 HD 4600)에서: Claude 데스크톱 앱 브라우저로 게임을 열고(`?q=high&map=…`, 껍데기 페이지면 iframe 안의 `__sf`) 소리 끈 채 JS로 레이스를 시작 → `tools/dev/gpu-prof.js`를 넣고 `PERF.full()` · `PERF.prof()`. 끝나면 보기 크기·localStorage를 되돌릴 것
- 그래픽 등급 (v0.178): 아주 낮음 · 낮음 · 중간 · 높음 · 매우 높음(ultra). 매우 높음 = 높음 + MSAA 4배 (`base: 'high'` — 등급 이름으로 고르는 곳은 `(Q.base || Q.name)`으로 볼 것). 자동은 높음까지만
- HD 4600 1080p 높음 사막(v0.177): 한 장 36ms — 땅 6.8 · 길 6.6 · 내 차 6.5 · 후처리 5.2 · MSAA 풀기·지우기 ~4 · 그림자 ~2. MSAA를 끄면 −8.5ms, 빛 셈 전체가 ~8ms, 환경맵 읽기 ~2ms, 이방성 거르기 0.5ms 밑
- HD 4600 1080p 사막(v0.178): 매우 높음 37.5ms · 높음 30.8ms (FXAA 단계가 MSAA 풀기보다 6.7ms 쌈)

## 사용자 규칙 (꼭 지킬 것)
- 한국어로 짧게. 동영상은 시킬 때만 (2026-12-20에 홍보영상 하나를 시킴).
- **말 안 한 건 마음대로 정하지 말고 먼저 물어봄** (고르기 창으로 묻는 게 편함). 작은 값을 스스로 정했으면 답에 "내가 정한 것"으로 꼭 적음.
- 시험은 바뀐 부분만 짧게. 긴 시험을 처음부터 다시 돌리지 않음.
- 인게임에 악영향이 없게 (오래된 내장그래픽에서도 돌아야 함: Intel HD 4600, 3440×1440, 그래픽 '낮음').
- 실제 PC·폰에서 안 해 본 건 안 해 봤다고 말함.
- README 기록에는 사용자가 한 말을 **굵게 따옴표**로, 사용자 결정과 임의로 정한 것을 나눠 적음.

## 판 올리는 순서
1. `git fetch` → `git log HEAD..origin/main` (다른 대화가 올렸을 수 있음)
2. 고치고, 바뀐 부분 시험 (+ `tests/`에 짧은 시험)
3. `python3 tools/dev/rel.py 0.148 '지금은 줄 한 마디' '기록 첫 줄' '딸린 줄' …` — `js/version.js`, README 두 곳, `tools/stamp.py`(캐시 도장)까지 한 번에
4. `npm test` (2~5분) · 문법: `tools/dev/eslint.config.mjs`로 ESLint (오류 0, 경고 16개가 보통. 저장소 밖 폴더에서 `npm i eslint globals` 뒤 `js`를 복사해 돌림)
5. `git add -A` → 한국어 커밋 `v0.148 …` → `git -c push.negotiate=true push origin main`
6. `gh run list -R kimarthur815-collab/STEERFONE -L 1`로 배포가 success인지 확인 (1~2분)
- 코드를 rel.py 뒤에 또 고쳤으면 `python3 tools/stamp.py`를 다시.

## 화면 시험
- `tools/dev/snap.sh` (복사본을 8125에 띄움) → `python3 tools/dev/shot.py winter sled 1400 80 /tmp/a.jpg low`. 더 복잡한 건 `tools/dev/boot.py`의 `boot()`를 불러 씀.
- `window.__sf`: world, track, car, race, menu, tut, TEST … · `step(n, 1)` = n프레임 진행하고 마지막만 그림.
- 클라우드엔 GPU가 없어 느림 (한 장에 몇 초). 프레임 속도는 사용자 PC의 앱 안 브라우저로만 잼.
- 물리는 순수 JS라 브라우저 없이 node로 바로 잼 (`tests/*.test.mjs` 참고, 1초에 240스텝).

## 화면 만들 때 지킬 것 (v0.170 사용자 결정)
- 사용자가 싫어한 것: **장난스러움 · 너무 센 색 · 게임 화면을 가림 · "ai티가 나고 대충 만듬"**. 좋아한 것: 발로란트 · 그란 투리스모 · 포르자 호라이즌, 처음 화면의 **노란 큰 글자 STEERFONE**(꼭 남길 것).
- 진짜 게임 장면을 화면 가득 깔고 글자는 가장자리에만. 판·둥근 모서리·그림자 상자·네온·기울인 글자·빨간 장식 없음. 노랑 `--y`는 고른 것과 시작 단추에만.
- **말 두 가지 (v0.171)**: 코드에 한국어를 그대로 쓰고 `ko('시작')` · ``ko`${n}초 뒤` ``로 감싼 뒤 `js/lang/en.js`에 영어를 적음 (`js/ko.js`가 기기 말을 보고 저절로 고름, 고르는 단추는 사용자가 원하지 않음). 빠뜨리면 `tests/lang.test.mjs`가 알려 줌. 페이지에 적힌 글도 같은 표에서 찾고, 어순이 다르면 `data-en`. `js/net.js`는 껍데기도 쓰는 파일이라 감싸지 않음. 볼 때는 주소에 `?lang=en` / `?lang=ko` (시험 브라우저는 locale을 ko-KR로). (v0.173) 폰 QR 주소에 게임 화면의 말(`lang=`)을 붙여서 폰 핸들도 같은 말. (v0.174) 영어면 js/ko.js가 페이지를 계속 지켜보다 한국어 글 조각이 생기면 바로 바꿈(MutationObserver) + 페이지에 translate="no"·notranslate (브라우저 번역이 끼어들지 않게)
- 글은 짧은 말로 (명사 나열 말고 '~해요'). 글 사이에 `·` `—` `→`를 넣지 않음. 유치하지 않게.

## 지금 있는 것
- 고르는 맵 3 (이 차례): 사막 협곡 `desert`(처음 맵) · 해안 고가 `coast` · 겨울 산장 `winter` — `js/maps.js` `PLAY_MAPS`. 연습 서킷 `circuit`은 튜토리얼 전용 (`tut: true`, v0.160에 1.4km로 새로 그림, 시험은 `?map=circuit`)
- 탈것 8: 8비트 `bit`(글리치 · 컨티뉴 · 도트 화면, `docs/handoff-bit.md`) · 오토바이 `bike`(윌리 · 공중 회전 · 발차기, `docs/handoff-bike.md`) · 스포츠카 `sport` · 클래식 `classic`(로봇 변신) · 말 `horse`(점프) · 마라토너 `runner`(자리 뺏기) · 루돌프 썰매 `sled`(하늘 날기) · RC카 `rc`(거대화)
- 방식: 기본 · 그랑프리(맵 2·3개) · 서바이벌 (혼자·2인용·온라인 — 온라인은 `docs/handoff-online-modes.md`), 자유 주행
- 튜토리얼 (v0.160): 시작하면 연습 서킷을 불러와(`startGame(true)` → `saveResume`의 `tut`·`back`) 달리기 · 드리프트 · 부스트 · 복귀 · 출발 신호 5단계, 단계마다 배울 자리(`js/circuit.js` `TUT_AT`)에 놓음, 끝나면 하던 맵의 메뉴로 다시 불러옴
- 배경 음악: 맵마다 한 곡 (`js/music.js`, `audio/bgm/`)
- 그래픽 자동·아주 낮음·낮음·중간·높음 (자동: PC 높음 · 태블릿과 좋은 폰 중간 · 그 밖의 폰 낮음 — 좋은 폰인지는 `js/env/quality.js` `phoneGood()`가 그래픽 칩 이름으로), 폰 핸들(QR)·폰 한 대·버튼·키보드
- 처음 하는 사람 (v0.161): AI 실력 쉬움 · 2바퀴 · 조종 방법은 '버튼으로' 추천 · 그랑프리·서바이벌은 처음 시작할 때 그림 카드 한 번. 기억하는 이름: `steerfone.level` `steerfone.steer` `steerfone.ruleSeen` (핸들 폰은 `steerfone.padTilt`)
- 껍데기 `play.html`이 들고 있는 것 (맵을 바꿔 안쪽 페이지를 새로 불러와도 이어짐): 폰·온라인 연결 `__net` · 전체화면 · 효과음 판 `__snd` · 배경 음악 `__bgm` (`js/audio.js` `SHELL`)

## 코드 길잡이
| 무엇 | 어디 |
|---|---|
| 게임 진행·메뉴·HUD·튜토리얼 | `js/main.js` (튜토리얼 그림 `js/tutpic.js`, 고르는 단추 `js/menuopt.js`, 맵 칸 `js/mapcard.js`) |
| 화면 모양 (v0.170) | `css/style.css`(게임 화면) `css/pick.css`(탈것 고르기) `css/phone.css`(핸들 폰 — style·pick 위에) `css/bit.css`(8비트 탈 때). 크기: 1rem = 설계 16px, 달리는 화면은 `--h`, 화면 1% `--vw`·`--vh`. 글꼴 `fonts/steer/`(`tools/fonts.py`, 새 한글을 쓰면 다시 돌림 → `tests/fonts.test.mjs`), 뒤에 깔린 장면 `img/ui/` |
| 차 물리·탈것 능력 값 | `js/car.js` (맵 밖·공중은 `js/tumble.js`) |
| 코스·땅·맵 | `js/track.js` `js/terrain.js` `js/maps.js` `js/desert.js` `js/winter.js` `js/circuit.js` |
| 그리기 | `js/scene.js`, `js/env/*` (효과 `wreck.js`, 하늘 `sky.js`, 겨울 `winter*.js`) |
| RC카 조종하는 사람 | 자리·치임 셈 `js/rc/owner.js`, 모습·튕겨 나갔다 일어나기 `js/rc/operator.js` `FALL`, 5초 카메라 `js/scene.js` `_ownCam` |
| 탈것 모습 | `js/classic`(앞등 테두리 바로잡기 `lampfix.js`) `js/horse` `js/runner` `js/sled` `js/rc` `js/bike`(이펙트 `fx.js`, 뒷불 빛 꼬리 `trail.js`) `js/bit`(네모 쌓기, `docs/handoff-bit.md`), 드리프트 자세 `js/driftpose.js` |
| 탈것 고르기 무대·능력 시범 | `js/pick/stage.js` (`DEMO`, 마라토너는 `_steal`) |
| 방식 설명 카드 | `js/main.js` `RULEC`·`ruleCard`, 그림 `js/tutpic.js` `rulePic` |
| AI·레이스·점수·방식 | `js/ai.js` `js/race.js` `js/score.js` `js/modes.js` |
| 폰·온라인 | `js/phone.js` `js/net.js` `js/online.js`, 껍데기 `play.html` |
| 인스타·카톡 안에서 열렸을 때 | `open.html` (앱 이름·여는 방법 `APPS`·`way`, 글), 거기로 보내는 곳은 `index.html` 맨 위 `open-gate`, 시험 `tests/open.test.mjs`. 자동 테스트에서 켜려면 `?openpage` |
| 아이폰 '주소창 없이 하기'(홈 화면에 추가) | `js/homeadd.js`, 카드 `index.html` `#haBox`, 아이콘 `img/icon-180.png` |
| 홍보영상 (게임엔 안 들어감) | `tools/promo/`, 만드는 법 `docs/handoff-promo.md` |

## 최근 한 일 (v0.141~0.175)
그랑프리·서바이벌 → 루돌프 썰매 → 겨울 산장 맵(밤, 얼음길)·그랑프리 맵 수 → 썰매가 가드레일·나무 위로 날기 → 드리프트 자세 → 튜토리얼 큰 그림 → 점프대 낮고 묵직하게 (시속 280km에 높이 3.5m·93m) → 자리 뺏기 → 맵 바꿔도 바로 출발 → 일시정지·조향 감도 → 오토바이 → RC카 조종하는 사람 치기·연습 서킷 튜토리얼 → 오토바이 이펙트·RC카 강화·처음 하는 사람 쉽게·소리와 로딩 고침 → 오토바이 공중 회전·기우는 화면·새 불빛 꼬리·내구도 옆모습·화면 글 다듬기 → 8비트(도트 자동차)·도트 화면·두세 바퀴 공중 회전 → 폰 핸들이 안 붙던 것(중계) → 오토바이가 돌 때 뒷불이 원을 그림 → 화면을 통째로 새로 (v0.170) → 한국어·영어 자동 (v0.171)
- **v0.176**: 자리 뺏기가 끝나면 뺏긴 사람은 `swap.come`(새 탈것을 기다림, 보기 값 `sw` −2)을 거쳐 뛰던 자리에서 새 탈것에 탐 — 예전처럼 탈것 자리로 옮기지 않음. 점수 발표에서 무엇을 길게·짧게·점수만 보여 줄지는 `js/replay.js` `showPlan`
- **v0.175**: 화면 단추·페달은 모두 `js/fingers.js`(포인터 + 터치)로 손가락을 봄 — 새 단추판을 만들 때도 이것을 쓸 것 (포인터 이벤트만 쓰면 브라우저가 한 손가락을 가져갔을 때 나머지도 다 끊김). 새 페이지를 만들면 `<html style="touch-action:none">`부터. 조작법 카드는 `js/main.js` `CTRL` + `js/tutpic.js` `ctrlPic`. 발열: `js/env/quality.js` `paceOf`·`dprFor`, `js/main.js` `paceSkip`·`REST`.

## 남은 것 (시키기 전엔 하지 않음)
- 폰 핸들 연결 (v0.168): 직접(WebRTC) → 3초 안에 안 되면 **중계**(공개 MQTT, `js/net.js`). PeerJS의 공짜 TURN이 없어져서 만든 길이라 0.25~0.3초 늦음. 더 좋은 길은 TURN 계정(예: Cloudflare 무료 한도 — 짧게 쓰는 비밀번호를 만들어 줄 Worker가 필요)이고, 사용자가 원할 때만. **온라인(친구 방)은 아직 직접 연결만** (같은 방식으로 바꿀 수 있음)
- 폰이 같은 공유기인데 중계로 붙는 까닭 (2026-12-20 사용자 갤럭시에서 확인): **안드로이드 17의 크롬은 '근처 기기' 권한이 없으면 집 안 기기와 바로 통신을 못 함**. 설정 › 앱 › Chrome › 권한 › 근처 기기 › 허용 → 바로 붙음 (왕복 365ms → 6ms). 컴퓨터는 랜선이어도 됨 (같은 공유기면)
- 아직 확인 안 한 것: **인스타·카톡 앱 안에서 저절로 넘어가는지(v0.165, 실제 폰으로만 확인됨)** · **실제 아이폰에서 홈 화면에 추가해 연 모습(v0.166)** · v0.141~0.166을 실제 폰에서 (PC는 v0.161 오토바이 레이스만 해 봄) · 온라인에서 RC카 조종하는 사람 치기를 진짜 두 기기로 (전하는 코드는 `tests/owner.test.mjs`) · `tools/map-e2e.py`·`tools/circuit-shot.py`·`tools/tut-e2e.py`는 예전 서킷 기준이라 안 맞을 수 있음 · 폰·온라인 시험은 클라우드에서도 됨: 새 폴더에 `npm i peer` → `PeerServer({ port: 9000, host: '127.0.0.1', path: '/' })`를 띄우고 주소에 `?peer=127.0.0.1:9000`
- 알고 있는 것: 썰매가 연습 서킷 관중석은 뚫고 지나감 · 빽빽한 숲에선 나무 사이에 내릴 수 있음
- 사용자가 "나중에"라고 한 것: 아이템 상자 · 돌발 상황 · 부스트 발판
- itch.io 자동 올리기: 됨(약 35MB). 사용자가 itch.io 가입·게임 페이지를 만들고 API 키를 GitHub Secrets에 직접 넣어야 함 (채팅에 키를 쓰지 않게)

## 연결해 쓰던 것
- **GitHub** 이 저장소 쓰기 권한 (꼭 필요). 저장소 주소는 대문자 `STEERFONE`.
- **Tripo** (3D 모델): 만들기·내보내기는 되지만 받는 주소가 클라우드 셸에서 막힘 → 사용자 허락을 받고 PC의 앱 안 브라우저로 받은 뒤 가져옴. 받은 모델은 다듬어 줄임 (`tools/tripo-*.mjs`, `tools/winter-*`, `tools/sled`, `tools/runner`, `tools/horse`).
- **일레븐랩스** (효과음). 크레딧이 드니 만들기 전에 알림.
- **PC 연결** (Claude 데스크톱 앱): 모델 파일 받기, 프레임 재기.
