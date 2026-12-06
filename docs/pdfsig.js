// PDF digital signatures: mirrors proofid/pdfsig.py. find()/parseCms() are pure; verify() uses WebCrypto.
import { read, oid, nameOf, cert as parseCert, time as derTime } from "./der.js";

const FIELDS = { name: /\/Name\s*\(((?:\\.|[^\\)])*)\)/g, reason: /\/Reason\s*\(((?:\\.|[^\\)])*)\)/g, location: /\/Location\s*\(((?:\\.|[^\\)])*)\)/g,
  date: /\/M\s*\((D:[^)]*)\)/g, subfilter: /\/SubFilter\s*\/([A-Za-z0-9.]+)/g };
const latin1 = (b) => { let s = ""; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return s; };
const eq = (a, b) => a && b && a.length === b.length && a.every((x, i) => x === b[i]);

function pdfString(s) {
  s = s.replace(/\\([nrtbf()\\])/g, (_, c) => ({ n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" }[c] || c));
  if (s.startsWith("\xfe\xff")) { let o = ""; for (let i = 2; i + 1 < s.length; i += 2) o += String.fromCharCode(s.charCodeAt(i) * 256 + s.charCodeAt(i + 1)); return o; }
  return s;
}
function pdfDate(d) {
  const m = /D:(\d{4})(\d\d)?(\d\d)?(\d\d)?(\d\d)?(\d\d)?([Z+\-])?(\d\d)?'?(\d\d)?/.exec(d);
  if (!m) return d;
  const [, y, mo, dd, h, mi, s, z, th, tm] = m;
  let out = `${y}-${mo || "01"}-${dd || "01"} ${h || "00"}:${mi || "00"}:${s || "00"}`;
  if (z && z !== "Z" && th) out += ` ${z}${th}:${tm || "00"}`; else if (z === "Z") out += " UTC";
  return out;
}

export function find(b) {
  const text = latin1(b), sigs = [], seen = new Set();
  for (const m of text.matchAll(/\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g)) {
    const r = m.slice(1, 5).map(Number), key = r.join(",");
    if (seen.has(key) || r[1] <= 0 || r[2] <= r[1] || r[2] + r[3] > b.length) continue;
    seen.add(key);
    const [, c0, c1] = r;
    let h = text.slice(c0 + 1, c1 - 1).trim().replace(/\s+/g, "");
    if (h.length % 2) h += "0";
    const cms = /^[0-9a-fA-F]*$/.test(h) ? Uint8Array.from(h.match(/../g) || [], (x) => parseInt(x, 16)) : new Uint8Array();
    const wStart = Math.max(0, m.index - 3000), win = text.slice(wStart, Math.min(text.length, c1 + 2000)), anchor = m.index - wStart;
    const info = {};
    for (const [k, re] of Object.entries(FIELDS)) {
      const all = [...win.matchAll(re)];
      if (!all.length) continue;
      const best = all.reduce((a, x) => (Math.abs(x.index - anchor) < Math.abs(a.index - anchor) ? x : a));
      info[k] = k === "date" ? pdfDate(best[1]) : k === "subfilter" ? best[1] : pdfString(best[1]);
    }
    const end = r[2] + r[3], tail = text.slice(end).trim();
    sigs.push({ byte_range: r, covers_whole_file: end === b.length || tail === "" || tail === "%%EOF",
      added_after: tail === "" || tail === "%%EOF" ? 0 : b.length - end, _cms: cms, ...info });
  }
  return sigs;
}

export function parseCms(cms) {
  const kids = read(cms).children();
  if (oid(kids[0].value) !== "1.2.840.113549.1.7.2") throw new Error("not CMS SignedData");
  const sd = kids[1].children()[0].children();
  let certs = [], signerInfos = null;
  for (const n of sd.slice(3)) {
    if (n.tag === 0xa0) certs = n.children().filter((c) => c.tag === 0x30).map((c) => c.raw);
    else if (n.tag === 0x31) signerInfos = n;
  }
  const si = signerInfos.children()[0].children();
  const sid = si[1], digestAlg = nameOf(oid(si[2].children()[0].value));
  let k = 3; const attrs = {}; let attrsRaw = null;
  if (si[k].tag === 0xa0) {
    attrsRaw = new Uint8Array(si[k].raw); attrsRaw[0] = 0x31;
    for (const a of si[k].children()) {
      const [o, set] = a.children(), key = nameOf(oid(o.value)), vals = set.children();
      if (key === "messageDigest") attrs[key] = vals[0].value;
      else if (key === "signingTime") attrs[key] = derTime(vals[0]);
      else if (key === "contentType") attrs[key] = nameOf(oid(vals[0].value));
    }
    k++;
  }
  const sigAlg = nameOf(oid(si[k].children()[0].value)), signature = si[k + 1].value;
  const parsed = certs.map((c) => parseCert(c));
  let signer = null;
  if (sid.tag === 0x30) {
    const [iss, ser] = sid.children();
    signer = parsed.find((c) => eq(c._issuer_raw, iss.raw) && eq(c._serial_raw, ser.value)) || null;
  }
  if (!signer && parsed.length) signer = parsed.find((c) => !c.is_ca) || parsed[0];
  return { digest_alg: digestAlg, sig_alg: sigAlg, attrs, _attrs_raw: attrsRaw, _signature: signature, certs: parsed, signer };
}

const H = { sha1: "SHA-1", sha256: "SHA-256", sha384: "SHA-384", sha512: "SHA-512" };
export async function rangeDigest(b, br, alg) {
  const buf = new Uint8Array(br[1] + br[3]);
  buf.set(b.subarray(br[0], br[0] + br[1]), 0); buf.set(b.subarray(br[2], br[2] + br[3]), br[1]);
  return new Uint8Array(await crypto.subtle.digest(H[alg] || "SHA-256", buf));
}

export function chain(certs, signer) {
  const out = [], seen = new Set();
  let cur = signer;
  while (cur && !seen.has(cur)) {
    out.push(cur); seen.add(cur);
    if (cur.self_signed) break;
    cur = certs.find((c) => eq(c._subject_raw, cur._issuer_raw)) || null;
  }
  return out;
}

// ECDSA DER (SEQUENCE{r,s}) -> raw r||s for WebCrypto
function derToRaw(sig, size) {
  const [r, s] = read(sig).children().map((n) => { let v = n.value; while (v.length > size && v[0] === 0) v = v.subarray(1); const o = new Uint8Array(size); o.set(v, size - v.length); return o; });
  const out = new Uint8Array(size * 2); out.set(r, 0); out.set(s, size); return out;
}

export async function verifyRaw(c, sigAlg, digestAlg, msg, sig) {
  if (/GOST|^1\.2\.398|^1\.2\.643/.test(sigAlg) || /GOST/.test(digestAlg)) return "unsupported-gost";
  const name = sigAlg.toLowerCase();
  const hash = H[Object.keys(H).find((k) => name.includes(k))] || H[digestAlg] || "SHA-256";
  try {
    if (c.key_alg === "RSA") {
      const pss = name.includes("pss");
      const key = await crypto.subtle.importKey("spki", c._spki, { name: pss ? "RSA-PSS" : "RSASSA-PKCS1-v1_5", hash }, false, ["verify"]);
      return (await crypto.subtle.verify(pss ? { name: "RSA-PSS", saltLength: { "SHA-1": 20, "SHA-256": 32, "SHA-384": 48, "SHA-512": 64 }[hash] } : { name: "RSASSA-PKCS1-v1_5" }, key, sig, msg)) ? "valid" : "invalid";
    }
    if (c.key_alg === "EC") {
      const size = { "P-256": 32, "P-384": 48, "P-521": 66 }[c.curve];
      if (!size) return "unsupported";
      const key = await crypto.subtle.importKey("spki", c._spki, { name: "ECDSA", namedCurve: c.curve }, false, ["verify"]);
      return (await crypto.subtle.verify({ name: "ECDSA", hash }, key, derToRaw(sig, size), msg)) ? "valid" : "invalid";
    }
    return "unsupported";
  } catch { return "unsupported"; }
}

const pub = (c) => Object.fromEntries(Object.entries(c).filter(([k]) => !k.startsWith("_")));

export async function verify(b) {
  const out = [];
  for (const s of find(b)) {
    const rep = Object.fromEntries(Object.entries(s).filter(([k]) => !k.startsWith("_")));
    let c;
    try { c = parseCms(s._cms); }
    catch (e) { Object.assign(rep, { error: `unreadable signature data (${e.message})`, integrity: "unknown", signature: "invalid" }); out.push(rep); continue; }
    rep.digest_alg = c.digest_alg; rep.sig_alg = c.sig_alg;
    rep.signing_time = c.attrs.signingTime ?? null;
    const md = c.attrs.messageDigest;
    rep.integrity = !md ? "unknown" : eq(await rangeDigest(b, s.byte_range, c.digest_alg), md) ? "intact" : "modified";
    if (!c.signer) { rep.signature = "invalid"; rep.error = "no signer certificate in the file"; }
    else {
      let msg = c._attrs_raw;
      if (!msg) { const br = s.byte_range; msg = new Uint8Array(br[1] + br[3]); msg.set(b.subarray(br[0], br[0] + br[1])); msg.set(b.subarray(br[2], br[2] + br[3]), br[1]); }
      rep.signature = await verifyRaw(c.signer, c.sig_alg, c.digest_alg, msg, c._signature);
    }
    const ch = c.signer ? chain(c.certs, c.signer) : [];
    rep.chain = ch.map(pub);
    const issuers = [...ch.slice(1), ...(ch.length && ch[ch.length - 1].self_signed ? [ch[ch.length - 1]] : [])];
    rep.chain_links = [];
    for (let i = 0; i < issuers.length; i++) rep.chain_links.push(await verifyRaw(issuers[i], ch[i].sig_alg, "sha256", ch[i]._tbs, ch[i]._sig));
    rep.chain_complete = !!ch.length && ch[ch.length - 1].self_signed;
    const t = rep.signing_time;
    rep.cert_valid_at_signing = t == null || !c.signer ? null : c.signer.not_before <= t && t <= c.signer.not_after;
    out.push(rep);
  }
  return out;
}
