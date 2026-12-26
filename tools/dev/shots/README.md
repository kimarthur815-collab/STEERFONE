# 화면으로 찍고 마구 눌러 보는 도구 (게임에는 안 들어감)
새 작업 공간에서는 이 폴더 안의 것을 `/home/claude/work/`로 복사하고(경로가 그렇게 적혀 있음), 저장소는 `/home/claude/steerfone`에 둠. 파이썬 `playwright`(크로뮴)와 `esbuild`가 있어야 함.
- 서버: 저장소에서 `python3 -m http.server 8126`(묶은 판) · `bash /home/claude/work/block/b.sh`(문법 보고 시험용 묶음, 8127) · `up.sh`(온라인 시험용 peerjs 9000)
- `cut/ur.py <이름> <탈것,…> <맵> <화질> <폭x높이> <시각,…> [touch] [act=classic:3.0] [cols=] [cell=]` 필살기를 켠 뒤 그 시각들의 화면 → `cut/out/` (폴더를 먼저 만들 것)
- `cut/split.py` 2인용 · `cut/online.py` 두 화면 온라인 · `cut/snd.py <탈것,…> <맵>` 어떤 소리가 언제 나는지 · `cut/live.py` 진짜 시간으로 · `show/film.py` 미리 보기 장면 · `tall.py` 폰에서 보기 좋은 세로 그림
- `hunt/u1.py <탈것,…|1P/2P,…> race|split|free <맵,…>` 판 전체를 마구 누르며 남은 연출·오류 찾기 · `hunt/u7.py` 필살기 도중 멈춤·다시 하기 · `hunt/o1.py <방장/친구,…> <맵>` 온라인 한 판
