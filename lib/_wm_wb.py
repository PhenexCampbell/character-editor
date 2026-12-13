# -*- coding: utf-8 -*-
"""去除 WorkBuddy 出图右下角的「AI 生成 / WORKBUDDY」水印。

原理（关键，别改回 inpaint）：
  水印是「固定 alpha 的白色浮雕字」，按 over 方式叠在画面上：
      obs = a*W + (1-a)*bg
  纯黑底标定图（_wm_cal_raw.png）里 bg=0，于是直接读到 L = a*W。
  背景因此可以代数反解，不需要猜着补图：
      bg = (obs - L) / (1 - L/255)
  这对地毯绒毛、皮革高光这类复杂纹理也不会糊，而 inpaint 必糊。

  验收口径（比 PSNR 可靠）：处理后的残差与模板 L 的字形相关系数。
  23 张实测：处理前 +0.36~+0.95（中位约 +0.77），处理后中位 0.005、
  最大 0.031 ⇒ 字形结构已压到噪声水平。另用「水印区残差 RMS 对比同图
  干净区」复查，中位比值 0.83（比周围天然纹理还干净）。

水印是**固定像素尺寸** 111x51、贴右下角、边距恒为 10px，
不随画布大小缩放（216 张实测：强命中的 22 张边距全是 10,10）。
匹配分数 < 0.30 认为没有水印，原样返回，避免误伤。

用法：
  python _wm_wb.py <图片> [--out 输出]
  python _wm_wb.py --dir <目录> [--suffix _nowm] [--outdir 目录]
"""
import os
import sys

import numpy as np
import cv2
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
TPL_PATH = os.path.join(HERE, '_wm_L.npy')     # 51x111，从黑底标定图取到的 a*W
MARGIN = 10          # 右下角边距（像素）
SEARCH = 26          # 允许的定位误差
HIT_MIN = 0.30       # 匹配分数低于此 = 没有水印
K = 1.00             # 标定幅度修正。逐图扫描（L>40 强字形核心）最优 K 中位
                     # 1.000、四分位 1.00~1.01，残差与模板相关中位 0.005。
                     # 别再信 0.98：那是在弱像素（L>18）上量出来的假拐点。

_L = None


def _template():
    global _L
    if _L is None:
        _L = np.load(TPL_PATH).astype(np.float32)
    return _L


def _locate(gray):
    h, w = gray.shape
    T = _template()
    th, tw = T.shape
    if th + SEARCH >= h or tw + SEARCH >= w:
        return None
    ys = max(0, h - th - SEARCH)
    xs = max(0, w - tw - SEARCH)
    reg = gray[ys:, xs:]
    if reg.shape[0] < th or reg.shape[1] < tw:
        return None
    res = cv2.matchTemplate(reg, T, cv2.TM_CCOEFF_NORMED)
    _, mx, _, mloc = cv2.minMaxLoc(res)
    return float(mx), xs + mloc[0], ys + mloc[1]


def clean(src, dst=None):
    a = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
    gray = cv2.cvtColor(a.astype(np.uint8), cv2.COLOR_RGB2GRAY).astype(np.float32)

    loc = _locate(gray)
    if loc is None:
        return {'src': src, 'mode': 'skip', 'reason': 'image-too-small'}
    score, x0, y0 = loc
    if score < HIT_MIN:
        return {'src': src, 'mode': 'skip', 'reason': 'no-watermark', 'score': round(score, 3)}

    T = _template()
    th, tw = T.shape
    roi = a[y0:y0 + th, x0:x0 + tw]
    L3 = T[..., None] * K
    t = np.clip(L3 / 255.0, 0, 0.92)
    bg = np.clip((roi - L3) / np.maximum(1 - t, 0.10), 0, 255)
    wgt = np.clip((L3 - 3.0) / 24.0, 0, 1)      # 轻微过渡，避免边缘硬切
    out = a.copy()
    out[y0:y0 + th, x0:x0 + tw] = roi * (1 - wgt) + bg * wgt

    Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(dst or src)
    return {'src': src, 'mode': 'unblend', 'score': round(score, 3), 'box': [x0, y0, tw, th]}


def main():
    args = sys.argv[1:]
    if not args:
        print(__doc__)
        return
    if args[0] == '--dir':
        d = args[1]
        suffix = args[args.index('--suffix') + 1] if '--suffix' in args else '_nowm'
        extra = args[args.index('--outdir') + 1] if '--outdir' in args else None
        if extra:
            os.makedirs(extra, exist_ok=True)
        files = [os.path.join(d, f) for f in sorted(os.listdir(d))
                 if f.lower().endswith(('.png', '.jpg', '.jpeg', '.webp'))]
        ok = skip = 0
        for f in files:
            stem, ext = os.path.splitext(os.path.basename(f))
            dst = os.path.join(extra, stem + suffix + ext) if extra else os.path.join(d, stem + suffix + ext)
            r = clean(f, dst)
            if r['mode'] == 'skip':
                skip += 1
            else:
                ok += 1
                print('ok   %-22s score=%.2f box=%s' % (os.path.basename(f), r['score'], r['box']))
        print('done %d cleaned / %d skipped' % (ok, skip))
        return
    src = args[0]
    dst = args[args.index('--out') + 1] if '--out' in args else None
    print(clean(src, dst))


if __name__ == '__main__':
    main()
