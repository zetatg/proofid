// Tiny DER/ASN.1 reader for X.509 and CMS; mirrors proofid/der.py.
export const OIDS = {
  "2.5.4.3": "CN", "2.5.4.10": "O", "2.5.4.11": "OU", "2.5.4.6": "C", "2.5.4.7": "L", "2.5.4.8": "ST",
  "1.2.840.113549.1.9.1": "E", "2.5.4.5": "serialNumber", "2.5.4.4": "SN", "2.5.4.42": "GN",
  "1.2.840.113549.1.1.1": "RSA", "1.2.840.10045.2.1": "EC", "1.3.101.112": "Ed25519",
  "1.2.840.113549.1.1.5": "sha1WithRSA", "1.2.840.113549.1.1.11": "sha256WithRSA",
  "1.2.840.113549.1.1.12": "sha384WithRSA", "1.2.840.113549.1.1.13": "sha512WithRSA", "1.2.840.113549.1.1.10": "RSASSA-PSS",
  "1.2.840.10045.4.3.2": "ecdsa-with-SHA256", "1.2.840.10045.4.3.3": "ecdsa-with-SHA384", "1.2.840.10045.4.3.4": "ecdsa-with-SHA512",
  "2.16.840.1.101.3.4.2.1": "sha256", "2.16.840.1.101.3.4.2.2": "sha384", "2.16.840.1.101.3.4.2.3": "sha512", "1.3.14.3.2.26": "sha1",
  "1.2.840.113549.1.7.1": "data", "1.2.840.113549.1.7.2": "signedData",
  "1.2.840.113549.1.9.3": "contentType", "1.2.840.113549.1.9.4": "messageDigest", "1.2.840.113549.1.9.5": "signingTime",
  "1.2.840.10045.3.1.7": "P-256", "1.3.132.0.34": "P-384", "1.3.132.0.35": "P-521",
  "1.2.398.3.10.1.1.1.1": "GOST 34.310 (KZ)", "1.2.398.3.10.1.1.1.2": "GOST 34.310 (KZ)", "1.2.398.3.10.1.1.2.3.2": "GOST 34.310-2004 (KZ)",
  "1.2.398.3.10.1.3.1": "GOST 34.311 (KZ)", "1.2.643.7.1.1.3.2": "GOST R 34.10-2012", "1.2.643.7.1.1.2.2": "GOST R 34.11-2012",
};

export class DERError extends Error {}

export class Node {
  constructor(b, tag, start, vs, ve) { Object.assign(this, { b, tag, start, vs, ve }); }
  get value() { return this.b.subarray(this.vs, this.ve); }
  get raw() { return this.b.subarray(this.start, this.ve); }
  children() { const out = []; let i = this.vs; while (i < this.ve) { const n = read(this.b, i); out.push(n); i = n.ve; } return out; }
}

export function read(b, i = 0) {
  if (i + 2 > b.length) throw new DERError("truncated");
  const tag = b[i]; let ln = b[i + 1], j = i + 2;
  if (ln & 0x80) {
    const k = ln & 0x7f;
    if (k === 0 || k > 4 || j + k > b.length) throw new DERError("bad length");
    ln = 0; for (let x = 0; x < k; x++) ln = ln * 256 + b[j + x];
    j += k;
  }
  if (j + ln > b.length) throw new DERError("truncated");
  return new Node(b, tag, i, j, j + ln);
}

export function oid(v) {
  const f = v[0], parts = f < 80 ? [Math.floor(f / 40), f % 40] : [2, f - 80];
  let n = 0;
  for (const x of v.subarray(1)) { n = n * 128 + (x & 0x7f); if (!(x & 0x80)) { parts.push(n); n = 0; } }
  return parts.join(".");
}
export const nameOf = (o) => OIDS[o] || o;
export const hex = (v) => [...v].map((x) => x.toString(16).padStart(2, "0")).join("");
const eq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

export function text(n) {
  const v = n.value;
  if (n.tag === 0x1e) { let s = ""; for (let i = 0; i + 1 < v.length; i += 2) s += String.fromCharCode(v[i] * 256 + v[i + 1]); return s; }
  if (n.tag === 0x0c) return new TextDecoder().decode(v);
  return String.fromCharCode(...v);
}
export function dn(node) {
  const d = {};
  for (const rdn of node.children()) for (const atv of rdn.children()) {
    const [k, v] = atv.children(), key = nameOf(oid(k.value));
    if (!(key in d)) d[key] = text(v);
  }
  return d;
}
export function time(n) {
  const s = String.fromCharCode(...n.value);
  let y, rest;
  if (n.tag === 0x17) { const yy = +s.slice(0, 2); y = yy >= 50 ? 1900 + yy : 2000 + yy; rest = s.slice(2); } else { y = +s.slice(0, 4); rest = s.slice(4); }
  const sec = /^\d\d$/.test(rest.slice(8, 10)) ? +rest.slice(8, 10) : 0;
  return Date.UTC(y, +rest.slice(0, 2) - 1, +rest.slice(2, 4), +rest.slice(4, 6), +rest.slice(6, 8), sec) / 1000;
}

export function cert(raw) {
  const c = read(raw), [tbs, sigalg, sig] = c.children(), f = tbs.children();
  const k = f[0].tag === 0xa0 ? 1 : 0;
  const [serial, , issuer, validity, subject, spki] = [f[k], f[k + 1], f[k + 2], f[k + 3], f[k + 4], f[k + 5]];
  const [nb, na] = validity.children();
  const alg = spki.children()[0].children();
  let isCa = false;
  for (const ext of f.slice(k + 6)) {
    if (ext.tag !== 0xa3) continue;
    for (const e of ext.children()[0].children()) {
      const parts = e.children();
      if (oid(parts[0].value) === "2.5.29.19") {
        const inner = read(parts[parts.length - 1].value).children();
        isCa = !!(inner.length && inner[0].tag === 0x01 && inner[0].value[0] !== 0);
      }
    }
  }
  return {
    subject: dn(subject), issuer: dn(issuer), serial: hex(serial.value), not_before: time(nb), not_after: time(na),
    key_alg: nameOf(oid(alg[0].value)), curve: alg.length > 1 && alg[1].tag === 0x06 ? nameOf(oid(alg[1].value)) : null,
    sig_alg: nameOf(oid(sigalg.children()[0].value)), is_ca: isCa, self_signed: eq(issuer.raw, subject.raw),
    _spki: spki.raw, _tbs: tbs.raw, _sig: sig.value.subarray(1), _issuer_raw: issuer.raw, _subject_raw: subject.raw, _serial_raw: serial.value,
  };
}
export const label = (c) => c.subject.CN || c.subject.O || c.subject.OU || "(no name)";
