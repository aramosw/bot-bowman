"""One-off: the lower-case s from Hanken Grotesk at weight 700, as polygons in the 120-unit icon box
(centred, above the rope), for scripts/make-icons.py. Needs fontTools and brotli:
  pip install fonttools brotli; python scripts/extract-icon-s.py public/fonts/hanken-grotesk.woff2 > scripts/icon-s.json
"""
import io
import json
import sys

from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

font = TTFont(sys.argv[1])
font.flavor = None
bold = instantiateVariableFont(font, {'wght': 700})
buf = io.BytesIO()
bold.save(buf)
buf.seek(0)
bold = TTFont(buf)
gs = bold.getGlyphSet()
name = bold.getBestCmap()[ord('s')]


class Flatten(BasePen):
    def __init__(self, glyphset, steps=12):
        super().__init__(glyphset)
        self.contours, self.cur, self.steps = [], [], steps

    def _moveTo(self, p):
        self.cur = [p]

    def _lineTo(self, p):
        self.cur.append(p)

    def _curveToOne(self, p1, p2, p3):
        p0 = self.cur[-1]
        for i in range(1, self.steps + 1):
            t = i / self.steps
            mt = 1 - t
            self.cur.append((mt ** 3 * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t ** 3 * p3[0],
                             mt ** 3 * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t ** 3 * p3[1]))

    def _qCurveToOne(self, p1, p2):
        p0 = self.cur[-1]
        for i in range(1, self.steps + 1):
            t = i / self.steps
            mt = 1 - t
            self.cur.append((mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0], mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1]))

    def _closePath(self):
        if self.cur:
            self.contours.append(self.cur)
        self.cur = []

    _endPath = _closePath


pen = Flatten(gs)
gs[name].draw(pen)
xs = [x for c in pen.contours for x, _ in c]
ys = [y for c in pen.contours for _, y in c]
w, h = max(xs) - min(xs), max(ys) - min(ys)
target_h = 54.0
k = target_h / h
cx, top = 60.0, 18.0
out = [[[round(cx + (x - (min(xs) + w / 2)) * k, 2), round(top + (max(ys) - y) * k, 2)] for x, y in c] for c in pen.contours]
print(json.dumps(out))
