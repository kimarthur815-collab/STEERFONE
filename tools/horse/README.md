말·사람 모델 다듬기 (v0.095). 트리포 원본 GLB를 이 폴더에 `horse.glb`·`rider.glb`로 두고 (저장소엔 없음), 텍스처 세 장을 `tex0~2.png`·`rt0~2.png`로 꺼낸 뒤:
- 준비: `npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer sharp`, `gcc -O3 -march=native -ffast-math -shared -fPIC fur.c -o fur.so -lm`
- 말: `python3 tex.py` (털결) → `python3 rig.py` (뼈) → `node pack.mjs ../../assets/horse`
- 사람: `python3 rtex.py` (자리 색·글자 지움) → `python3 rrig.py` (뼈) → `node rpack.mjs ../../assets/rider`
