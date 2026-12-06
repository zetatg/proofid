"""Read C2PA Content Credentials: the signed history some cameras, Adobe tools and AI
generators embed in images. Parsing is pure (mirrored in docs/c2pa.js); verification
checks the COSE signature over the claim, the hashes of each assertion, and the hash
that binds the manifest to the file's own bytes.
"""
from __future__ import annotations

import hashlib
import json
import struct

from . import cbor, der

AI_SOURCES = ("trainedAlgorithmicMedia", "compositeWithTrainedAlgorithmicMedia", "algorithmicMedia",
              "compositeSynthetic", "trainedAlgorithmicData")
COSE_ALGS = {-7: "ES256", -35: "ES384", -36: "ES512", -37: "PS256", -38: "PS384", -39: "PS512", -8: "EdDSA"}


# --- locating the manifest store ------------------------------------------------------------

def locate(b):
    """-> (jumbf_bytes, [(start, length)] of the file ranges that hold it) or (None, [])."""
    if b[:3] == b"\xff\xd8\xff":
        parts, ranges, i = {}, [], 2
        while i + 4 <= len(b) and b[i] == 0xFF:
            m = b[i + 1]
            if m in (0xD9, 0xDA):
                break
            ln = struct.unpack(">H", b[i + 2:i + 4])[0]
            seg = b[i + 4:i + 2 + ln]
            if m == 0xEB and seg[:2] == b"JP" and len(seg) >= 16:
                inst, seq = struct.unpack(">HI", seg[2:8])
                payload = seg[8:]
                if payload[4:8] == b"jumb":
                    parts.setdefault(inst, []).append((seq, payload))
                    ranges.append((i, 2 + ln))
            i += 2 + ln
        for inst, segs in parts.items():
            segs.sort()
            data = segs[0][1] + b"".join(p[8:] for _, p in segs[1:])
            if _is_c2pa(data):
                return data, ranges
        return None, []
    if b[:8] == b"\x89PNG\r\n\x1a\n":
        i = 8
        while i + 8 <= len(b):
            ln, typ = struct.unpack(">I4s", b[i:i + 8])
            if typ == b"caBX":
                return b[i + 8:i + 8 + ln], [(i, 12 + ln)]
            if typ == b"IEND":
                break
            i += 12 + ln
        return None, []
    # anything else (HEIC/MP4/PDF...): look for a top-level c2pa superbox
    k = b.find(b"jumb")
    while k >= 4:
        start = k - 4
        size = struct.unpack(">I", b[start:k])[0]
        if 16 < size <= len(b) - start and _is_c2pa(b[start:start + size]):
            return b[start:start + size], [(start, size)]
        k = b.find(b"jumb", k + 4)
    return None, []


def _is_c2pa(data):
    try:
        sb = superbox(data, 0, len(data))
        return sb is not None and sb["uuid4"] == "c2pa"
    except (ValueError, struct.error, IndexError):
        return False


# --- JUMBF boxes ---------------------------------------------------------------------------------

def boxes(b, s, e):
    out = []
    while s + 8 <= e:
        size, typ = struct.unpack(">I4s", b[s:s + 8])
        hdr = 8
        if size == 1:
            size, hdr = struct.unpack(">Q", b[s + 8:s + 16])[0], 16
        elif size == 0:
            size = e - s
        if size < hdr or s + size > e:
            raise ValueError("bad JUMBF box")
        out.append((typ.decode("latin-1"), s, s + hdr, s + size))
        s += size
    return out


def superbox(b, s, e):
    """Parse a 'jumb' superbox at [s, e) -> {label, uuid4, start, end, payload, content:[...]}"""
    bx = boxes(b, s, e)
    if not bx or bx[0][0] != "jumb":
        return None
    _, bs, ps, be = bx[0]
    inner = boxes(b, ps, be)
    if not inner or inner[0][0] != "jumd":
        raise ValueError("superbox without description")
    _, ds, dps, de = inner[0]
    d = b[dps:de]
    uuid4, toggles, label = d[:4].decode("latin-1"), d[16], ""
    if toggles & 0x02:
        end = d.index(b"\x00", 17)
        label = d[17:end].decode("utf-8", "replace")
    content = []
    for typ, cs, cps, ce in inner[1:]:
        if typ == "jumb":
            content.append(superbox(b, cs, ce))
        else:
            content.append({"type": typ, "data": b[cps:ce]})
    return {"label": label, "uuid4": uuid4, "start": bs, "end": be, "payload_start": ps, "content": content}


def _first_data(sb, kind=None):
    for c in sb["content"]:
        if c and "type" in c and (kind is None or c["type"] == kind):
            return c
    return None


def _decode_assertion(sb):
    c = _first_data(sb)
    if c is None:
        return None
    try:
        if c["type"] == "cbor":
            return cbor.loads(c["data"])
        if c["type"] == "json":
            return json.loads(c["data"].decode("utf-8"))
    except (ValueError, UnicodeDecodeError):
        return None
    return None


# --- parsing --------------------------------------------------------------------------------------

def parse(b):
    """Pure parse of a file's Content Credentials. -> dict, or None if there are none."""
    data, ranges = locate(b)
    if data is None:
        return None
    store = superbox(data, 0, len(data))
    manifests = [m for m in store["content"] if m and m.get("uuid4") in ("c2ma", "c2um")]
    if not manifests:
        return {"error": "Content Credentials found but no manifest inside", "ranges": ranges}
    out = {"ranges": ranges, "manifests": []}
    for m in manifests:
        out["manifests"].append(_manifest(data, m))
    out["active"] = out["manifests"][-1]
    return out


def _manifest(data, m):
    kids = [c for c in m["content"] if c and "label" in c]
    find = lambda pred: next((c for c in kids if pred(c)), None)
    store = find(lambda c: c["uuid4"] == "c2as")
    claim_sb = find(lambda c: c["uuid4"] == "c2cl")
    sig_sb = find(lambda c: c["uuid4"] == "c2cs")
    res = {"label": m["label"], "update": m["uuid4"] == "c2um", "assertions": [], "claim": None, "signature": None}
    assertion_boxes = {}
    for a in (store["content"] if store else []):
        if not a or "label" not in a:
            continue
        assertion_boxes[a["label"]] = a
        res["assertions"].append({"label": a["label"], "value": _decode_assertion(a)})
    if claim_sb:
        cd = _first_data(claim_sb, "cbor")
        claim = cbor.loads(cd["data"]) if cd else {}
        res["claim_bytes"] = cd["data"] if cd else b""
        res["claim_version"] = 2 if claim_sb["label"].endswith(".v2") else 1
        info = claim.get("claim_generator_info")
        if isinstance(info, list) and info:
            info = info[0]
        gen = claim.get("claim_generator") or (info.get("name") if isinstance(info, dict) else None)
        if isinstance(info, dict) and info.get("version") and gen and info.get("version") not in gen:
            gen = f"{gen} {info['version']}"
        refs = claim.get("assertions") or (claim.get("created_assertions", []) + claim.get("gathered_assertions", []))
        res["claim"] = {"generator": gen, "title": claim.get("dc:title"), "format": claim.get("dc:format"),
                        "instance_id": claim.get("instanceID"), "alg": claim.get("alg", "sha256")}
        res["refs"] = []
        for r in refs if isinstance(refs, list) else []:
            if isinstance(r, dict) and "url" in r:
                lbl = r["url"].rstrip("/").split("/")[-1].split("=")[-1]
                res["refs"].append({"label": lbl, "hash": r.get("hash", b""), "alg": r.get("alg") or res["claim"]["alg"]})
        res["_assertion_boxes"] = {k: (data[v["payload_start"]:v["end"]], data[v["start"]:v["end"]]) for k, v in assertion_boxes.items()}
    if sig_sb:
        sd = _first_data(sig_sb, "cbor")
        try:
            cose = cbor.loads(sd["data"])
            if isinstance(cose, cbor.Tag):
                cose = cose.value
            prot_b, unprot, _payload, sig = cose
            prot = cbor.loads(prot_b) if prot_b else {}
            chain = prot.get(33) or (unprot or {}).get(33) or (unprot or {}).get("x5chain")
            chain = [chain] if isinstance(chain, bytes) else list(chain or [])
            res["signature"] = {"alg": COSE_ALGS.get(prot.get(1), str(prot.get(1))), "_protected": prot_b, "_sig": sig,
                                "certs": [der.cert(c) for c in chain], "_chain": chain,
                                "timestamped": bool((unprot or {}).get("sigTst") or (unprot or {}).get("sigTst2"))}
        except (ValueError, TypeError, IndexError, der.DERError) as e:
            res["signature"] = {"error": f"unreadable signature ({e})"}
    res.update(summarize(res["assertions"]))
    return res


def summarize(assertions):
    """Human-level facts from the assertions: actions, AI generation, ingredients, author."""
    actions, ai, ingredients, authors = [], False, [], []
    for a in assertions:
        lbl, v = a["label"], a["value"]
        if lbl.startswith("c2pa.actions") and isinstance(v, dict):
            for act in v.get("actions", []):
                if not isinstance(act, dict):
                    continue
                src = str(act.get("digitalSourceType", ""))
                agent = act.get("softwareAgent")
                if isinstance(agent, dict):
                    agent = agent.get("name")
                if any(src.endswith(s) for s in AI_SOURCES):
                    ai = True
                actions.append({"action": str(act.get("action", "")).replace("c2pa.", ""), "agent": agent,
                                "when": act.get("when"), "source": src.rsplit("/", 1)[-1] or None})
        elif lbl.startswith("c2pa.ingredient") and isinstance(v, dict):
            ingredients.append({"title": v.get("dc:title") or v.get("title"), "relationship": v.get("relationship")})
        elif lbl in ("stds.schema-org.CreativeWork", "cawg.metadata") and isinstance(v, dict):
            for au in v.get("author", []) if isinstance(v.get("author"), list) else []:
                if isinstance(au, dict) and au.get("name"):
                    authors.append(au["name"])
        elif lbl.startswith("c2pa.training-mining") or lbl.startswith("cawg.training-mining"):
            pass
    return {"actions": actions, "ai_generated": ai, "ingredients": ingredients, "authors": authors}


def data_hash_of(manifest):
    for a in manifest["assertions"]:
        if a["label"].startswith("c2pa.hash.data") and isinstance(a["value"], dict):
            return a["value"]
    return None


def file_hash(b, exclusions, alg="sha256"):
    h = hashlib.new(alg.replace("-", ""))
    pos = 0
    for ex in sorted(exclusions, key=lambda x: x["start"]):
        h.update(b[pos:ex["start"]])
        pos = ex["start"] + ex["length"]
    h.update(b[pos:])
    return h.digest()


# --- verification ---------------------------------------------------------------------------------

def sig_structure(protected, claim_bytes):
    return cbor.dumps(["Signature1", protected, b"", claim_bytes])


def verify(b, parsed=None):
    """Full check of the active manifest. -> dict of results (needs the `cryptography` package)."""
    parsed = parsed or parse(b)
    if parsed is None:
        return {"present": False}
    if "error" in parsed:
        return {"present": True, "error": parsed["error"]}
    m = parsed["active"]
    out = {"present": True, "manifests": len(parsed["manifests"]), "generator": (m["claim"] or {}).get("generator"),
           "title": (m["claim"] or {}).get("title"), "actions": m["actions"], "ai_generated": m["ai_generated"],
           "ingredients": m["ingredients"], "authors": m["authors"]}
    # 1. assertion hashes
    ok = bad = 0
    for r in m.get("refs", []):
        pair = m["_assertion_boxes"].get(r["label"])
        if pair is None:
            bad += 1
            continue
        alg = str(r["alg"]).replace("-", "")
        if any(hashlib.new(alg, x).digest() == r["hash"] for x in pair):
            ok += 1
        else:
            bad += 1
    out["assertions"] = {"ok": ok, "bad": bad}
    # 2. the file's bytes
    dh = data_hash_of(m)
    if dh is None:
        out["data_hash"] = "missing"
    else:
        got = file_hash(b, dh.get("exclusions", []), dh.get("alg") or (m["claim"] or {}).get("alg", "sha256"))
        out["data_hash"] = "match" if got == dh.get("hash") else "mismatch"
    # 3. signature
    s = m.get("signature")
    if not s or "error" in s:
        out["signature"] = "invalid" if s else "missing"
        out["signature_note"] = (s or {}).get("error", "no signature")
        return out
    out["signer"] = {k: v for k, v in s["certs"][0].items() if not k.startswith("_")} if s["certs"] else None
    out["chain"] = len(s["certs"])
    out["alg"] = s["alg"]
    out["timestamped"] = s["timestamped"]
    if not s["certs"]:
        out["signature"] = "invalid"; out["signature_note"] = "no certificate"
        return out
    out["signature"] = verify_sig(s["certs"][0]["_spki"], s["alg"], sig_structure(s["_protected"], m["claim_bytes"]), s["_sig"])
    return out


def verify_sig(spki, alg, msg, sig):
    """-> 'valid' | 'invalid' | 'unsupported'. COSE ECDSA signatures are raw r||s."""
    try:
        from cryptography.exceptions import InvalidSignature
        from cryptography.hazmat.primitives import hashes, serialization
        from cryptography.hazmat.primitives.asymmetric import ec, ed25519, padding, utils
    except ImportError:
        return "unsupported"
    try:
        key = serialization.load_der_public_key(spki)
        h = {"256": hashes.SHA256(), "384": hashes.SHA384(), "512": hashes.SHA512()}.get(alg[-3:])
        if alg.startswith("ES"):
            n = len(sig) // 2
            key.verify(utils.encode_dss_signature(int.from_bytes(sig[:n], "big"), int.from_bytes(sig[n:], "big")), msg, ec.ECDSA(h))
        elif alg.startswith("PS"):
            key.verify(sig, msg, padding.PSS(mgf=padding.MGF1(h), salt_length=h.digest_size), h)
        elif alg == "EdDSA" and isinstance(key, ed25519.Ed25519PublicKey):
            key.verify(sig, msg)
        else:
            return "unsupported"
        return "valid"
    except InvalidSignature:
        return "invalid"
    except (ValueError, TypeError):
        return "unsupported"
