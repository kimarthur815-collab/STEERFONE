#!/usr/bin/env python3
"""올리기 전에 실행: 파일 내용으로 버전값을 만들어 각 페이지의 주소 뒤에 붙임.
GitHub Pages는 파일을 최대 10분 캐시해서, 이렇게 해야 새로 올린 버전이 바로 열린다.
js/ 아래 모든 모듈(하위 폴더 포함)과 vendor/addons 모듈을 importmap에 넣음. 미리보기 페이지(preview/)는 ../ 기준."""
import hashlib, json, pathlib, re

root = pathlib.Path(__file__).resolve().parent.parent
mods = sorted((root / 'js').rglob('*.js')) + [root / 'vendor/qrcode.js'] + sorted((root / 'vendor/addons').rglob('*.js'))
others = sorted((root / 'css').glob('*.css')) + [root / 'vendor/three.module.min.js', root / 'vendor/peerjs.min.js']
h = hashlib.md5()
for f in mods + others:
    h.update(f.read_bytes())
v = h.hexdigest()[:8]


def block(prefix):
    imap = {'three': f'{prefix}vendor/three.module.min.js?v={v}'}
    for f in mods:
        rel = prefix + str(f.relative_to(root)).replace('\\', '/')
        imap[rel] = f'{rel}?v={v}'
    return '<script type="importmap" id="vmap">' + json.dumps({'imports': imap}, ensure_ascii=False) + '</script>'


# (페이지, importmap 기준 경로, src 기준 경로, 시작 모듈, css)
PAGES = (
    ('index.html', './', '', 'js/main.js', 'css/style.css'),
    ('phone.html', './', '', 'js/phone.js', 'css/phone.css'),
    ('preview/background.html', '../', '../', 'js/preview-bg.js', None),
    ('preview/trees.html', '../', '../', 'js/preview-trees.js', None),
    ('preview/car.html', '../', '../', 'js/preview-car.js', None),
    ('preview/classic.html', '../', '../', 'js/preview-classic.js', None),
    ('preview/sfx.html', '../', '../', 'js/preview-sfx.js', None),
)
for page, prefix, src, entry, css in PAGES:
    p = root / page
    s = p.read_text()
    b = block(prefix)
    s = re.sub(r'<script type="importmap" id="vmap">.*?</script>', lambda m: b, s, flags=re.S)
    if css:
        s = re.sub(re.escape(css) + r'(\?v=\w+)?"', f'{css}?v={v}"', s)
    s = re.sub(r'src="' + re.escape(src) + r'vendor/peerjs\.min\.js(\?v=\w+)?"', f'src="{src}vendor/peerjs.min.js?v={v}"', s)
    s = re.sub(r'src="' + re.escape(src + entry) + r'(\?v=\w+)?"', f'src="{src}{entry}?v={v}"', s)
    p.write_text(s)
print('version', v)
