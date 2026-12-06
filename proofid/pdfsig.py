"""Digital signatures in PDFs (diplomas, contracts, statements). Parsing mirrored in docs/pdfsig.js.

For each signature: which bytes it covers, who signed (certificate), when, why; whether the
covered bytes still hash to the signed digest; whether the CMS signature verifies; whether the
certificate chain links up; and whether anything was added to the file after signing.
"""
from __future__ import annotations

import hashlib
import re

from . import der

BR = re.compile(rb"/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]")
FIELDS = {"name": rb"/Name\s*\(((?:\\.|[^\\)])*)\)", "reason": rb"/Reason\s*\(((?:\\.|[^\\)])*)\)",
          "location": rb"/Location\s*\(((?:\\.|[^\\)])*)\)", "date": rb"/M\s*\((D:[^)]*)\)", "subfilter": rb"/SubFilter\s*/([A-Za-z0-9.]+)"}
HASHES = {"sha1": "sha1", "sha256": "sha256", "sha384": "sha384", "sha512": "sha512"}


def _pdf_string(s):
    s = re.sub(rb"\\([nrtbf()\\])", lambda m: {b"n": b"\n", b"r": b"\r", b"t": b"\t", b"b": b"\b", b"f": b"\f"}.get(m.group(1), m.group(1)), s)
    if s.startswith(b"\xfe\xff"):
        return s[2:].decode("utf-16-be", "replace")
    return s.decode("latin-1")


def _pdf_date(d):
    m = re.match(r"D:(\d{4})(\d\d)?(\d\d)?(\d\d)?(\d\d)?(\d\d)?([Z+\-])?(\d\d)?'?(\d\d)?", d)
    if not m:
        return d
    y, mo, dd, h, mi, s, z, th, tm = m.groups()
    out = f"{y}-{mo or '01'}-{dd or '01'} {h or '00'}:{mi or '00'}:{s or '00'}"
    if z and z != "Z" and th:
        out += f" {z}{th}:{tm or '00'}"
    elif z == "Z":
        out += " UTC"
    return out


def find(b):
    """All signature fields -> list of dicts (no crypto yet)."""
    sigs, seen = [], set()
    for m in BR.finditer(b):
        r = tuple(int(x) for x in m.groups())
        if r in seen or r[1] <= 0 or r[2] <= r[1] or r[2] + r[3] > len(b):
            continue
        seen.add(r)
        c0, c1 = r[1], r[2]
        hexs = b[c0 + 1:c1 - 1].strip()
        try:
            h = re.sub(rb"\s+", b"", hexs).decode("ascii")
            cms = bytes.fromhex(h if len(h) % 2 == 0 else h + "0")   # zero padding after the DER is ignored
        except (ValueError, UnicodeDecodeError):
            cms = b""
        window = b[max(0, m.start() - 3000):min(len(b), c1 + 2000)]
        info = {}
        for k, pat in FIELDS.items():
            mm = list(re.finditer(pat, window))
            if mm:
                # the occurrence nearest to this signature's ByteRange
                anchor = m.start() - max(0, m.start() - 3000)
                best = min(mm, key=lambda x: abs(x.start() - anchor))
                v = best.group(1)
                info[k] = _pdf_date(v.decode("latin-1")) if k == "date" else v.decode("latin-1") if k == "subfilter" else _pdf_string(v)
        end = r[2] + r[3]
        tail = b[end:].strip()
        sigs.append({"byte_range": list(r), "covers_whole_file": end == len(b) or tail in (b"", b"%%EOF"),
                     "added_after": len(b) - end if tail not in (b"", b"%%EOF") else 0, "_cms": cms, **info})
    return sigs


def parse_cms(cms):
    """CMS SignedData -> digest alg, signed attributes, signature, certificates, signer cert."""
    ci = der.read(cms)
    kids = ci.children()
    if der.oid(kids[0].value) != "1.2.840.113549.1.7.2":
        raise ValueError("not CMS SignedData")
    sd = kids[1].children()[0].children()
    certs, signer_infos = [], None
    for node in sd[3:]:
        if node.tag == 0xA0:
            certs = [c.raw for c in node.children() if c.tag == 0x30]
        elif node.tag == 0x31:
            signer_infos = node
    si = signer_infos.children()[0].children()
    sid, digest_alg = si[1], der.name_of(der.oid(si[2].children()[0].value))
    k = 3
    attrs, attrs_raw = {}, None
    if si[k].tag == 0xA0:
        attrs_raw = b"\x31" + si[k].raw[1:]       # signed as a SET OF, not [0]
        for a in si[k].children():
            parts = a.children()
            key = der.name_of(der.oid(parts[0].value))
            vals = parts[1].children()
            if key == "messageDigest":
                attrs[key] = vals[0].value
            elif key == "signingTime":
                attrs[key] = der.time(vals[0])
            elif key == "contentType":
                attrs[key] = der.name_of(der.oid(vals[0].value))
        k += 1
    sig_alg = der.name_of(der.oid(si[k].children()[0].value))
    signature = si[k + 1].value
    parsed = [der.cert(c) for c in certs]
    signer = None
    if sid.tag == 0x30:
        issuer_raw, serial = sid.children()[0].raw, sid.children()[1].value
        signer = next((c for c in parsed if c["_issuer_raw"] == issuer_raw and c["_serial_raw"] == serial), None)
    if signer is None and parsed:
        signer = next((c for c in parsed if not c["is_ca"]), parsed[0])
    return {"digest_alg": digest_alg, "sig_alg": sig_alg, "attrs": attrs, "_attrs_raw": attrs_raw,
            "_signature": signature, "certs": parsed, "signer": signer}


def range_digest(b, br, alg):
    h = hashlib.new(HASHES.get(alg, "sha256"))
    h.update(b[br[0]:br[0] + br[1]]); h.update(b[br[2]:br[2] + br[3]])
    return h.digest()


def chain(certs, signer):
    """Order signer -> issuer -> ... using the certificates in the file."""
    out, cur, seen = [], signer, set()
    while cur is not None and id(cur) not in seen:
        out.append(cur); seen.add(id(cur))
        if cur["self_signed"]:
            break
        cur = next((c for c in certs if c["_subject_raw"] == cur["_issuer_raw"]), None)
    return out


def _verify(spki, sig_alg, digest_alg, msg, sig):
    if "GOST" in sig_alg or "GOST" in digest_alg or sig_alg.startswith("1.2.398") or sig_alg.startswith("1.2.643"):
        return "unsupported-gost"
    try:
        from cryptography.exceptions import InvalidSignature
        from cryptography.hazmat.primitives import hashes, serialization
        from cryptography.hazmat.primitives.asymmetric import ec, padding, rsa
    except ImportError:
        return "unsupported"
    h = {"sha1": hashes.SHA1(), "sha256": hashes.SHA256(), "sha384": hashes.SHA384(), "sha512": hashes.SHA512()}
    name = sig_alg.lower()
    algo = next((v for k, v in h.items() if k in name), h.get(digest_alg, hashes.SHA256()))
    try:
        key = serialization.load_der_public_key(spki)
        if isinstance(key, rsa.RSAPublicKey):
            if "pss" in name:
                key.verify(sig, msg, padding.PSS(padding.MGF1(algo), algo.digest_size), algo)
            else:
                key.verify(sig, msg, padding.PKCS1v15(), algo)
        elif isinstance(key, ec.EllipticCurvePublicKey):
            key.verify(sig, msg, ec.ECDSA(algo))
        else:
            return "unsupported"
        return "valid"
    except InvalidSignature:
        return "invalid"
    except (ValueError, TypeError):
        return "unsupported"


def verify(b):
    """-> list of signature reports."""
    out = []
    for s in find(b):
        rep = {k: v for k, v in s.items() if not k.startswith("_")}
        try:
            c = parse_cms(s["_cms"])
        except (ValueError, IndexError, AttributeError, der.DERError) as e:
            rep.update(error=f"unreadable signature data ({e})", integrity="unknown", signature="invalid")
            out.append(rep); continue
        rep["digest_alg"], rep["sig_alg"] = c["digest_alg"], c["sig_alg"]
        rep["signing_time"] = c["attrs"].get("signingTime")
        md = c["attrs"].get("messageDigest")
        rep["integrity"] = "unknown" if md is None else ("intact" if range_digest(b, s["byte_range"], c["digest_alg"]) == md else "modified")
        signer = c["signer"]
        if signer is None:
            rep["signature"] = "invalid"; rep["error"] = "no signer certificate in the file"
        else:
            msg = c["_attrs_raw"] if c["_attrs_raw"] else None
            if msg is None:   # no signed attributes: the signature is directly over the document bytes
                msg = b[s["byte_range"][0]:s["byte_range"][0] + s["byte_range"][1]] + b[s["byte_range"][2]:s["byte_range"][2] + s["byte_range"][3]]
            rep["signature"] = _verify(signer["_spki"], c["sig_alg"], c["digest_alg"], msg, c["_signature"])
        ch = chain(c["certs"], signer) if signer else []
        rep["chain"] = [{k: v for k, v in x.items() if not k.startswith("_")} for x in ch]
        links = []
        for a, issuer in zip(ch, ch[1:] + ([ch[-1]] if ch and ch[-1]["self_signed"] else [])):
            links.append(_verify(issuer["_spki"], a["sig_alg"], "sha256", a["_tbs"], a["_sig"]))
        rep["chain_links"] = links
        rep["chain_complete"] = bool(ch) and ch[-1]["self_signed"]
        t = rep["signing_time"]
        rep["cert_valid_at_signing"] = None if (t is None or signer is None) else signer["not_before"] <= t <= signer["not_after"]
        out.append(rep)
    return out
