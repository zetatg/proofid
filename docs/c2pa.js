// C2PA Content Credentials: mirrors proofid/c2pa.py. parse() is pure; verify() uses WebCrypto.
import { decode, encode } from "./cbor.js";
import { cert as parseCert } from "./der.js";

const AI_SOURCES = ["trainedAlgorithmicMedia", "compositeWithTrainedAlgorithmicMedia", "algorithmicMedia", "compositeSynthetic", "trainedAlgorithmicData"];
const COSE_ALGS = { "-7": "ES256", "-35": "ES384", "-36": "ES512", "-37": "PS256", "-38": "PS384", "-39": "PS512", "-8": "EdDSA" };
const ascii = (b, s, n) => String.fromCharCode(...b.subarray(s, s + n));
const be32 = (b, o) => ((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];
const be16 = (b, o) => (b[o] << 8) + b[o + 1];
const eq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
function concat(parts) { const n = parts.reduce((a, p) => a + p.length, 0), o = new Uint8Array(n); let k = 0; for (const p of parts) { o.set(p, k); k += p.length; } return o; }

export function locate(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    const parts = new Map(), ranges = [];
    let i = 2;
    while (i + 4 <= b.length && b[i] === 0xff) {
      const m = b[i + 1];
      if (m === 0xd9 || m === 0xda) break;
      const ln = be16(b, i + 2), seg = b.subarray(i + 4, i + 2 + ln);
      if (m === 0xeb && seg[0] === 0x4a && seg[1] === 0x50 && seg.length >= 16) {
        const inst = be16(seg, 2), seq = be32(seg, 4), payload = seg.subarray(8);
        if (ascii(payload, 4, 4) === "jumb") {
          if (!parts.has(inst)) parts.set(inst, []);
          parts.get(inst).push([seq, payload]);
          ranges.push([i, 2 + ln]);
        }
      }
      i += 2 + ln;
    }
    for (const segs of parts.values()) {
      segs.sort((x, y) => x[0] - y[0]);
      const data = concat([segs[0][1], ...segs.slice(1).map((s) => s[1].subarray(8))]);
      if (isC2pa(data)) return [data, ranges];
    }
    return [null, []];
  }
  if (ascii(b, 0, 8) === "\x89PNG\r\n\x1a\n") {
    let i = 8;
    while (i + 8 <= b.length) {
      const ln = be32(b, i), typ = ascii(b, i + 4, 4);
      if (typ === "caBX") return [b.subarray(i + 8, i + 8 + ln), [[i, 12 + ln]]];
      if (typ === "IEND") break;
      i += 12 + ln;
    }
    return [null, []];
  }
  const needle = [0x6a, 0x75, 0x6d, 0x62];
  for (let k = 4; k + 4 <= b.length; k++) {
    if (b[k] !== needle[0] || b[k + 1] !== needle[1] || b[k + 2] !== needle[2] || b[k + 3] !== needle[3]) continue;
    const start = k - 4, size = be32(b, start);
    if (size > 16 && size <= b.length - start && isC2pa(b.subarray(start, start + size))) return [b.subarray(start, start + size), [[start, size]]];
  }
  return [null, []];
}
function isC2pa(d) { try { const s = superbox(d, 0, d.length); return !!s && s.uuid4 === "c2pa"; } catch { return false; } }

export function boxes(b, s, e) {
  const out = [];
  while (s + 8 <= e) {
    let size = be32(b, s), hdr = 8;
    const typ = ascii(b, s + 4, 4);
    if (size === 1) { size = be32(b, s + 8) * 2 ** 32 + be32(b, s + 12); hdr = 16; } else if (size === 0) size = e - s;
    if (size < hdr || s + size > e) throw new Error("bad JUMBF box");
    out.push([typ, s, s + hdr, s + size]);
    s += size;
  }
  return out;
}

export function superbox(b, s, e) {
  const bx = boxes(b, s, e);
  if (!bx.length || bx[0][0] !== "jumb") return null;
  const [, bs, ps, be] = bx[0], inner = boxes(b, ps, be);
  if (!inner.length || inner[0][0] !== "jumd") throw new Error("superbox without description");
  const d = b.subarray(inner[0][2], inner[0][3]);
  const uuid4 = ascii(d, 0, 4), toggles = d[16];
  let label = "";
  if (toggles & 2) { let end = 17; while (end < d.length && d[end] !== 0) end++; label = new TextDecoder().decode(d.subarray(17, end)); }
  const content = inner.slice(1).map(([typ, cs, cps, ce]) => (typ === "jumb" ? superbox(b, cs, ce) : { type: typ, data: b.subarray(cps, ce) }));
  return { label, uuid4, start: bs, end: be, payload_start: ps, content };
}

const firstData = (sb, kind = null) => sb.content.find((c) => c && "type" in c && (kind === null || c.type === kind)) || null;
function decodeAssertion(sb) {
  const c = firstData(sb);
  if (!c) return null;
  try {
    if (c.type === "cbor") return decode(c.data);
    if (c.type === "json") return JSON.parse(new TextDecoder().decode(c.data));
  } catch { /* unreadable */ }
  return null;
}

export function parse(b) {
  const [data, ranges] = locate(b);
  if (!data) return null;
  const store = superbox(data, 0, data.length);
  const manifests = store.content.filter((m) => m && (m.uuid4 === "c2ma" || m.uuid4 === "c2um"));
  if (!manifests.length) return { error: "Content Credentials found but no manifest inside", ranges };
  const out = { ranges, manifests: manifests.map((m) => manifest(data, m)) };
  out.active = out.manifests[out.manifests.length - 1];
  return out;
}

function manifest(data, m) {
  const kids = m.content.filter((c) => c && "label" in c);
  const store = kids.find((c) => c.uuid4 === "c2as"), claimSb = kids.find((c) => c.uuid4 === "c2cl"), sigSb = kids.find((c) => c.uuid4 === "c2cs");
  const res = { label: m.label, update: m.uuid4 === "c2um", assertions: [], claim: null, signature: null };
  const ab = {};
  for (const a of store ? store.content : []) {
    if (!a || !("label" in a)) continue;
    ab[a.label] = a;
    res.assertions.push({ label: a.label, value: decodeAssertion(a) });
  }
  if (claimSb) {
    const cd = firstData(claimSb, "cbor"), claim = cd ? decode(cd.data) : {};
    res.claim_bytes = cd ? cd.data : new Uint8Array();
    res.claim_version = claimSb.label.endsWith(".v2") ? 2 : 1;
    let info = claim.claim_generator_info;
    if (Array.isArray(info) && info.length) info = info[0];
    let gen = claim.claim_generator || (info && typeof info === "object" ? info.name : null);
    if (info && typeof info === "object" && info.version && gen && !gen.includes(info.version)) gen = `${gen} ${info.version}`;
    const refs = claim.assertions || [...(claim.created_assertions || []), ...(claim.gathered_assertions || [])];
    res.claim = { generator: gen ?? null, title: claim["dc:title"] ?? null, format: claim["dc:format"] ?? null, instance_id: claim.instanceID ?? null, alg: claim.alg || "sha256" };
    res.refs = (Array.isArray(refs) ? refs : []).filter((r) => r && typeof r === "object" && "url" in r).map((r) => {
      const parts = r.url.replace(/\/+$/, "").split("/"), last = parts[parts.length - 1];
      return { label: last.split("=").pop(), hash: r.hash || new Uint8Array(), alg: r.alg || res.claim.alg };
    });
    res._assertion_boxes = Object.fromEntries(Object.entries(ab).map(([k, v]) => [k, [data.subarray(v.payload_start, v.end), data.subarray(v.start, v.end)]]));
  }
  if (sigSb) {
    try {
      const sd = firstData(sigSb, "cbor");
      let cose = decode(sd.data);
      if (cose && cose.tag !== undefined) cose = cose.value;
      const [protB, unprot, , sig] = cose;
      const prot = protB && protB.length ? decode(protB) : {};
      let chain = prot[33] || (unprot || {})[33] || (unprot || {}).x5chain;
      chain = chain instanceof Uint8Array ? [chain] : [...(chain || [])];
      res.signature = { alg: COSE_ALGS[String(prot[1])] || String(prot[1]), _protected: protB, _sig: sig, certs: chain.map((c) => parseCert(c)), _chain: chain,
        timestamped: !!((unprot || {}).sigTst || (unprot || {}).sigTst2) };
    } catch (e) { res.signature = { error: `unreadable signature (${e.message})` }; }
  }
  Object.assign(res, summarize(res.assertions));
  return res;
}

export function summarize(assertions) {
  const actions = [], ingredients = [], authors = [];
  let ai = false;
  for (const { label, value: v } of assertions) {
    if (label.startsWith("c2pa.actions") && v && typeof v === "object") {
      for (const act of v.actions || []) {
        if (!act || typeof act !== "object") continue;
        const src = String(act.digitalSourceType || "");
        let agent = act.softwareAgent;
        if (agent && typeof agent === "object") agent = agent.name;
        if (AI_SOURCES.some((s) => src.endsWith(s))) ai = true;
        actions.push({ action: String(act.action || "").replace("c2pa.", ""), agent: agent ?? null, when: act.when ?? null, source: src.split("/").pop() || null });
      }
    } else if (label.startsWith("c2pa.ingredient") && v && typeof v === "object") {
      ingredients.push({ title: v["dc:title"] || v.title || null, relationship: v.relationship ?? null });
    } else if ((label === "stds.schema-org.CreativeWork" || label === "cawg.metadata") && v && Array.isArray(v.author)) {
      for (const au of v.author) if (au && au.name) authors.push(au.name);
    }
  }
  return { actions, ai_generated: ai, ingredients, authors };
}

export const dataHashOf = (m) => (m.assertions.find((a) => a.label.startsWith("c2pa.hash.data") && a.value && typeof a.value === "object") || {}).value || null;
const ALG = { sha256: "SHA-256", "sha-256": "SHA-256", sha384: "SHA-384", "sha-384": "SHA-384", sha512: "SHA-512", "sha-512": "SHA-512" };
async function digest(alg, bytes) { return new Uint8Array(await crypto.subtle.digest(ALG[String(alg).toLowerCase()] || "SHA-256", bytes)); }

export async function fileHash(b, exclusions, alg = "sha256") {
  const parts = []; let pos = 0;
  for (const ex of [...exclusions].sort((x, y) => x.start - y.start)) { parts.push(b.subarray(pos, ex.start)); pos = ex.start + ex.length; }
  parts.push(b.subarray(pos));
  return digest(alg, concat(parts));
}
export const sigStructure = (prot, claim) => encode(["Signature1", prot, new Uint8Array(), claim]);

export async function verify(b, parsed = parse(b)) {
  if (!parsed) return { present: false };
  if (parsed.error) return { present: true, error: parsed.error };
  const m = parsed.active;
  const out = { present: true, manifests: parsed.manifests.length, generator: m.claim?.generator ?? null, title: m.claim?.title ?? null,
    actions: m.actions, ai_generated: m.ai_generated, ingredients: m.ingredients, authors: m.authors };
  let ok = 0, bad = 0;
  for (const r of m.refs || []) {
    const pair = m._assertion_boxes[r.label];
    if (!pair) { bad++; continue; }
    let hit = false;
    for (const x of pair) if (eq(await digest(r.alg, x), r.hash)) hit = true;
    hit ? ok++ : bad++;
  }
  out.assertions = { ok, bad };
  const dh = dataHashOf(m);
  if (!dh) out.data_hash = "missing";
  else out.data_hash = eq(await fileHash(b, dh.exclusions || [], dh.alg || m.claim?.alg || "sha256"), dh.hash || new Uint8Array()) ? "match" : "mismatch";
  const s = m.signature;
  if (!s || s.error) { out.signature = s ? "invalid" : "missing"; out.signature_note = (s || {}).error || "no signature"; return out; }
  out.signer = s.certs.length ? Object.fromEntries(Object.entries(s.certs[0]).filter(([k]) => !k.startsWith("_"))) : null;
  out.chain = s.certs.length; out.alg = s.alg; out.timestamped = s.timestamped;
  if (!s.certs.length) { out.signature = "invalid"; out.signature_note = "no certificate"; return out; }
  out.signature = await verifySig(s.certs[0], s.alg, sigStructure(s._protected, m.claim_bytes), s._sig);
  return out;
}

// -> "valid" | "invalid" | "unsupported"; COSE ECDSA signatures are raw r||s, which is what WebCrypto wants
export async function verifySig(c, alg, msg, sig) {
  const hash = { 256: "SHA-256", 384: "SHA-384", 512: "SHA-512" }[alg.slice(-3)];
  try {
    let key, params;
    if (alg.startsWith("ES")) { key = await crypto.subtle.importKey("spki", c._spki, { name: "ECDSA", namedCurve: c.curve }, false, ["verify"]); params = { name: "ECDSA", hash }; }
    else if (alg.startsWith("PS")) { key = await crypto.subtle.importKey("spki", c._spki, { name: "RSA-PSS", hash }, false, ["verify"]); params = { name: "RSA-PSS", saltLength: { "SHA-256": 32, "SHA-384": 48, "SHA-512": 64 }[hash] }; }
    else if (alg === "EdDSA") { key = await crypto.subtle.importKey("spki", c._spki, { name: "Ed25519" }, false, ["verify"]); params = { name: "Ed25519" }; }
    else return "unsupported";
    return (await crypto.subtle.verify(params, key, sig, msg)) ? "valid" : "invalid";
  } catch { return "unsupported"; }
}
