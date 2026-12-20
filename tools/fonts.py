"""화면 글꼴 만들기 (v0.170) → fonts/steer/*.woff2 + chars.txt
   셋 다 OFL 글꼴을 화면에 맞게 줄이고 고친 것이라 이름을 바꿔 둠 (fonts/steer/OFL.txt):
     Steer Black  = Wanted Sans ExtraBlack (큰 한글 제목)
     Steer Gothic = Gothic A1 Medium·Bold·ExtraBold 을 가로로 7% 넓힌 것 (작은 글자)
     Steer Wide   = Archivo 가변 (폭 100~125 · 굵기 500~900, 숫자·영문)
   쓰는 글자만 담음: 코드·페이지에 나오는 한글 전부. 새 글자를 쓰면 다시 돌릴 것 (tests/fonts.test.mjs가 빠진 글자를 알려 줌)
   쓰는 법: python3 tools/fonts.py <원본 ttf 폴더>   (GothicA1-Medium.ttf GothicA1-Bold.ttf GothicA1-ExtraBold.ttf WantedSans-ExtraBlack.ttf Archivo.ttf)
"""
import glob, os, re, sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'fonts', 'steer')
WIDE = 1.07
LATIN = ''.join(chr(c) for c in range(32, 127)) + '·…‹›–—−×°％✓’‘“”'


def used():
    files = glob.glob(os.path.join(ROOT, 'js', '**', '*.js'), recursive=True) + [os.path.join(ROOT, f) for f in ('index.html', 'phone.html', 'open.html', 'play.html')]
    return ''.join(sorted({c for p in files for c in re.findall('[가-힣ㄱ-ㅎㅏ-ㅣ]', open(p, encoding='utf-8').read())}))


def cut(f, chars, feats=()):
    o = subset.Options()
    o.layout_features = list(feats)
    o.notdef_outline = True
    o.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    s = subset.Subsetter(o)
    s.populate(unicodes=[ord(c) for c in set(chars)])
    s.subset(f)


def rename(f, name):
    for r in f['name'].names:
        if r.nameID in (1, 3, 4, 16):
            r.string = name
        elif r.nameID == 6:
            r.string = name.replace(' ', '')


def save(f, name):
    f.flavor = 'woff2'
    p = os.path.join(OUT, name)
    f.save(p)
    print(name, os.path.getsize(p))


def widen(f, k):
    g = f['glyf']
    for n in g.keys():
        x = g[n]
        if x.numberOfContours > 0:
            x.coordinates.scale((k, 1))
            x.coordinates.toInt()
            x.recalcBounds(g)
        elif x.isComposite():
            for c in x.components:
                c.x = round(c.x * k)
            x.recalcBounds(g)
    h = f['hmtx']
    for n in h.metrics:
        a, l = h.metrics[n]
        h.metrics[n] = (round(a * k), round(l * k))
    for t in ('GPOS', 'GSUB', 'vmtx', 'vhea', 'VORG', 'DSIG', 'kern', 'prep', 'fpgm', 'cvt ', 'gasp', 'hdmx', 'VDMX', 'LTSH'):
        if t in f:
            del f[t]
    for n in g.keys(): # (힌팅 명령은 모양을 바꾸면 안 맞음)
        if hasattr(g[n], 'program'):
            g[n].removeHinting()


def main(src):
    han = used()
    os.makedirs(OUT, exist_ok=True)
    open(os.path.join(OUT, 'chars.txt'), 'w', encoding='utf-8').write(han + '\n')
    print('한글', len(han))
    for w, n in ((500, 'Medium'), (700, 'Bold'), (800, 'ExtraBold')):
        f = TTFont(os.path.join(src, f'GothicA1-{n}.ttf'))
        cut(f, han + LATIN)
        widen(f, WIDE)
        rename(f, 'Steer Gothic')
        save(f, f'steer-gothic-{w}.woff2')
    f = TTFont(os.path.join(src, 'WantedSans-ExtraBlack.ttf'))
    cut(f, han + LATIN, ('kern',))
    rename(f, 'Steer Black')
    save(f, 'steer-black.woff2')
    f = TTFont(os.path.join(src, 'Archivo.ttf'))
    f = instancer.instantiateVariableFont(f, {'wdth': (100, 125), 'wght': (500, 900)})
    cut(f, LATIN, ('kern', 'tnum'))
    rename(f, 'Steer Wide')
    save(f, 'steer-wide.woff2')


if __name__ == '__main__':
    main(sys.argv[1])
