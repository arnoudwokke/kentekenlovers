"""Maakt de app-iconen: geel kenteken met EU-band op een kleurige achtergrond.
Gebruik: python3 tools/makeicons.py  (schrijft naar android/app/src/<flavor>/res)"""
import math, os, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter

FONT = '/usr/share/fonts/opentype/inter/InterDisplay-Black.otf'
DENS = {'mdpi': 108, 'hdpi': 162, 'xhdpi': 216, 'xxhdpi': 324, 'xxxhdpi': 432}
PEOPLE = ['#1f78b4', '#e0262d', '#e86fb3', '#e9ab1c']  # Soof, Arnoud, Sarah, Nicole
S = 1728  # tekenmaat (4x xxxhdpi), daarna verkleind

def hexrgb(h): h = h.lstrip('#'); return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))

def background(top, bottom):
    img = Image.new('RGB', (S, S))
    a, b = hexrgb(top), hexrgb(bottom)
    px = img.load()
    for y in range(S):
        for x in range(S):
            t = (x + y) / (2 * S)
            px[x, y] = tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))
    d = ImageDraw.Draw(img, 'RGBA')
    # vrolijke confetti in de kleuren van de spotters
    import random; random.seed(7)
    for i in range(46):
        c = hexrgb(PEOPLE[i % 4]); r = random.randint(18, 46)
        x, y = random.randint(0, S), random.randint(0, S)
        if abs(x - S/2) < S*0.36 and abs(y - S/2) < S*0.2: continue
        d.ellipse([x-r, y-r, x+r, y+r], fill=c + (235,))
    return img

def plate(text):
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    W, H = int(S * 0.54), int(S * 0.22)
    x0, y0 = (S - W) // 2, (S - H) // 2 - int(S*0.01)
    # schaduw
    sh = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle([x0+10, y0+34, x0+W+10, y0+H+34], 40, fill=(0, 0, 0, 120))
    img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(28)))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([x0, y0, x0+W, y0+H], 36, fill=(20, 20, 20))
    m = 12
    d.rounded_rectangle([x0+m, y0+m, x0+W-m, y0+H-m], 30, fill=(247, 198, 0))
    bw = int(H * 0.36)
    d.rounded_rectangle([x0+m, y0+m, x0+m+bw, y0+H-m], 30, fill=(26, 63, 160))
    d.rectangle([x0+m+bw-30, y0+m, x0+m+bw, y0+H-m], fill=(26, 63, 160))
    cx, cy, R = x0+m+bw/2, y0+m+H*0.30, bw*0.27
    for i in range(12):
        a = i / 12 * 2 * math.pi
        sx, sy, r = cx + R*math.sin(a), cy - R*math.cos(a), bw*0.045
        d.ellipse([sx-r, sy-r, sx+r, sy+r], fill=(255, 204, 0))
    f = ImageFont.truetype(FONT, int(H*0.26))
    d.text((cx, y0+H*0.74), 'EU', font=f, fill='white', anchor='mm')
    # tekst, iets smaller geperst zoals een kentekenletter
    f = ImageFont.truetype(FONT, int(H*0.66))
    tw = int(d.textlength(text, font=f)) + 40
    t = Image.new('RGBA', (tw, H), (0, 0, 0, 0))
    ImageDraw.Draw(t).text((tw/2, H*0.52), text, font=f, fill=(17, 17, 17), anchor='mm')
    room = W - bw - m*2 - 60
    nw = min(int(tw*0.82), room)
    t = t.resize((nw, H), Image.LANCZOS)
    img.alpha_composite(t, (int(x0+m+bw+30 + (room-nw)/2 + 10), y0))
    # stickers van de vier spotters
    for i, c in enumerate(PEOPLE):
        r = 30; x = S/2 + (i-1.5)*78; y = y0 + H + 62
        d.ellipse([x-r, y-r, x+r, y+r], fill=hexrgb(c), outline='white', width=10)
    return img

def write(flavor, text, top, bottom):
    base = f'android/app/src/{flavor}/res'
    bg, fg = background(top, bottom), plate(text)
    for dn, px in DENS.items():
        os.makedirs(f'{base}/mipmap-{dn}', exist_ok=True)
        bg.resize((px, px), Image.LANCZOS).save(f'{base}/mipmap-{dn}/ic_bg.png', optimize=True)
        fg.resize((px, px), Image.LANCZOS).save(f'{base}/mipmap-{dn}/ic_fg.png', optimize=True)
    prev = bg.convert('RGBA'); prev.alpha_composite(fg)
    return prev

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else None
    a = write('full', 'STATS', '#1a3fa0', '#7a4fc9')
    b = write('spot', 'SPOT', '#e0262d', '#7a4fc9')
    if out:
        sheet = Image.new('RGBA', (1000, 480), (245, 245, 245, 255))
        mask = Image.new('L', (S, S), 0); ImageDraw.Draw(mask).ellipse([0, 0, S, S], fill=255)
        for i, im in enumerate([a, b]):
            c = im.crop((S*18//108, S*18//108, S*90//108, S*90//108)).resize((400, 400), Image.LANCZOS)
            m = mask.resize((400, 400))
            sheet.paste(c, (60 + i*500, 40), m)
        sheet.save(out)
