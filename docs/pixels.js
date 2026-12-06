// Pixel forensics: mirrors proofid/pixels.py (same numbers, same decisions).
export const ZIGZAG = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63];
const STD_LUMA = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99];

export function jpegInfo(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  const tables = {}, comments = []; let adobe = false, progressive = false, i = 2;
  while (i + 4 <= b.length && b[i] === 0xff) {
    const m = b[i + 1];
    if (m === 0xd9) break;
    if ((m >= 0xd0 && m <= 0xd7) || m === 0x01) { i += 2; continue; }
    const ln = (b[i + 2] << 8) + b[i + 3], seg = b.subarray(i + 4, i + 2 + ln);
    if (m === 0xdb) {
      let k = 0;
      while (k < seg.length) {
        const pq = seg[k] >> 4, tq = seg[k] & 15, n = pq ? 128 : 64;
        const vals = []; for (let j = 0; j < 64; j++) vals.push(pq ? (seg[k + 1 + 2 * j] << 8) + seg[k + 2 + 2 * j] : seg[k + 1 + j]);
        const nat = new Array(64).fill(0); vals.forEach((v, z) => { nat[ZIGZAG[z]] = v; });
        tables[tq] = nat; k += 1 + n;
      }
    } else if (m === 0xfe) comments.push(String.fromCharCode(...seg).replace(/^[\0 ]+|[\0 ]+$/g, ""));
    else if (m === 0xee && String.fromCharCode(...seg.subarray(0, 5)) === "Adobe") adobe = true;
    else if (m === 0xc2) progressive = true;
    if (m === 0xda) break;
    i += 2 + ln;
  }
  return { tables, comments, adobe, progressive };
}
export function ijgTable(q, base = STD_LUMA) {
  q = Math.max(1, Math.min(100, q));
  const scale = q < 50 ? 5000 / q : 200 - 2 * q;
  return base.map((v) => Math.max(1, Math.min(255, Math.floor((v * scale + 50) / 100))));
}
export function estimateQuality(luma) {
  let best = 0, bestErr = null;
  for (let q = 1; q <= 100; q++) {
    const t = ijgTable(q); let err = 0; for (let k = 0; k < 64; k++) err += Math.abs(t[k] - luma[k]);
    if (bestErr === null || err < bestErr) { best = q; bestErr = err; }
  }
  return [best, bestErr === 0];
}
export function jpegReport(b) {
  const info = jpegInfo(b);
  if (!info || !(0 in info.tables)) return null;
  const [quality, standard] = estimateQuality(info.tables[0]);
  return { quality, standard_tables: standard, tables: Object.keys(info.tables).length, comments: info.comments, adobe: info.adobe, progressive: info.progressive };
}

export function copymove(gray, w, h, { block = 8, step = 1, min_grad = 3.0, max_coherence = 0.6, min_shift = 24, min_votes = 8, tol = 2.5, q = 6, max_bucket = 200, reach = 8 } = {}) {
  const sub = block / 4, feats = [];
  for (let y = 0; y <= h - block; y += step) for (let x = 0; x <= w - block; x += step) {
    let jxx = 0, jyy = 0, jxy = 0;
    for (let yy = 0; yy < block - 1; yy++) { const base = (y + yy) * w + x;
      for (let xx = 0; xx < block - 1; xx++) { const v = gray[base + xx], a = gray[base + xx + 1] - v, c = gray[base + w + xx] - v; jxx += a * a; jyy += c * c; jxy += a * c; } }
    const n = (block - 1) * (block - 1);
    if ((jxx + jyy) / n < min_grad * min_grad) continue;
    if (Math.sqrt((jxx - jyy) ** 2 + 4 * jxy * jxy) / (jxx + jyy) > max_coherence) continue;
    const cells = [];
    for (let cy = 0; cy < 4; cy++) for (let cx = 0; cx < 4; cx++) {
      let t = 0;
      for (let yy = 0; yy < sub; yy++) { const base = (y + cy * sub + yy) * w + x + cx * sub; for (let xx = 0; xx < sub; xx++) t += gray[base + xx]; }
      cells.push(t / (sub * sub));
    }
    let s = 0; for (const c of cells) s += c;
    const mean = s / 16, f = cells.map((c) => c - mean);
    const quad = [(f[0] + f[1] + f[4] + f[5]) / 4, (f[2] + f[3] + f[6] + f[7]) / 4, (f[8] + f[9] + f[12] + f[13]) / 4, (f[10] + f[11] + f[14] + f[15]) / 4];
    feats.push([x, y, f, quad]);
  }
  const seen = new Set(), votes = new Map();
  for (const off of [0, q / 2]) {
    const buckets = new Map();
    feats.forEach((ft, i) => { const k = ft[3].map((v) => Math.floor((v + off) / q)).join(","); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(i); });
    for (const idx of buckets.values()) {
      if (idx.length > max_bucket) continue;
      for (let ai = 0; ai < idx.length; ai++) {
        const [xa, ya, fa] = feats[idx[ai]];
        for (let bi = ai + 1; bi < idx.length; bi++) {
          const [xb, yb, fb] = feats[idx[bi]];
          if (Math.abs(xb - xa) + Math.abs(yb - ya) < min_shift) continue;
          let d = 0; for (let k = 0; k < 16; k++) { const e = Math.abs(fa[k] - fb[k]); if (e > d) d = e; }
          if (d > tol) continue;
          const [p1, p2] = xa < xb || (xa === xb && ya <= yb) ? [[xa, ya], [xb, yb]] : [[xb, yb], [xa, ya]];
          const key = `${p1[0]},${p1[1]},${p2[0]},${p2[1]}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const sk = `${p2[0] - p1[0]},${p2[1] - p1[1]}`;
          if (!votes.has(sk)) votes.set(sk, []);
          votes.get(sk).push([p1, p2]);
        }
      }
    }
  }
  const ranked = [...votes].map(([k, v]) => [k.split(",").map(Number), v]).sort((a, b) => b[1].length - a[1].length || a[0][0] - b[0][0] || a[0][1] - b[0][1]);
  let best = null;
  for (const [shift, pairs] of ranked.slice(0, 40)) {
    if (pairs.length < min_votes) break;
    const comp = largestCluster(pairs.map((p) => p[0]), reach);
    if (comp.size >= min_votes && (!best || comp.size > best[1].length)) best = [shift, pairs.filter((p) => comp.has(`${p[0][0]},${p[0][1]}`))];
  }
  const top = ranked.length ? ranked[0][1].length : 0;
  if (!best) return { found: false, votes: top, blocks: feats.length };
  const [shift, pairs] = best;
  const box = (pts) => [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])) + block, Math.max(...pts.map((p) => p[1])) + block];
  return { found: true, shift, votes: pairs.length, blocks: feats.length, src: box(pairs.map((p) => p[0])), dst: box(pairs.map((p) => p[1])) };
}

function largestCluster(points, reach) {
  const pts = [...new Map(points.map((p) => [`${p[0]},${p[1]}`, p])).values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const seen = new Set(); let best = new Set();
  for (const p of pts) {
    const pk = `${p[0]},${p[1]}`;
    if (seen.has(pk)) continue;
    const comp = new Set(), stack = [p]; seen.add(pk);
    while (stack.length) {
      const qq = stack.pop(); comp.add(`${qq[0]},${qq[1]}`);
      for (const r of pts) { const rk = `${r[0]},${r[1]}`; if (!seen.has(rk) && Math.abs(r[0] - qq[0]) <= reach && Math.abs(r[1] - qq[1]) <= reach) { seen.add(rk); stack.push(r); } }
    }
    if (comp.size > best.size) best = comp;
  }
  return best;
}

export function elaStats(diff, w, h, cell = 16, z = 3.0) {
  const gw = Math.floor(w / cell), gh = Math.floor(h / cell), means = [];
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    let t = 0;
    for (let yy = 0; yy < cell; yy++) { const base = (gy * cell + yy) * w + gx * cell; for (let xx = 0; xx < cell; xx++) t += diff[base + xx]; }
    means.push(t / (cell * cell));
  }
  if (!means.length) return { mean: 0, outliers: [], box: null };
  const mu = means.reduce((a, b) => a + b, 0) / means.length;
  const sd = Math.sqrt(means.reduce((a, m) => a + (m - mu) ** 2, 0) / means.length) || 1e-9;
  const out = []; means.forEach((m, i) => { if ((m - mu) / sd > z && m > mu * 2) out.push(i); });
  let box = null;
  if (out.length) { const xs = out.map((i) => i % gw), ys = out.map((i) => Math.floor(i / gw)); box = [Math.min(...xs) * cell, Math.min(...ys) * cell, (Math.max(...xs) + 1) * cell, (Math.max(...ys) + 1) * cell]; }
  return { mean: Math.round(mu * 1000) / 1000, outliers: out.length, cells: means.length, box };
}

// --- browser-only: decode, ELA image ---------------------------------------------------------
export async function loadImage(blob, maxW = 480) {
  const bmp = await createImageBitmap(blob);
  const w = Math.min(maxW, bmp.width), h = Math.round(bmp.height * w / bmp.width);
  const cv = new OffscreenCanvas(w, h), ctx = cv.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0, w, h);
  return { cv, ctx, w, h, full: [bmp.width, bmp.height] };
}
export const toGray = (rgba) => { const g = new Uint8Array(rgba.length / 4); for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = Math.round(0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]); return g; };

// Re-save at `quality` and measure the difference; returns a heat image and per-pixel errors.
export async function ela(img, quality = 0.9) {
  const orig = img.ctx.getImageData(0, 0, img.w, img.h).data;
  const blob = await img.cv.convertToBlob({ type: "image/jpeg", quality });
  const re = await createImageBitmap(blob);
  const cv = new OffscreenCanvas(img.w, img.h), ctx = cv.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(re, 0, 0);
  const again = ctx.getImageData(0, 0, img.w, img.h).data;
  const diff = new Uint8Array(img.w * img.h); let max = 1;
  for (let i = 0, j = 0; j < diff.length; i += 4, j++) { const d = Math.max(Math.abs(orig[i] - again[i]), Math.abs(orig[i + 1] - again[i + 1]), Math.abs(orig[i + 2] - again[i + 2])); diff[j] = d; if (d > max) max = d; }
  const out = ctx.createImageData(img.w, img.h), k = 255 / Math.min(max, 40);
  for (let j = 0; j < diff.length; j++) { const v = Math.min(255, diff[j] * k); out.data[j * 4] = v; out.data[j * 4 + 1] = v * 0.85; out.data[j * 4 + 2] = v * 0.4; out.data[j * 4 + 3] = 255; }
  ctx.putImageData(out, 0, 0);
  return { diff, heat: await cv.convertToBlob({ type: "image/png" }) };
}
