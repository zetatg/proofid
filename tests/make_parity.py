"""Write tests/parity.json (and two gray-pixel dumps) from the Python side; tests/proofid.test.mjs checks JS against it.

Run after tests/make_fixtures.py:  python tests/make_parity.py
"""
import json
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from proofid import c2pa, check as C, meta, pdfsig, pixels, proof as P  # noqa: E402

FX = ROOT / "tests" / "fixtures"
NOW = 1796000000
# A fixed test key (never used for anything real) so signatures are reproducible.
KEY = {"proofid-key": 1, "name": "Parity Тест", "public": "", "private": "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8"}


def synthetic_diff(w, h):
    return [((i * 7919) % 13) + (40 if (60 <= i % w < 92 and 40 <= i // w < 72) else 0) for i in range(w * h)]


def main():
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
    from cryptography.hazmat.primitives import serialization
    pk = Ed25519PrivateKey.from_private_bytes(P.unb64u(KEY["private"]))
    KEY["public"] = P.b64u(pk.public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw))
    files = sorted(p for p in FX.iterdir() if p.suffix in (".jpg", ".png", ".pdf"))
    data = {p.name: p.read_bytes() for p in files}
    plain = data["plain.jpg"]
    proof = P.sign(plain, "plain.jpg", KEY, "parity — заметка", signed_at="2026-12-07T10:00:00Z")
    stranger = P.sign(data["plain.png"], "plain.png", {**KEY, "name": "Stranger"}, "", signed_at="2026-12-07T10:00:00Z")
    stranger["signer"]["name"] = "Someone Else"            # breaks the signature on purpose
    reg = P.empty_registry()
    P.registry_add(reg, proof, url="https://example.org/me")
    reg["proofs"].append(stranger)
    out = {"now": NOW, "key": KEY, "locked": P.lock(KEY, "parity pass", 1000), "proof": proof, "registry": reg,
           "c2pa": {}, "pdf": {}, "meta": {}, "jpeg": {}, "pixels": {}, "check": {}}
    for n, b in data.items():
        if n.endswith(".pdf"):
            out["pdf"][n] = pdfsig.verify(b)
        else:
            out["c2pa"][n] = c2pa.verify(b)
            m = meta.inspect(b, now=NOW)
            m.pop("_thumb", None)
            out["meta"][n] = m
            out["jpeg"][n] = pixels.jpeg_report(b)
        px = C.pixel_report(b) if n.endswith(".jpg") else None
        out["pixels"][n] = px
        out["check"][n] = C.check(b, n, proof=proof if n in ("plain.jpg", "texture.jpg") else None,
                                  registry=reg, pixel_report=px, now=NOW)
    for n in ("copymove.jpg", "texture.jpg"):
        g, w, h = pixels.decode_gray(data[n])
        (FX / n.replace(".jpg", ".gray")).write_bytes(struct.pack("<HH", w, h) + bytes(g))
        out["copymove_" + n] = pixels.copymove(g, w, h)
    out["ela_synthetic"] = pixels.ela_stats(synthetic_diff(160, 120), 160, 120)
    (ROOT / "tests" / "parity.json").write_text(json.dumps(out, sort_keys=True, ensure_ascii=False, indent=1) + "\n", "utf-8")
    print("wrote tests/parity.json")


if __name__ == "__main__":
    main()
