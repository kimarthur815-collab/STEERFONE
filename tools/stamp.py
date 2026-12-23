#!/usr/bin/env python3
"""올리기 전에 실행: 게임 코드를 묶고(tools/build.mjs → dist/) 각 페이지의 주소 뒤에 파일 내용으로 만든 값을 붙임.
GitHub Pages는 파일을 최대 10분 캐시해서, 이렇게 해야 새로 올린 버전이 바로 열리고, 안 바뀐 파일은 다시 안 받는다.
처음 한 번은 이 폴더에서 `npm i --no-save esbuild` (묶는 도구).
미리보기 페이지(preview/)는 묶지 않고 js/ 모듈을 그대로 씀: 모든 모듈(하위 폴더 포함)과 vendor/addons 모듈을 importmap에 넣음."""
import hashlib, json, pathlib, re, subprocess

root = pathlib.Path(__file__).resolve().parent.parent
subprocess.run(['node', str(root / 'tools/build.mjs')], check=True)
val = lambda p: hashlib.sha256((root / p).read_bytes()).hexdigest()[:8]  # (tools/build.mjs·sw.js와 같은 셈)

# 게임·핸들 폰: 묶은 파일
for page in ('index.html', 'phone.html'):
    p = root / page
    s = p.read_text()
    s = re.sub(r'(src|href)="((?:dist|vendor|fonts|img)/[^"?]+)(?:\?v=\w+)?"', lambda m: f'{m[1]}="{m[2]}?v={val(m[2])}"', s)
    s = re.sub(r"'(img/ui/lobby\d?\.webp)(?:\?v=\w+)?'", lambda m: f"'{m[1]}?v={val(m[1])}'", s)  # (처음 화면 사진 셋: 글로 적힌 주소)
    p.write_text(s)

mods = sorted((root / 'js').rglob('*.js')) + [root / 'vendor/qrcode.js'] + sorted((root / 'vendor/addons').rglob('*.js'))
h = hashlib.md5()
for f in mods + [root / 'vendor/three.module.min.js']:
    h.update(f.read_bytes())
v = h.hexdigest()[:8]
imap = {'three': f'../vendor/three.module.min.js?v={v}'}
for f in mods:
    rel = '../' + str(f.relative_to(root)).replace('\\', '/')
    imap[rel] = f'{rel}?v={v}'
b = '<script type="importmap" id="vmap">' + json.dumps({'imports': imap}, ensure_ascii=False) + '</script>'
for page, entry in (('background', 'preview-bg'), ('trees', 'preview-trees'), ('car', 'preview-car'), ('classic', 'preview-classic'), ('sfx', 'preview-sfx')):
    p = root / f'preview/{page}.html'
    s = p.read_text()
    s = re.sub(r'<script type="importmap" id="vmap">.*?</script>', lambda m: b, s, flags=re.S)
    s = re.sub(r'src="\.\./js/' + entry + r'\.js(\?v=\w+)?"', f'src="../js/{entry}.js?v={v}"', s)
    p.write_text(s)
print('version', val('dist/game.js'))
