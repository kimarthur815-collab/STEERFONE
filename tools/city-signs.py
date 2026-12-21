#!/usr/bin/env python3
"""도시 맵 간판 그림 (python3 tools/city-signs.py) → assets/city/signs.webp 2048×2048
R 글자·관(빛나는 데, 간판 색으로 물듦) · G 번진 빛 · B 판 바탕. 위 512: 세로 간판 16칸(128×512) · 가운데 1024: 가로 간판 16칸(512×256) · 아래 512: 전광판 4칸(512×512)
글자는 흔한 낱말만 (진짜 상호 아님). 글꼴 Noto Sans CJK (OFL)"""
import glob, random, math
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
F = [p for p in glob.glob('/usr/share/fonts/**/*CJK*', recursive=True) if 'Sans' in p and ('Bold' in p or 'Black' in p)] or glob.glob('/usr/share/fonts/**/*CJK*', recursive=True)
font = lambda s: ImageFont.truetype(F[0], s)
random.seed(5)
V = ['拉麺店', '電脳街', '薬局', '龍門酒家', '麻雀', '喫茶店', '二十四時', '宿泊', '夜市', '寿司', '電器修理', '茶餐廳', '歯科', '酒場', '質屋', '占い']
H = ['ラーメン', '新世界', '電脳', '酒場', 'カラオケ', '夜間営業', 'HOTEL', 'BAR', '大排檔', '義体修理', 'NOODLE', '網咖', 'OPEN 24', '海鮮', 'ゲーム', '桑拿']
S = 2048
R = Image.new('L', (S, S), 0); B = Image.new('L', (S, S), 0); r, b = ImageDraw.Draw(R), ImageDraw.Draw(B)
def tube(box, w, rad): r.rounded_rectangle(box, rad, outline=255, width=w)
for i, t in enumerate(V):
    x = i * 128; b.rounded_rectangle((x + 8, 8, x + 119, 503), 12, fill=150 + 60 * (i % 2)); style = i % 3
    if style != 1: tube((x + 14, 14, x + 113, 497), 5, 10)
    if style == 2: tube((x + 24, 24, x + 103, 487), 2, 6)
    n = len(t); s = min(82, int(430 / n)); y = 256 - (s * 1.08) * n / 2
    for c in t: w = r.textlength(c, font=font(s)); r.text((x + 64 - w / 2, y - s * 0.22), c, fill=255, font=font(s)); y += s * 1.08
for i, t in enumerate(H):
    x, y = (i % 4) * 512, 512 + (i // 4) * 256; b.rounded_rectangle((x + 10, y + 10, x + 501, y + 245), 16, fill=140 + 70 * ((i // 2) % 2)); style = (i * 7) % 4
    if style < 2: tube((x + 18, y + 18, x + 493, y + 237), 6, 14)
    if style == 1: tube((x + 32, y + 32, x + 479, y + 223), 3, 10)
    if style == 3: [r.line((x + 24, y + q, x + 487, y + q), fill=255, width=6) for q in (26, 230)]
    s = 170
    while r.textlength(t, font=font(s)) > 420: s -= 4
    w = r.textlength(t, font=font(s)); bb = font(s).getbbox(t); r.text((x + 256 - w / 2, y + 128 - (bb[1] + bb[3]) / 2), t, fill=255, font=font(s))
# 전광판: 지어낸 무늬 (고리·물결·격자·막대)
for i in range(4):
    x, y = i * 512, 1536; b.rectangle((x + 4, y + 4, x + 507, y + 507), fill=255)
    if i == 0:
        for k in range(7): q = 40 + k * 30; r.ellipse((x + 256 - q, y + 256 - q, x + 256 + q, y + 256 + q), outline=255 - k * 26, width=9)
    if i == 1:
        for k in range(16): r.line([(x + 20 + u * 8, y + 60 + k * 26 + 22 * math.sin(u / 7 + k * .5)) for u in range(60)], fill=120 + k * 8, width=6)
    if i == 2:
        for u in range(12):
            for v in range(12):
                if random.random() < .5: r.rectangle((x + 24 + u * 39, y + 24 + v * 39, x + 54 + u * 39, y + 54 + v * 39), fill=random.randint(90, 255))
    if i == 3:
        for u in range(15): h = 60 + 380 * abs(math.sin(u * .7)) * random.uniform(.6, 1); r.rectangle((x + 30 + u * 31, y + 480 - h, x + 50 + u * 31, y + 480), fill=230)
G = ImageChops.lighter(R.filter(ImageFilter.GaussianBlur(9)).point(lambda v: min(255, int(v * 1.7))), R.filter(ImageFilter.GaussianBlur(3)))
im = Image.merge('RGB', (R, G, B)); im.save('assets/city/signs.webp', quality=88, method=6); im.resize((900, 900)).save('/tmp/signs.png'); print(F[0])
