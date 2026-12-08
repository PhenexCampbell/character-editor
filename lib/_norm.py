# -*- coding: utf-8 -*-
"""把立绘按纯白底抠出人物，缩放到指定像素高，脚底贴近画布下沿。
用法: python _norm.py <png> <targetHeightPx> [canvasW] [canvasH]
原地覆盖（先写临时文件再替换）。
"""
import sys
from PIL import Image

CANVAS_W, CANVAS_H = 1024, 1360
BOTTOM_MARGIN = 16


def main():
    path = sys.argv[1]
    target = int(sys.argv[2])
    cw = int(sys.argv[3]) if len(sys.argv) > 3 else CANVAS_W
    ch = int(sys.argv[4]) if len(sys.argv) > 4 else CANVAS_H

    im = Image.open(path).convert("RGB")
    w, h = im.size
    px = im.load()

    # 前景 = 明显比白底暗的像素（线稿/阴影都会命中；白衣服靠描边兜住）
    def is_fg(r, g, b):
        return r < 236 or g < 236 or b < 236

    rows = []
    for y in range(h):
        cnt = 0
        for x in range(0, w, 2):
            r, g, b = px[x, y]
            if is_fg(r, g, b):
                cnt += 1
        rows.append(cnt)
    cols = [0] * w
    for x in range(w):
        cnt = 0
        for y in range(0, h, 2):
            r, g, b = px[x, y]
            if is_fg(r, g, b):
                cnt += 1
        cols[x] = cnt

    def span(arr, thr):
        idx = [i for i, c in enumerate(arr) if c > thr]
        return (idx[0], idx[-1]) if idx else None

    rs = span(rows, 3)
    cs = span(cols, 3)
    if not rs or not cs:
        print("no foreground")
        return 0
    top, bottom = rs
    left, right = cs
    # 保险：背景杂质导致的离谱 bbox 就不动
    if bottom - top < h * 0.25 or right - left < w * 0.08:
        print("bbox too small, skip")
        return 0

    crop = im.crop((left, top, right + 1, bottom + 1))
    cwid, chgt = crop.size
    scale = target / float(chgt)
    nw, nh = max(1, round(cwid * scale)), target
    if nw > cw - 40:
        s2 = (cw - 40) / float(cwid)
        nw, nh = cw - 40, max(1, round(chgt * s2))
    crop = crop.resize((nw, nh), Image.LANCZOS)

    canvas = Image.new("RGB", (cw, ch), (255, 255, 255))
    x = (cw - nw) // 2
    y = ch - BOTTOM_MARGIN - nh
    if y < 0:
        y = 0
    canvas.paste(crop, (x, y))
    canvas.save(path, "PNG")
    print("norm %dx%d -> %dx%d at y=%d" % (cwid, chgt, nw, nh, y))
    return 0


if __name__ == "__main__":
    sys.exit(main())
