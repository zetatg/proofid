// Minimal CBOR (RFC 8949): mirrors proofid/cbor.py. Byte strings are Uint8Array; tags are {tag, value}.
const enc = new TextEncoder(), dec = new TextDecoder();

function head(major, n) {
  if (n < 24) return [major << 5 | n];
  if (n < 0x100) return [major << 5 | 24, n];
  if (n < 0x10000) return [major << 5 | 25, n >> 8, n & 255];
  if (n < 0x100000000) return [major << 5 | 26, n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255];
  const hi = Math.floor(n / 2 ** 32), lo = n >>> 0;
  return [major << 5 | 27, hi >>> 24, (hi >> 16) & 255, (hi >> 8) & 255, hi & 255, lo >>> 24, (lo >> 16) & 255, (lo >> 8) & 255, lo & 255];
}
export function encode(v) {
  const out = [];
  const w = (x) => {
    if (x === null || x === undefined) out.push(0xf6);
    else if (x === true) out.push(0xf5);
    else if (x === false) out.push(0xf4);
    else if (typeof x === "number" && Number.isInteger(x)) out.push(...(x >= 0 ? head(0, x) : head(1, -1 - x)));
    else if (typeof x === "number") { const b = new DataView(new ArrayBuffer(8)); b.setFloat64(0, x); out.push(0xfb, ...new Uint8Array(b.buffer)); }
    else if (x instanceof Uint8Array) { out.push(...head(2, x.length)); for (const c of x) out.push(c); }
    else if (typeof x === "string") { const b = enc.encode(x); out.push(...head(3, b.length)); for (const c of b) out.push(c); }
    else if (Array.isArray(x)) { out.push(...head(4, x.length)); x.forEach(w); }
    else if (x instanceof Map) { out.push(...head(5, x.size)); for (const [k, y] of x) { w(k); w(y); } }
    else if (x && "tag" in x && "value" in x) { out.push(...head(6, x.tag)); w(x.value); }
    else { const e = Object.entries(x); out.push(...head(5, e.length)); for (const [k, y] of e) { w(k); w(y); } }
  };
  w(v);
  return new Uint8Array(out);
}

export function decodePrefix(b, i = 0) {
  const arg = (ai) => {
    if (ai < 24) return ai;
    const size = { 24: 1, 25: 2, 26: 4, 27: 8 }[ai];
    if (!size) throw new Error("indefinite or reserved length not supported");
    if (i + size > b.length) throw new Error("truncated");
    let n = 0; for (let k = 0; k < size; k++) n = n * 256 + b[i + k];
    i += size; return n;
  };
  const one = () => {
    if (i >= b.length) throw new Error("truncated");
    const ib = b[i++], major = ib >> 5, ai = ib & 31;
    if (major === 7) {
      if (ai === 20) return false; if (ai === 21) return true; if (ai === 22 || ai === 23) return null;
      const v = new DataView(b.buffer, b.byteOffset + i);
      if (ai === 25) { const h = (b[i] << 8) | b[i + 1]; i += 2; const s = h >> 15, e = (h >> 10) & 31, m = h & 1023;
        const val = e === 0 ? (m / 1024) * 2 ** -14 : e === 31 ? Infinity : (1 + m / 1024) * 2 ** (e - 15); return s ? -val : val; }
      if (ai === 26) { i += 4; return v.getFloat32(0); }
      if (ai === 27) { i += 8; return v.getFloat64(0); }
      throw new Error("unsupported simple value");
    }
    const n = arg(ai);
    if (major === 0) return n;
    if (major === 1) return -1 - n;
    if (major === 2 || major === 3) {
      if (i + n > b.length) throw new Error("truncated");
      const s = b.subarray(i, i + n); i += n;
      return major === 2 ? s : dec.decode(s);
    }
    if (major === 4) { const a = []; for (let k = 0; k < n; k++) a.push(one()); return a; }
    if (major === 5) { const o = {}; for (let k = 0; k < n; k++) { const key = one(); o[typeof key === "object" ? JSON.stringify(key) : key] = one(); } return o; }
    return { tag: n, value: one() };
  };
  const v = one();
  return [v, i];
}
export const decode = (b) => decodePrefix(b, 0)[0];
