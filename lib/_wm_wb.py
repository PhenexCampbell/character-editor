# -*- coding: utf-8 -*-
"""去除 WorkBuddy 出图右下角的「AI 生成 / WORKBUDDY」水印。

WorkBuddy 的水印和豆包的不是一回事：
  - 豆包是中等灰度实心字（170~244），用 _wm_remove.py 的色域筛就行；
  - WorkBuddy 是「近白浮雕字」，灰度只有 249~254，色差 <=6，几乎看不见，
    任何按灰度的阈值都会连白底一起命中。

实测（212/213/214/215 四张 1216~1232 x 1536）：
  右下角 box (x>=0.85w, y>=0.90h) 内没有任何真实画面内容
  （g<195 或 sat>45 的像素数为 0），水印字整体落在 x>=0.86w、y>=0.93h。
  所以最稳的做法是：把这块矩形直接刷成纯白（用周围白底的众数色），
  既彻底又不伤画面。

用法：
  python _wm_wb.py <图片> [--out 输出]
  python _wm_wb.py --dir <目录> [--suffix _nowm]
"""
import os
import sys

import numpy as np
from PIL import Image

# 水印所在矩形（相对宽高）
BOX_X = 0.85
BOX_Y = 0.90
# 这块里若出现「真内容」就认为判错了，拒绝刷白
DARK_G = 195      # 灰度低于此 = 有笔画
SAT_HI = 45       # 色差高于此 = 有颜色


def clean(src, dst=None):
    im = Image.open(src).convert('RGB')
    a = np.asarray(im).astype(np.uint8).copy()
    h, w, _ = a.shape
    y0, x0 = int(h * BOX_Y), int(w * BOX_X)

    box = a[y0:, x0:]
    g = box.mean(axis=2)
    sat = box.max(axis=2).astype(np.int16) - box.min(axis=2).astype(np.int16)
    risky = int(((g < DARK_G) | (sat > SAT_HI)).sum())
    if risky > 0:
        # 这块里有画面内容，不能整块刷白
        return {'src': src, 'skipped': True, 'reason': 'box-has-content', 'risky': risky}

    # 取 box 外侧一圈白底的中位数作为填充色（避免个别非纯白画布）
    edge = np.concatenate([
        a[y0 - 3:y0, x0:].reshape(-1, 3),
        a[y0:, x0 - 3:x0].reshape(-1, 3),
    ]).astype(np.float32)
    fill = np.median(edge, axis=0).round().astype(np.uint8)

    # 水印像素标记（供报告）：比周围白底更暗的那些
    wm = int((g < np.median(edge.mean(axis=1)) - 0.5).sum())

    a[y0:, x0:] = fill
    out = dst or src
    Image.fromarray(a).save(out)
    return {'src': src, 'skipped': False, 'watermark_px': wm,
            'fill': fill.tolist(), 'box': [x0, y0, w, h]}


def main():
    args = sys.argv[1:]
    if not args:
        print(__doc__)
        return
    if args[0] == '--dir':
        d = args[1]
        suffix = '_nowm'
        if '--suffix' in args:
            suffix = args[args.index('--suffix') + 1]
        files = [os.path.join(d, f) for f in sorted(os.listdir(d))
                 if f.lower().endswith(('.png', '.jpg', '.jpeg', '.webp'))]
        extra = None
        if '--outdir' in args:
            extra = args[args.index('--outdir') + 1]
            os.makedirs(extra, exist_ok=True)
        ok = skip = 0
        for f in files:
            stem, ext = os.path.splitext(os.path.basename(f))
            dst = os.path.join(extra, stem + suffix + ext) if extra else os.path.join(d, stem + suffix + ext)
            r = clean(f, dst)
            if r['skipped']:
                print('SKIP', os.path.basename(f), r.get('reason'), r.get('risky'))
                skip += 1
            else:
                print('ok', os.path.basename(f), 'wm_px=%d' % r['watermark_px'], '->', os.path.basename(dst))
                ok += 1
        print('done', ok, 'cleaned /', skip, 'skipped')
        return
    src = args[0]
    dst = args[args.index('--out') + 1] if '--out' in args else None
    print(clean(src, dst))


if __name__ == '__main__':
    main()
