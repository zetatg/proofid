// Ed25519 file proofs and the public registry: mirrors proofid/proof.py with WebCrypto.
const enc = new TextEncoder();
export const MAGIC = "proofid-v1\n";
export const ITERATIONS = 310000;

export const b64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const unb64u = (s) => { const t = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4)); return Uint8Array.from(t, (c) => c.charCodeAt(0)); };
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

// Same bytes as json.dumps(sort_keys=True, separators=(",", ":"), ensure_ascii=False).
export function canonical(v) {
  if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
  if (v && typeof v === "object") return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canonical(v[k])).join(",") + "}";
  return JSON.stringify(v);
}
export const sha256 = async (data) => hex(await crypto.subtle.digest("SHA-256", data));
export const keyId = async (pub) => (await sha256(unb64u(pub))).slice(0, 16);
export const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

// --- keys -------------------------------------------------------------------------------------
export async function generate(name) {
  const k = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const jwk = await crypto.subtle.exportKey("jwk", k.privateKey);
  return { "proofid-key": 1, name, public: jwk.x, private: jwk.d };
}
async function kek(pass, salt, iter) {
  const base = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function lock(key, pass, iter = ITERATIONS) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await kek(pass, salt, iter), unb64u(key.private));
  return { "proofid-key": 1, name: key.name, public: key.public, kdf: { alg: "pbkdf2-sha256", iter, salt: b64u(salt) }, iv: b64u(iv), ct: b64u(ct) };
}
export async function unlock(kf, pass) {
  if (kf.private) return kf;
  if (!pass) throw new Error("this key is locked: give the passphrase");
  let seed;
  try { seed = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64u(kf.iv) }, await kek(pass, unb64u(kf.kdf.salt), kf.kdf.iter), unb64u(kf.ct)); }
  catch { throw new Error("wrong passphrase"); }
  return { "proofid-key": 1, name: kf.name, public: kf.public, private: b64u(seed) };
}

// --- proofs -----------------------------------------------------------------------------------
export function message(proof) { const p = { ...proof }; delete p.sig; return enc.encode(MAGIC + canonical(p)); }

export async function sign(data, filename, key, note = "", signedAt = null) {
  const proof = { proofid: 1, file: { name: filename, size: data.length, sha256: await sha256(data) },
    signer: { name: key.name, key: key.public, id: await keyId(key.public) }, signed_at: signedAt || nowIso(), note };
  const priv = await crypto.subtle.importKey("jwk", { kty: "OKP", crv: "Ed25519", d: key.private, x: key.public }, { name: "Ed25519" }, false, ["sign"]);
  proof.sig = b64u(await crypto.subtle.sign({ name: "Ed25519" }, priv, message(proof)));
  return proof;
}
export async function checkSig(proof) {
  try {
    const pub = await crypto.subtle.importKey("raw", unb64u(proof.signer.key), { name: "Ed25519" }, false, ["verify"]);
    const ok = await crypto.subtle.verify({ name: "Ed25519" }, pub, unb64u(proof.sig), message(proof));
    return ok && (await keyId(proof.signer.key)) === proof.signer.id;
  } catch { return false; }
}
export async function verify(proof, data = null) {
  const ok = await checkSig(proof), s = proof.signer || {}, f = proof.file || {};
  const out = { signature: ok ? "valid" : "invalid", file: null, signer: s.name ?? null, key_id: s.id ?? null, signed_at: proof.signed_at ?? null, note: proof.note ?? "", name: f.name ?? null };
  if (data) out.file = (await sha256(data)) === f.sha256 ? "match" : "mismatch";
  return out;
}

// --- registry ---------------------------------------------------------------------------------
export async function registryLookup(reg, digest) {
  const known = new Map((reg.signers || []).map((s) => [s.id, s])), out = [];
  for (const p of reg.proofs || []) {
    if ((p.file || {}).sha256 !== digest) continue;
    const v = await verify(p); v.file = "match";
    const s = known.get(v.key_id);
    v.known = !!(s && s.key === p.signer.key);
    if (s && s.url) v.url = s.url;
    out.push(v);
  }
  return out;
}
