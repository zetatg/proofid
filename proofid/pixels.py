"""Pixel forensics. Pure functions (mirrored in docs/pixels.js):
  - JPEG quantization tables -> estimated save quality, standard vs custom encoder, comments
  - copy-move: blocks of the image that appear twice at a consistent offset (cloning)
  - error level analysis (ELA) statistics: regions that recompress unlike the rest
Decoding pixels needs Pillow (CLI only); the browser uses <canvas>.
"""
from __future__ import annotations

import math
import struct

ZIGZAG = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21,
          28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54,
          47, 55, 62, 63]
STD_LUMA = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51,
            87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101,
            72, 92, 95, 98, 112, 100, 103, 99]


def jpeg_info(b):
    """Quantization tables (natural order), comments, Adobe marker, number of SOF/scan markers."""
    if b[:2] != b"\xff\xd8":
        return None
    tables, comments, adobe, progressive, i = {}, [], False, False, 2
    while i + 4 <= len(b) and b[i] == 0xFF:
        m = b[i + 1]
        if m == 0xD9:
            break
        if 0xD0 <= m <= 0xD7 or m == 0x01:
            i += 2; continue
        ln = struct.unpack(">H", b[i + 2:i + 4])[0]
        seg = b[i + 4:i + 2 + ln]
        if m == 0xDB:
            k = 0
            while k < len(seg):
                pq, tq = seg[k] >> 4, seg[k] & 15
                n = 128 if pq else 64
                vals = [struct.unpack(">H", seg[k + 1 + 2 * j:k + 3 + 2 * j])[0] for j in range(64)] if pq else list(seg[k + 1:k + 65])
                nat = [0] * 64
                for z, v in enumerate(vals):
                    nat[ZIGZAG[z]] = v
                tables[tq] = nat
                k += 1 + n
        elif m == 0xFE:
            comments.append(seg.decode("latin-1", "replace").strip("\x00 "))
        elif m == 0xEE and seg[:5] == b"Adobe":
            adobe = True
        elif m == 0xC2:
            progressive = True
        if m == 0xDA:
            break
        i += 2 + ln
    return {"tables": tables, "comments": comments, "adobe": adobe, "progressive": progressive}


def ijg_table(q, base=STD_LUMA):
    q = max(1, min(100, q))
    scale = 5000 / q if q < 50 else 200 - 2 * q
    return [max(1, min(255, int((v * scale + 50) // 100))) for v in base]


def estimate_quality(luma):
    """-> (quality 1..100, standard: bool). standard=True if the table is exactly libjpeg's at that quality."""
    best, best_err = 0, None
    for q in range(1, 101):
        t = ijg_table(q)
        err = sum(abs(a - b) for a, b in zip(t, luma))
        if best_err is None or err < best_err:
            best, best_err = q, err
    return best, best_err == 0


def jpeg_report(b):
    info = jpeg_info(b)
    if not info or 0 not in info["tables"]:
        return None
    q, std = estimate_quality(info["tables"][0])
    return {"quality": q, "standard_tables": std, "tables": len(info["tables"]), "comments": info["comments"],
            "adobe": info["adobe"], "progressive": info["progressive"]}


# --- copy-move ------------------------------------------------------------------------------------

def copymove(gray, w, h, block=8, step=1, min_grad=3.0, max_coherence=0.6, min_shift=24, min_votes=8, tol=2.5, q=6, max_bucket=200, reach=8):
    """gray: list of 0..255 ints, row-major. -> {found, shift, votes, src, dst} with boxes [x0,y0,x1,y1].

    1. Keep blocks with real texture: enough gradient energy, and gradients pointing in many
       directions (structure-tensor coherence below `max_coherence`), so not flat sky, not an edge.
    2. Signature: the means of the block's 4x4 sub-cells minus the block mean (16 numbers).
    3. Candidate twins share a bucket keyed on the 4 quadrant averages, on two grids offset by half
       a bucket, so near-identical blocks meet; a pair counts if all 16 numbers are within `tol`.
    4. Pairs far apart vote for their offset. A clone = a dense, connected patch voting for one offset."""
    sub = block // 4
    feats = []
    for y in range(0, h - block + 1, step):
        for x in range(0, w - block + 1, step):
            jxx = jyy = jxy = 0
            for yy in range(block - 1):
                base = (y + yy) * w + x
                for xx in range(block - 1):
                    v = gray[base + xx]
                    a = gray[base + xx + 1] - v
                    c = gray[base + w + xx] - v
                    jxx += a * a; jyy += c * c; jxy += a * c
            n = (block - 1) * (block - 1)
            if (jxx + jyy) / n < min_grad * min_grad:
                continue
            if math.sqrt((jxx - jyy) ** 2 + 4 * jxy * jxy) / (jxx + jyy) > max_coherence:
                continue                      # one dominant direction = an edge, not texture
            cells = []
            for cy in range(4):
                for cx in range(4):
                    t = 0
                    for yy in range(sub):
                        base = (y + cy * sub + yy) * w + x + cx * sub
                        for xx in range(sub):
                            t += gray[base + xx]
                    cells.append(t / (sub * sub))
            mean = sum(cells) / 16
            f = [c - mean for c in cells]
            quad = [(f[0] + f[1] + f[4] + f[5]) / 4, (f[2] + f[3] + f[6] + f[7]) / 4,
                    (f[8] + f[9] + f[12] + f[13]) / 4, (f[10] + f[11] + f[14] + f[15]) / 4]
            feats.append((x, y, f, quad))
    pairs_seen = set()
    votes = {}
    for off in (0.0, q / 2):
        buckets = {}
        for i, (_x, _y, _f, quad) in enumerate(feats):
            buckets.setdefault(tuple(math.floor((v + off) / q) for v in quad), []).append(i)
        for key in sorted(buckets):
            idx = buckets[key]
            if len(idx) > max_bucket:
                continue
            for a_i in range(len(idx)):
                xa, ya, fa, _ = feats[idx[a_i]]
                for b_i in range(a_i + 1, len(idx)):
                    xb, yb, fb, _ = feats[idx[b_i]]
                    if abs(xb - xa) + abs(yb - ya) < min_shift:
                        continue
                    if max(abs(u - v) for u, v in zip(fa, fb)) > tol:
                        continue
                    (x1, y1), (x2, y2) = sorted([(xa, ya), (xb, yb)])
                    if (x1, y1, x2, y2) in pairs_seen:
                        continue
                    pairs_seen.add((x1, y1, x2, y2))
                    votes.setdefault((x2 - x1, y2 - y1), []).append(((x1, y1), (x2, y2)))
    # A real clone gives a dense, connected patch of matching blocks; chance matches are scattered.
    best = None
    ranked = sorted(votes.items(), key=lambda kv: (-len(kv[1]), kv[0][0], kv[0][1]))
    for shift, pairs in ranked[:40]:
        if len(pairs) < min_votes:
            break
        comp = _largest_cluster([p[0] for p in pairs], reach)
        if len(comp) >= min_votes and (best is None or len(comp) > len(best[1])):
            best = (shift, [p for p in pairs if p[0] in comp])
    top = len(ranked[0][1]) if ranked else 0
    if best is None:
        return {"found": False, "votes": top, "blocks": len(feats)}
    shift, pairs = best
    box = lambda pts: [min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts) + block, max(p[1] for p in pts) + block]
    return {"found": True, "shift": list(shift), "votes": len(pairs), "blocks": len(feats),
            "src": box([p[0] for p in pairs]), "dst": box([p[1] for p in pairs])}


def _largest_cluster(points, reach):
    """Largest group of points connected by steps of at most `reach` in x and y."""
    pts = set(points)
    best, seen = set(), set()
    for p in sorted(pts):
        if p in seen:
            continue
        comp, stack = set(), [p]
        seen.add(p)
        while stack:
            q = stack.pop(); comp.add(q)
            for r in pts:
                if r not in seen and abs(r[0] - q[0]) <= reach and abs(r[1] - q[1]) <= reach:
                    seen.add(r); stack.append(r)
        if len(comp) > len(best):
            best = comp
    return best


# --- error level analysis ---------------------------------------------------------------------------

def ela_stats(diff, w, h, cell=16, z=3.0):
    """diff: per-pixel recompression error (0..255). -> mean error, outlier cells (much higher error)."""
    gw, gh = w // cell, h // cell
    means = []
    for gy in range(gh):
        for gx in range(gw):
            t = 0
            for yy in range(cell):
                base = (gy * cell + yy) * w + gx * cell
                for xx in range(cell):
                    t += diff[base + xx]
            means.append(t / (cell * cell))
    if not means:
        return {"mean": 0.0, "outliers": [], "box": None}
    mu = sum(means) / len(means)
    sd = math.sqrt(sum((m - mu) ** 2 for m in means) / len(means)) or 1e-9
    out = [i for i, m in enumerate(means) if (m - mu) / sd > z and m > mu * 2]
    box = None
    if out:
        xs = [i % gw for i in out]; ys = [i // gw for i in out]
        box = [min(xs) * cell, min(ys) * cell, (max(xs) + 1) * cell, (max(ys) + 1) * cell]
    return {"mean": round(mu, 3), "outliers": len(out), "cells": len(means), "box": box}


def decode_gray(path_or_bytes, max_w=480):
    """Pillow: grayscale pixels, downscaled to at most max_w wide. -> (list, w, h)"""
    import io
    from PIL import Image
    im = Image.open(io.BytesIO(path_or_bytes) if isinstance(path_or_bytes, (bytes, bytearray)) else path_or_bytes)
    im = im.convert("L")
    if im.width > max_w:
        im = im.resize((max_w, round(im.height * max_w / im.width)), Image.BILINEAR)
    return list(im.getdata()), im.width, im.height


def ela_diff(data, quality=90, max_w=480):
    """Pillow: per-pixel max channel difference after re-saving at `quality`. -> (list, w, h)"""
    import io
    from PIL import Image, ImageChops
    im = Image.open(io.BytesIO(data)).convert("RGB")
    if im.width > max_w:
        im = im.resize((max_w, round(im.height * max_w / im.width)), Image.BILINEAR)
    buf = io.BytesIO(); im.save(buf, "JPEG", quality=quality)
    d = ImageChops.difference(im, Image.open(io.BytesIO(buf.getvalue())).convert("RGB"))
    r, g, b = d.split()
    return [max(x) for x in zip(r.getdata(), g.getdata(), b.getdata())], im.width, im.height
