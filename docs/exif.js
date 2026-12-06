// EXIF reader: mirrors proofid/exif.py (copied from zetatg/geotrace).

const TAGS_0 = { 0x010f: "make", 0x0110: "model", 0x0131: "software", 0x0132: "modified", 0x013b: "artist", 0x013c: "host_computer", 0x8298: "copyright" };
const TAGS_EXIF = { 0x9003: "taken", 0x9011: "offset", 0xa434: "lens", 0xa431: "serial", 0xa435: "lens_serial", 0xa430: "owner", 0xa420: "unique_id", 0xa002: "width", 0xa003: "height" };
const SIZES = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
const r7 = (x) => Math.floor(x * 1e7 + 0.5) / 1e7;
const py1 = (x) => Math.floor(x * 10 + 0.5) / 10; // same half-up rule as exif.py

class Tiff {
  constructor(b) {
    if (b[0] === 0x49 && b[1] === 0x49) this.le = true;
    else if (b[0] === 0x4d && b[1] === 0x4d) this.le = false;
    else throw new Error("not TIFF");
    this.b = b; this.v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  }
  u16(o) { return this.v.getUint16(o, this.le); }
  u32(o) { return this.v.getUint32(o, this.le); }
  ifd(off) {
    const out = new Map();
    if (off <= 0 || off + 2 > this.b.length) return [out, 0];
    const n = this.u16(off);
    for (let k = 0; k < Math.min(n, 512); k++) {
      const e = off + 2 + k * 12;
      if (e + 12 > this.b.length) break;
      const tag = this.u16(e), typ = this.u16(e + 2), cnt = this.u32(e + 4);
      const size = (SIZES[typ] || 0) * cnt;
      if (size === 0 || size > 1 << 20) continue;
      const p = size <= 4 ? e + 8 : this.u32(e + 8);
      if (p + size > this.b.length) continue;
      try { out.set(tag, this.val(typ, cnt, p)); } catch { /* skip */ }
    }
    const at = off + 2 + n * 12;
    return [out, at + 4 <= this.b.length ? this.u32(at) : 0];
  }
  val(typ, cnt, p) {
    const b = this.b;
    if (typ === 2) {
      let end = p; while (end < p + cnt && b[end] !== 0) end++;
      return new TextDecoder("utf-8").decode(b.subarray(p, end)).trim();
    }
    if (typ === 7) return b.subarray(p, p + cnt);
    if (typ === 1) return [...b.subarray(p, p + cnt)];
    const out = [];
    for (let i = 0; i < cnt; i++) {
      if (typ === 3) out.push(this.v.getUint16(p + 2 * i, this.le));
      else if (typ === 4) out.push(this.v.getUint32(p + 4 * i, this.le));
      else if (typ === 9) out.push(this.v.getInt32(p + 4 * i, this.le));
      else {
        const num = typ === 5 ? this.v.getUint32(p + 8 * i, this.le) : this.v.getInt32(p + 8 * i, this.le);
        const den = typ === 5 ? this.v.getUint32(p + 8 * i + 4, this.le) : this.v.getInt32(p + 8 * i + 4, this.le);
        out.push(den ? num / den : 0);
      }
    }
    return out;
  }
}

const first = (v) => (Array.isArray(v) && v.length ? v[0] : v);
function dms(v, ref) {
  if (!Array.isArray(v) || v.length < 3) return null;
  const x = v[0] + v[1] / 60 + v[2] / 3600;
  return ref === "S" || ref === "W" ? -x : x;
}
const pad2 = (n) => String(Math.trunc(n)).padStart(2, "0");
export function parseTiff(b) {
  const t = new Tiff(b);
  if (t.u16(2) !== 42) throw new Error("bad TIFF magic");
  const out = {};
  let thumb = null;
  const [ifd0, ifd1Off] = t.ifd(t.u32(4));
  for (const [tag, name] of Object.entries(TAGS_0)) { const v = ifd0.get(+tag); if (typeof v === "string" && v) out[name] = v; }
  if (ifd0.has(0x8769)) {
    const [ex] = t.ifd(first(ifd0.get(0x8769)));
    for (const [tag, name] of Object.entries(TAGS_EXIF)) {
      const v = ex.get(+tag);
      if (typeof v === "string" && v) out[name] = v;
      else if (Array.isArray(v) && v.length && (name === "width" || name === "height")) out[name] = Math.trunc(v[0]);
    }
  }
  if (ifd0.has(0x8825)) {
    const [g] = t.ifd(first(ifd0.get(0x8825)));
    const lat = dms(g.get(2), g.get(1)), lon = dms(g.get(4), g.get(3));
    if (lat !== null && lon !== null && !(lat === 0 && lon === 0) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) { out.lat = r7(lat); out.lon = r7(lon); }
    const alt = g.get(6);
    if (Array.isArray(alt) && alt.length) {
      let ref = g.has(5) ? first(g.get(5)) : 0;
      if (ref instanceof Uint8Array) ref = ref.length ? ref[0] : 0;
      out.alt = py1(ref === 1 ? -alt[0] : alt[0]);
    }
    const dir = g.get(0x11);
    if (Array.isArray(dir) && dir.length) out.direction = py1(dir[0]);
    const ds = g.get(0x1d), ts = g.get(7);
    if (typeof ds === "string" && Array.isArray(ts) && ts.length >= 3) out.gps_time = `${ds.replace(/:/g, "-")} ${pad2(ts[0])}:${pad2(ts[1])}:${pad2(ts[2])} UTC`;
  }
  if (ifd1Off) {
    const [ifd1] = t.ifd(ifd1Off);
    if (ifd1.has(0x0201) && ifd1.has(0x0202) && first(ifd1.get(0x0202))) {
      out.thumbnail = true;
      const o = first(ifd1.get(0x0201)), n = first(ifd1.get(0x0202));
      if (o + n <= b.length) thumb = b.subarray(o, o + n);
    }
  }
  return [out, thumb];
}

const ascii = (b, s, n) => String.fromCharCode(...b.subarray(s, s + n));
const be32 = (b, o) => ((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];
const be16 = (b, o) => (b[o] << 8) + b[o + 1];
const le32 = (b, o) => b[o] + (b[o + 1] << 8) + (b[o + 2] << 16) + ((b[o + 3] << 24) >>> 0);

function jpeg(b) {
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xd9 || m === 0xda) return null;
    const ln = be16(b, i + 2);
    if (m === 0xe1 && ascii(b, i + 4, 6) === "Exif\0\0") return b.subarray(i + 10, i + 2 + ln);
    i += 2 + ln;
  }
  return null;
}
function png(b) {
  let i = 8;
  while (i + 8 <= b.length) {
    const ln = be32(b, i), typ = ascii(b, i + 4, 4);
    if (typ === "eXIf") return b.subarray(i + 8, i + 8 + ln);
    if (typ === "IEND") return null;
    i += 12 + ln;
  }
  return null;
}
function webp(b) {
  let i = 12;
  while (i + 8 <= b.length) {
    const typ = ascii(b, i, 4), ln = le32(b, i + 4);
    if (typ === "EXIF") { const d = b.subarray(i + 8, i + 8 + ln); return ascii(d, 0, 6) === "Exif\0\0" ? d.subarray(6) : d; }
    i += 8 + ln + (ln & 1);
  }
  return null;
}
function* boxes(b, s, e) {
  while (s + 8 <= e) {
    let size = be32(b, s), hdr = 8;
    const typ = ascii(b, s + 4, 4);
    if (size === 1) { size = be32(b, s + 8) * 2 ** 32 + be32(b, s + 12); hdr = 16; }
    else if (size === 0) size = e - s;
    if (size < hdr || s + size > e) return;
    yield [typ, s + hdr, s + size];
    s += size;
  }
}
function heif(b) {
  let meta = null;
  for (const [t, s, e] of boxes(b, 0, b.length)) if (t === "meta") { meta = [s, e]; break; }
  if (!meta) return null;
  let exifId = null; const locs = new Map();
  for (const [t, s, e] of boxes(b, meta[0] + 4, meta[1])) {
    if (t === "iinf") {
      const v = b[s]; const p = s + 4 + (v === 0 ? 2 : 4);
      for (const [t2, s2] of boxes(b, p, e)) {
        if (t2 !== "infe") continue;
        const iv = b[s2];
        if (iv >= 2) {
          let q = s2 + 4;
          const iid = iv === 2 ? be16(b, q) : be32(b, q);
          q += (iv === 2 ? 2 : 4) + 2;
          if (ascii(b, q, 4) === "Exif") exifId = iid;
        }
      }
    } else if (t === "iloc") {
      const v = b[s]; let p = s + 4;
      const offSz = b[p] >> 4, lenSz = b[p] & 15, baseSz = b[p + 1] >> 4, idxSz = v === 1 || v === 2 ? b[p + 1] & 15 : 0;
      p += 2;
      const cnt = v < 2 ? be16(b, p) : be32(b, p); p += v < 2 ? 2 : 4;
      const rd = (n) => { let x = 0; for (let k = 0; k < n; k++) x = x * 256 + b[p + k]; p += n; return x; };
      for (let k = 0; k < cnt; k++) {
        const iid = rd(v < 2 ? 2 : 4);
        if (v === 1 || v === 2) rd(2);
        rd(2);
        const base = rd(baseSz), ext = [], ne = rd(2);
        for (let j = 0; j < ne; j++) { if (idxSz) rd(idxSz); const o = rd(offSz); ext.push([base + o, rd(lenSz)]); }
        locs.set(iid, ext);
      }
    }
  }
  if (exifId === null || !locs.has(exifId)) return null;
  const parts = locs.get(exifId).map(([o, n]) => b.subarray(o, o + n));
  const data = new Uint8Array(parts.reduce((a, x) => a + x.length, 0));
  let o = 0; for (const x of parts) { data.set(x, o); o += x.length; }
  if (data.length < 4) return null;
  return data.subarray(4 + be32(data, 0));
}

export function detect(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "JPEG";
  if (ascii(b, 0, 8) === "\x89PNG\r\n\x1a\n") return "PNG";
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return "WebP";
  if (ascii(b, 4, 4) === "ftyp") { const br = ascii(b, 8, 4); return br === "avif" || br === "avis" ? "AVIF" : "HEIC"; }
  const h = ascii(b, 0, 4);
  if (h === "II*\0" || h === "MM\0*") return "TIFF";
  return null;
}

// -> [meta, thumbnailBytes|null]
export function readWithThumb(b) {
  const fmt = detect(b), out = { format: fmt };
  if (!fmt) return [out, null];
  try {
    const block = { JPEG: jpeg, PNG: png, WebP: webp, HEIC: heif, AVIF: heif, TIFF: (x) => x }[fmt](b);
    if (block) { const [m, thumb] = parseTiff(block); Object.assign(out, m); return [out, thumb]; }
  } catch { /* unreadable metadata: report the format only */ }
  return [out, null];
}
export const read = (b) => readWithThumb(b)[0];
