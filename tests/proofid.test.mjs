import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import * as c2pa from "../docs/c2pa.js";
import * as pdfsig from "../docs/pdfsig.js";
import * as meta from "../docs/meta.js";
import * as px from "../docs/pixels.js";
import * as P from "../docs/proof.js";
import { check } from "../docs/check.js";
import { encode, decode } from "../docs/cbor.js";

const FX = new URL("./fixtures/", import.meta.url);
const PAR = JSON.parse(readFileSync(new URL("./parity.json", import.meta.url), "utf8"));
const bytes = (n) => new Uint8Array(readFileSync(new URL(n, FX)));
const files = readdirSync(FX).filter((n) => /\.(jpg|png|pdf)$/.test(n)).sort();
const plain = (x) => JSON.parse(JSON.stringify(x));

test("C2PA results match Python for every image", async () => {
  for (const n of files.filter((n) => !n.endsWith(".pdf"))) assert.deepEqual(plain(await c2pa.verify(bytes(n))), PAR.c2pa[n], n);
});

test("PDF signature results match Python", async () => {
  for (const n of files.filter((n) => n.endsWith(".pdf"))) assert.deepEqual(plain(await pdfsig.verify(bytes(n))), PAR.pdf[n], n);
});

test("metadata forensics match Python", () => {
  for (const n of files.filter((n) => !n.endsWith(".pdf"))) {
    const { _thumb, ...m } = meta.inspect(bytes(n), PAR.now);
    assert.deepEqual(plain(m), PAR.meta[n], n);
  }
});

test("JPEG quality and copy-move match Python", () => {
  for (const n of files.filter((n) => !n.endsWith(".pdf"))) assert.deepEqual(px.jpegReport(bytes(n)), PAR.jpeg[n], n);
  for (const n of ["copymove", "texture"]) {
    const raw = bytes(`${n}.gray`), w = raw[0] + (raw[1] << 8), h = raw[2] + (raw[3] << 8);
    assert.deepEqual(px.copymove(raw.subarray(4), w, h), PAR[`copymove_${n}.jpg`], n);
  }
  assert.equal(PAR["copymove_copymove.jpg"].found, true);
  assert.equal(PAR["copymove_texture.jpg"].found, false);
  const w = 160, h = 120, d = Array.from({ length: w * h }, (_, i) => ((i * 7919) % 13) + (i % w >= 60 && i % w < 92 && Math.floor(i / w) >= 40 && Math.floor(i / w) < 72 ? 40 : 0));
  assert.deepEqual(px.elaStats(d, w, h), PAR.ela_synthetic);
});

test("proofs: Python-made proof verifies, signatures are identical, keys unlock", async () => {
  const data = bytes("plain.jpg");
  const v = await P.verify(PAR.proof, data);
  assert.equal(v.signature, "valid"); assert.equal(v.file, "match");
  assert.equal((await P.verify(PAR.proof, bytes("plain.png"))).file, "mismatch");
  assert.equal((await P.verify({ ...PAR.proof, note: "changed" }, data)).signature, "invalid");
  const again = await P.sign(data, "plain.jpg", PAR.key, PAR.proof.note, PAR.proof.signed_at);
  assert.equal(again.sig, PAR.proof.sig, "Ed25519 is deterministic: same key, same bytes, same signature");
  assert.equal((await P.unlock(PAR.locked, "parity pass")).private, PAR.key.private);
  await assert.rejects(P.unlock(PAR.locked, "wrong"), /wrong passphrase/);
  assert.equal(P.canonical({ b: [1, "ä"], a: { z: null, y: true } }), '{"a":{"y":true,"z":null},"b":[1,"ä"]}');
});

test("full reports and verdicts match Python", async () => {
  for (const n of files) {
    const r = await check(bytes(n), { name: n, proof: ["plain.jpg", "texture.jpg"].includes(n) ? PAR.proof : null, registry: PAR.registry, pixels: PAR.pixels[n], now: PAR.now });
    assert.deepEqual(plain(r), PAR.check[n], n);
  }
  const stamps = Object.fromEntries(files.map((n) => [n, PAR.check[n].verdict.stamp]));
  assert.deepEqual(stamps, {
    "ai-sd.png": "AI-GENERATED", "c2pa-ai.jpg": "AI-GENERATED", "c2pa-camera.jpg": "VERIFIED", "c2pa-forged.jpg": "ALTERED",
    "c2pa-tampered.jpg": "ALTERED", "c2pa.png": "VERIFIED", "copymove.jpg": "SUSPICIOUS", "exif-camera.jpg": "UNSIGNED",
    "exif-edited.jpg": "SUSPICIOUS", "plain.jpg": "VERIFIED", "plain.png": "SUSPICIOUS", /* a forged registry entry claims it */ "signed-ec.pdf": "VERIFIED",
    "signed-modified.pdf": "SUSPICIOUS", "signed-tampered.pdf": "ALTERED", "signed.pdf": "VERIFIED", "spliced.jpg": "UNSIGNED",
    "texture.jpg": "ALTERED",
  });
});

test("the published registry and samples are valid", async () => {
  const reg = JSON.parse(readFileSync(new URL("../docs/registry/registry.json", import.meta.url), "utf8"));
  for (const p of reg.proofs) assert.ok(await P.checkSig(p), p.file.name);
  const sample = new Uint8Array(readFileSync(new URL("../docs/samples/registered.jpg", import.meta.url)));
  const hits = await P.registryLookup(reg, await P.sha256(sample));
  assert.equal(hits.length, 1); assert.equal(hits[0].known, true);
});

test("CBOR round-trips", () => {
  const v = { a: 1, b: [true, null, -5, "текст"], c: new Uint8Array([1, 2, 3]), d: 70000, e: 1.5 };
  assert.deepEqual(decode(encode(v)), v);
});
