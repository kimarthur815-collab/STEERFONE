# 인수인계: 사막 협곡 맵 (v0.116)

클로드 앱 한도로 끊겼던 "트리포.ai로 그랜드 캐년 느낌 사막맵" 작업을 이어서 끝냈습니다. `desert-map` 브랜치 + PR #2로 올렸고, 사용자가 사진을 보고 "게임에 넣어줘"라고 해서 2026-12-18에 main에 합침 (GitHub Pages로 배포). 열려 있는 PR #1 '저사양 그래픽'은 건드리지 않음

## 한 것
- 새 맵 **'사막 협곡'** 2.8km: 협곡 바닥(18m) → 동쪽 비탈로 절벽 위(66m) → 옆 골짜기 점프(틈 30m+) → 내리막. 마른 강바닥 지름길(가드레일 두 곳 끊김)
- 사용자 답("킴 1.가 2.가,라 3.다 4.편하게 써") 그대로: 바닥→절벽→내려옴 / 점프 + 강바닥 지름길 / 한낮→노을 / 트리포 크레딧 편하게
- 땅 셰이더(절벽 줄무늬·붉은 모래·자갈 강바닥), 이 맵만 해 경로(한낮 64° → 노을 −5°), 절벽 위 두 번째 층 절벽, 먼 메사
- 트리포 소품 5종(뷰트·메사·돌기둥·바위·선인장) + 덤불, 합쳐 약 600KB, 부딪힘 있음
- 테스트 `tests/desert.test.mjs` (길이·비탈·도로가 땅에 안 묻힘·점프 틈·지름길·소품이 도로 밖·AI 쉬움/어려움 한 바퀴 낙하 없음). `npm test` 전부 통과

## 바뀐 파일
- 새로: `js/desert.js`(코스·지형·소품 배치, 숫자는 DESERT), `js/env/desertview.js`(소품 그리기), `assets/desert/*.glb`, `img/maps/desert.jpg`, `tests/desert.test.mjs`, `tools/tripo-desert.mjs`
- 고침: `js/maps.js`, `js/scene.js`, `js/main.js`, `js/track.js`(railGaps·railGone), `js/rails.js`·`js/env/railview.js`(끊긴 가드레일), `js/terrain.js`(맵별 지형 함수), `js/env/ground.js`(DESERT 셰이더), `js/env/daytime.js`(setDay), `js/mapart.js`, `package.json`, README, 버전 0.116

## 정한 것 (바꿀 수 있음)
- 해안처럼 8자 다리 대신 단순한 한 바퀴 + 절벽 위 골짜기 점프 (떨어져도 아래 도로로 지름길이 안 생기게)
- 지형 칸 5m, 비탈 최대 약 13%, 소품 수 뷰트 9·메사 7·돌기둥 26·바위 60·선인장 70·덤불 160
- 맵 카드는 실제 게임 화면(내리막 노을)을 잘라 씀
- 시상대·처음 화면은 서킷과 같은 방식(출발선 앞)으로 저절로 감

## 트리포 모델 id
- 뷰트 01a28685-0aae-7334-b140-07741cb0751e
- 돌기둥 01a28684-dd63-7d1f-a077-dcbef30a7a0c
- 바위 01a2868e-ea03-7bcd-8fed-c65bb1ab93ac
- 선인장(씀, 앱이 앞서 만든 것) 01a2866c-9fee-7c9c-ad84-e8cc3c9a19e8
- 메사(씀, 앱이 앞서 만든 것) 01a2866c-fbf5-72ac-8ed7-b986115232bd
- 안 씀: 새 선인장 01a28684-cf3d-7059-b723-62a7767cf7a5 (텍스처 줄무늬로 깨짐)
- 줄이기: `node tools/tripo-desert.mjs 받은.glb assets/desert/이름.glb 삼각형수 512`

## 확인한 것 / 못 한 것
- 헤드리스 크로미움 + 소프트웨어 WebGL(SwiftShader)로 게임을 띄워 사막 맵에서 레이스를 시작하고 사진을 찍음: 셰이더 오류 없음, 출발선·절벽 위·골짜기 점프·노을 모습 확인
- 못 한 것: 실제 기기에서의 fps, 사막 맵 시상대 모습

## 다음에 하면 좋을 것
1. 실제 기기에서 한 판 돌려 fps 확인
2. 땅·절벽 색, 해 각도 다듬기 (`js/desert.js` DESERT.sun, `js/env/ground.js` DESERT 블록)

# v0.117 다듬기 (2026-12-18)

사용자 요청 "덤불 그럼 수정해주고 전체적으로 다듬어주거나 좀 디테일 살려줘". 사용자 결정: 회전초·독수리 / 모래바람 / 길가 소품 / 바위 아치 전부, 절벽 위 길은 내려다보이는 구간과 예전 같은 구간 '둘 다 있게', 주유소는 Tripo에서

- **절벽·땅**: 셈으로 그리던 무늬를 그림(`assets/desert/rock.jpg`·`ground.jpg`, `tools/desert-tex.py`)으로. 지층 색은 높이로 정함(`js/env/deserttex.js` LAYERS — `js/desert.js` steps의 절벽·턱 높이와 맞춤). 따로 선 바위도 같은 무늬(`js/env/desertrock.js`)
- **바위 모양**: 아치·미튼 뷰트·바위 기둥은 `tools/desert-rock.py`로 만들고 `tools/desert-pack.mjs`로 묶음(가까운 모양 hi + 먼 모양 lo). 트리포 메사(`mesa.glb`)는 뒤가 뚫린 껍데기라 뺌
- **자리**: `js/desert.js` — `ARCH`(아치), `BIG`(바위산), `GAS`(주유소), `POLES`·`SIGNS`(전봇대·표지판), `DESERT.overlook`(내려다보이는 구간)
- **모래 튐** `js/env/sand.js` (v0.118: 바퀴에서 튀는 모래·먼지, 숫자는 SAND·색은 PAL, 그림은 `tools/sand-tex.py`)
- **식물** `js/env/desertplants.js` · **움직이는 것** `js/env/desertlife.js`(숫자는 LIFE) · **전봇대·표지판** `js/env/desertside.js`
- **해**: 레이스가 끝날 때(흐름 0.5) 협곡 서쪽 끝으로 지게 `DESERT.sun.endAz` 357
- 트리포 주유소 모델 id 01a286ee-fe86-7a7c-aeb7-1c1a06f15163 (Nexus-v2.0, 삼각형 7,623) → `node tools/desert-pack.mjs --lod 받은.glb assets/desert/gas.glb 1900 1024`
- 확인: 해안·서킷은 앞 판과 픽셀이 같음, 사막은 낮음 기준 해안보다 가볍고 v0.116보다 무거움 (소프트웨어 렌더러 비교). 실제 기기 fps는 못 잼

## v0.121 (2026-12-18) 사막 기본맵 + 전체화면 유지
- 사용자 요청 "사막 기본맵으로 하고 전체화면 굳이 안 눌러도 계속 되게": 새로 열면 사막 협곡, 전체화면은 첫 클릭·터치·키에 저절로 들어가고 풀려도 다음에 누르면 다시
- 크롬·엣지 컴퓨터: 전체화면 동안 Esc 키보드 잠금 (Esc 메뉴가 전체화면을 안 풀게, 나가려면 Esc 꾹). 설정 '전체화면' 자동·끔 추가
- 사용자 요청 "배경음량 조절 설정": 설정 '배경 음량' 막대 (0~100%, 기본 50%, 기억). 효과음은 그대로
- 확인: 테스트 통과. 헤드리스 크로미움에서 처음 화면이 사막, 첫 클릭에 전체화면, 설정 끔이면 바로 나감. 실제 기기에서 Esc 잠금은 확인 못 함
- 사용자가 "인게임에 올려"라고 해서 2026-12-18에 PR #3을 main에 합침 (GitHub Pages로 배포)
