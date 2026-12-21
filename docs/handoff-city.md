# 인수인계: 도시 맵 (만드는 중, 가지 `city-map`)

사용자 요청 (2026-12-22): "도시맵 추가하고 싶어 트리포로 최대한 고퀄로 만들어서 사이버펑크 느낌으로" · "걍 많이 만들어 나 25000크레딧 있음"

## 사용자 결정
- 도시: 홍콩·도쿄식 뒷골목 + 초대형 미래 도시 섞기, 지름길 하나, "진짜 최대한 퀄리티 높게"
- 비 오다가 중간에 그침 · 젖은 길이지만 안 미끄러움 · 이름 '도시'
- 코스: 빌딩 사이 고가도로 · 네온 터널(지하) · 뒷골목 지름길 (옥상 점프는 안 고름)
- 움직이는 것: 거대 홀로그램 광고 · 드론과 전광판 (나는 차·공중 열차는 안 고름)

## 트리포 작업 id (2026-12-22, HD v3.5)
| 이름 | task id |
|---|---|
| alleyshop 국숫집 | 01a29935-d311-7291-8415-2d2a994f167a |
| izakaya 술집 | 01a29936-4887-70ed-967b-73dfee373b9c |
| mall 큰길 상가 | 01a29936-7fde-751a-b2e9-862a90f77a88 |
| clinic 전자 수리점 | 01a29936-e71c-72b3-bcb1-f76329f984ee |
| capsule 캡슐 호텔 | 01a29936-ec9f-74f9-9e5c-4bcbe621b5a0 |
| towera 거대 탑 | 01a29936-f14c-72eb-9497-564b71bc4bda |
| towerb 유리 탑 | 01a29936-f467-7a94-9152-66e869edb7b8 |
| mallb 오락실 | 01a29937-4c26-7f28-8083-046e159444fc |
| block 아파트 | 01a29937-5119-7057-8f5e-d69516f31e65 |
| towerc 피라미드 탑 | 01a29937-542c-71f1-a8f6-c12b801cf7d9 |
| drone 광고 드론 | 01a29937-5747-788c-bf1f-c0959a6ae016 |
| vending 자판기 | 01a29937-a214-7261-b45d-25286d5be933 |
| stall 노점 | 01a29937-a51c-7409-80dd-b623aa46d7cf |
| junk 잡동사니 | 01a29937-a879-7e8b-bdb7-ea21700d30d5 |
| koi 잉어(홀로그램) | 01a29937-abb9-7712-b389-8251d79c88f6 |
| dragon 용(홀로그램) | 01a29937-aee4-7421-b3e2-7b2e58350679 |
| pharm 약국 | 01a29939-6512-7564-b97c-ac4d8a3b4c7e |
| plant 발전소 | 01a29939-683d-76f9-a2b2-90ce9e79fcf8 |
| hotel 호텔·클럽 | 01a29939-6b4e-773f-bf3a-297a8245f1af |

모델 id (source_model_id): dragon 01a2993c-b8be-7524-8680-49ff7cd3b993 · towerb 01a2993c-554a-701e-a7ee-84a5090db145 · plant 01a2993c-2659-7d29-806f-3d4e5fb483f0 · towera 01a2993b-b6c6-7d46-8585-a49ce4b17409 · pharm 01a2993b-a838-7586-a46d-a829835839fc · hotel 01a2993b-6947-775a-88be-4463b0f0bbc5 · junk 01a2993a-48ef-749c-be01-9077dbb23bb6 · stall 01a2993a-0612-721a-a2c7-48e55c0b0be8 · block 01a29939-f9b7-77f2-a15e-ed44526c30bf · vending 01a29939-de83-70bc-8bdd-c1137f1a22ed · mallb 01a29939-92d2-7c73-9610-24b7b5e02141 · koi 01a29939-5854-76a3-822f-4d73a71774aa · clinic 01a29939-4b21-730d-9860-e1355ed57fe2 · drone 01a29939-48d8-75ac-9aaf-cf41ae06faae · capsule 01a29939-1f14-76b7-a18a-d5934b9ca735 · mall 01a29939-0b8e-76bf-b402-9f525ecf86ef · izakaya 01a29938-72f2-7d6c-8a91-5c7d05dcd04a · alleyshop 01a29938-28db-7320-be67-87a44df0a015

- 받기: `tripo_export_model`(glb) → `tripo_list_model_exports`의 주소를 이 작업 공간 셸에서 curl로 바로 받아짐 (tripo-data.rg1.data.tripo3d.com 열려 있음)
- 줄이기: `tools/city-pack.mjs` (가까운 hi + 먼 lo, 폭 1·바닥 가운데 원점) → `assets/city/*.glb`

## 부서짐 (사용자 결정 2026-12-22)
- 차가 박으면 건물이 부서짐 (유리·벽 조각·간판·불꽃) · 길가 물건도 부서짐 · 손해는 "물건에 따라 다름"
- 내가 정한 것: 상자·쓰레기는 거의 손해 없음, 자판기·노점은 느려짐, 건물은 세게 부딪힘

## 한 것
- `js/city.js`: 코스 2.5km (고가 842m, 큰길 위 21m, 터널 270m, 뒷골목 지름길 202m ↔ 길로 280m) + 건물·간판·가로등·부딪힘 자리 `cityLayout` (건물 504, 간판 439)
- `js/track.js`: `decks`(고가 구간)·`tunnel`·`skyIn` / 시험 `tests/city.test.mjs` (탈것 8종 AI 한 바퀴 약 70초, 밖으로 안 나감)
- 간판 그림 `assets/city/signs.webp` (`tools/city-signs.py`)
- **아직 맵 목록(`js/maps.js`)에 안 넣음** — 게임에서는 안 보이고 다른 맵은 그대로

## 남은 것
1. 안 받은 모델 받기 (용·거대 탑 셋·약국·발전소·호텔은 만들기를 걸어 둠) → 줄이기
2. `js/env/cityview.js` 새로: 트리포 건물(뒷골목·시장·큰길) + 먼 빌딩(창문 셰이더) + 네온 간판 + 가로등 + 터널 벽·천장·LED + 고가 LED
3. 젖은 길 셰이더: 길 좌표(s, 옆)로 양옆 간판이 비치게 (간판을 s×높이 그림에 구워 반사 방향으로 읽기) · 비(`tod` 0.2~0.28에서 그침, 터널 안엔 없음) · 도시 밤하늘(`sky.js`에 CITYSKY) · 안개 · 네온 빛 지도(`setGlow`)
4. `scene.js`에서 겨울(`this.winter`)처럼 끼우기, `skyIn`이면 썰매가 코스 안에서만 날게 (`js/car.js` `_glide`)
5. 홀로그램(잉어·용), 드론·전광판, 부서지는 건물·물건
6. `js/maps.js`·`mapart`·맵 카드 그림·영어·음악, 화면 시험, 약한 PC(HD 4600) 확인
