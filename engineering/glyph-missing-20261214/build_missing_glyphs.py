"""依 fonts/missing-glyphs.json 的 recipe，從匯文明朝現成字形組出缺字，輸出 woff2。

用法：python3.13 build_missing_glyphs.py [--font 匯文明朝.ttf] [--out 輸出.woff2] [--right-dx N]
--right-dx 覆蓋第一列 recipe 的 right.dx，樣張比參數用。
輪廓全部取自匯文明朝（CC0），只做水平平移，不縮放，所以筆畫粗細與周圍的字一致。
需要 fontTools 與 brotli。
"""
import argparse, json, os
from fontTools.ttLib import TTFont
from fontTools.fontBuilder import FontBuilder
from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphCoordinates
from fontTools.ttLib.tables import ttProgram

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
DEFAULT_FONT = os.path.expanduser('~/Documents/Font_Library/fonts/HuiwenMincho-Improved.ttf')


def take_contours(font, char, indexes, dx, scale_x=1.0):
    """取 char 字形中指定編號的輪廓，回傳 (座標, 旗標, 輪廓終點) 並平移 dx。"""
    glyf = font['glyf']
    g = glyf[font.getBestCmap()[ord(char)]]
    assert g.numberOfContours > 0, f'{char} 不是單純輪廓字形'
    coords, ends, flags = g.getCoordinates(glyf)
    sel = []
    start = 0
    for i, end in enumerate(ends):
        if i in indexes:
            sel += [x for x, _ in coords[start:end + 1]]
        start = end + 1
    x0 = min(sel)  # 水平縮放以所取輪廓的左緣為軸，筆畫粗細隨縮放而變，recipe 只在必要時才設 scale_x
    out_c, out_f, out_e, start = [], [], [], 0
    for i, end in enumerate(ends):
        if i in indexes:
            out_c += [(round(x0 + (x - x0) * scale_x) + dx, y) for x, y in coords[start:end + 1]]
            out_f += [f & 1 for f in flags[start:end + 1]]  # 只留 on-curve 位元
            out_e.append(len(out_c) - 1)
        start = end + 1
    assert len(out_e) == len(indexes), (char, indexes, len(ends))
    return out_c, out_f, out_e


def compose(font, recipe, right_dx=None):
    coords, flags, ends = [], [], []
    for side in ('left', 'right'):
        r = recipe[side]
        dx = r.get('dx', 0)
        if side == 'right' and right_dx is not None:
            dx = right_dx
        c, f, e = take_contours(font, r['from'], set(r['contours']), dx, r.get('scale_x', 1.0))
        ends += [x + len(coords) for x in e]
        coords += c
        flags += f
    g = Glyph()
    g.numberOfContours = len(ends)
    g.coordinates = GlyphCoordinates(coords)
    g.flags = bytearray(flags)
    g.endPtsOfContours = ends
    g.program = ttProgram.Program()
    g.program.fromBytecode(b'')
    return g


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--font', default=os.environ.get('HUIWEN_TTF', DEFAULT_FONT))
    ap.add_argument('--out', default=os.path.join(ROOT, 'fonts', 'HuiwenMincho-missing.woff2'))
    ap.add_argument('--table', default=os.path.join(ROOT, 'fonts', 'missing-glyphs.json'))
    ap.add_argument('--right-dx', type=int, default=None)
    a = ap.parse_args()
    table = json.load(open(a.table, encoding='utf8'))
    src = TTFont(a.font, recalcTimestamp=False)
    upm = src['head'].unitsPerEm
    notdef = Glyph()
    notdef.numberOfContours = 0
    glyphs, order, cmap = {'.notdef': notdef}, ['.notdef'], {}
    for i, e in enumerate(table['entries']):
        cp = int(e['codepoint'][2:], 16)
        assert ord(e['char']) == cp, e
        name = 'u%X' % cp
        glyphs[name] = compose(src, e['recipe'], a.right_dx if i == 0 else None)
        order.append(name)
        cmap[cp] = name
    fb = FontBuilder(upm, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    metrics = {}
    for n in order:
        gl = fb.font['glyf'][n]
        gl.recalcBounds(fb.font['glyf'])
        metrics[n] = (upm, gl.xMin if gl.numberOfContours else 0)
    fb.setupHorizontalMetrics(metrics)
    h, o = src['hhea'], src['OS/2']
    fb.setupHorizontalHeader(ascent=h.ascent, descent=h.descent, lineGap=h.lineGap)
    fam = table['family']
    fb.setupNameTable({
        'familyName': fam, 'styleName': 'Regular',
        'copyright': '汇文明朝体 (Huiwen-mincho), CC0 1.0; outlines recomposed by Phenom for missing glyphs.',
        'uniqueFontIdentifier': fam + ' Regular', 'fullName': fam + ' Regular',
        'psName': fam.replace(' ', '') + '-Regular', 'version': 'Version 1.000',
    })
    fb.setupOS2(sTypoAscender=o.sTypoAscender, sTypoDescender=o.sTypoDescender,
                sTypoLineGap=o.sTypoLineGap, usWinAscent=o.usWinAscent,
                usWinDescent=o.usWinDescent, fsType=0)
    fb.setupPost()
    fb.font.flavor = 'woff2' if a.out.endswith('.woff2') else None
    fb.font.save(a.out)
    print('wrote', a.out, os.path.getsize(a.out), 'bytes;', len(cmap), 'codepoints')


if __name__ == '__main__':
    main()
