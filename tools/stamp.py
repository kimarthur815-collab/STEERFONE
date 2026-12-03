#!/usr/bin/env python3
"""올리기 전에 실행: 파일 내용으로 버전값을 만들어 index.html/phone.html의 주소 뒤에 붙임.
GitHub Pages는 파일을 최대 10분 캐시해서, 이렇게 해야 새로 올린 버전이 바로 열린다."""
import hashlib, json, pathlib, re

root = pathlib.Path(__file__).resolve().parent.parent
mods = sorted((root / 'js').glob('*.js')) + [root / 'vendor/qrcode.js']
others = sorted((root / 'css').glob('*.css')) + [root / 'vendor/three.module.min.js', root / 'vendor/peerjs.min.js']
h = hashlib.md5()
for f in mods + others:
    h.update(f.read_bytes())
v = h.hexdigest()[:8]

imap = {'three': f'./vendor/three.module.min.js?v={v}'}
for f in mods:
    rel = './' + str(f.relative_to(root))
    imap[rel] = f'{rel}?v={v}'
block = '<script type="importmap" id="vmap">' + json.dumps({'imports': imap}, ensure_ascii=False) + '</script>'

for page, entry, css in (('index.html', 'js/main.js', 'css/style.css'), ('phone.html', 'js/phone.js', 'css/phone.css')):
    p = root / page
    s = p.read_text()
    s = re.sub(r'<script type="importmap" id="vmap">.*?</script>', lambda m: block, s, flags=re.S)
    s = re.sub(re.escape(css) + r'(\?v=\w+)?"', f'{css}?v={v}"', s)
    s = re.sub(r'src="vendor/peerjs\.min\.js(\?v=\w+)?"', f'src="vendor/peerjs.min.js?v={v}"', s)
    s = re.sub(r'src="' + re.escape(entry) + r'(\?v=\w+)?"', f'src="{entry}?v={v}"', s)
    p.write_text(s)
print('version', v)
