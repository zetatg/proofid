"""Tiny DER/ASN.1 reader for X.509 certificates and CMS (PKCS#7) signatures."""
from __future__ import annotations

import calendar

OIDS = {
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
    # Kazakhstan NCA / GOST families: detected, not verified
    "1.2.398.3.10.1.1.1.1": "GOST 34.310 (KZ)", "1.2.398.3.10.1.1.1.2": "GOST 34.310 (KZ)", "1.2.398.3.10.1.1.2.3.2": "GOST 34.310-2004 (KZ)",
    "1.2.398.3.10.1.3.1": "GOST 34.311 (KZ)", "1.2.643.7.1.1.3.2": "GOST R 34.10-2012", "1.2.643.7.1.1.2.2": "GOST R 34.11-2012",
}


class DERError(ValueError):
    pass


class Node:
    __slots__ = ("tag", "start", "vs", "ve", "b")

    def __init__(self, b, tag, start, vs, ve):
        self.b, self.tag, self.start, self.vs, self.ve = b, tag, start, vs, ve

    @property
    def value(self):
        return self.b[self.vs:self.ve]

    @property
    def raw(self):
        return self.b[self.start:self.ve]

    @property
    def constructed(self):
        return bool(self.tag & 0x20)

    def children(self):
        out, i = [], self.vs
        while i < self.ve:
            n = read(self.b, i)
            out.append(n)
            i = n.ve
        return out

    def __getitem__(self, k):
        return self.children()[k]


def read(b, i=0):
    if i + 2 > len(b):
        raise DERError("truncated")
    tag, ln = b[i], b[i + 1]
    j = i + 2
    if ln & 0x80:
        k = ln & 0x7F
        if k == 0 or k > 4 or j + k > len(b):
            raise DERError("bad length")
        ln = int.from_bytes(b[j:j + k], "big")
        j += k
    if j + ln > len(b):
        raise DERError("truncated")
    return Node(b, tag, i, j, j + ln)


def oid(v):
    first = v[0]
    parts = [first // 40 if first < 80 else 2, first % 40 if first < 80 else first - 80]
    n = 0
    for x in v[1:]:
        n = (n << 7) | (x & 0x7F)
        if not x & 0x80:
            parts.append(n)
            n = 0
    return ".".join(map(str, parts))


def name_of(o):
    return OIDS.get(o, o)


def text(node):
    v = node.value
    if node.tag == 0x1E:
        return v.decode("utf-16-be", "replace")
    return v.decode("utf-8" if node.tag == 0x0C else "latin-1", "replace")


def dn(node):
    d = {}
    for rdn in node.children():
        for atv in rdn.children():
            k, v = atv.children()[:2]
            key = name_of(oid(k.value))
            d.setdefault(key, text(v))
    return d


def time(node):
    s = node.value.decode("ascii")
    if node.tag == 0x17:
        yy = int(s[:2]); y, rest = (1900 + yy if yy >= 50 else 2000 + yy), s[2:]
    else:
        y, rest = int(s[:4]), s[4:]
    return calendar.timegm((y, int(rest[0:2]), int(rest[2:4]), int(rest[4:6]), int(rest[6:8]),
                            int(rest[8:10]) if rest[8:10].isdigit() else 0, 0, 0, 0))


def cert(raw):
    """Parse an X.509 certificate (DER) into the fields ProofID shows and verifies."""
    c = read(raw)
    tbs, sigalg, sig = c.children()[:3]
    f = tbs.children()
    k = 1 if f[0].tag == 0xA0 else 0
    serial, issuer, validity, subject, spki = f[k], f[k + 2], f[k + 3], f[k + 4], f[k + 5]
    nb, na = validity.children()[:2]
    alg = spki.children()[0].children()
    key_alg = name_of(oid(alg[0].value))
    curve = name_of(oid(alg[1].value)) if len(alg) > 1 and alg[1].tag == 0x06 else None
    is_ca = False
    for ext in f[k + 6:]:
        if ext.tag == 0xA3:
            for e in ext.children()[0].children():
                parts = e.children()
                if oid(parts[0].value) == "2.5.29.19":
                    inner = read(parts[-1].value).children()
                    is_ca = bool(inner and inner[0].tag == 0x01 and inner[0].value[:1] != b"\x00")
    return {"subject": dn(subject), "issuer": dn(issuer), "serial": serial.value.hex(),
            "not_before": time(nb), "not_after": time(na), "key_alg": key_alg, "curve": curve,
            "sig_alg": name_of(oid(sigalg.children()[0].value)), "is_ca": is_ca,
            "self_signed": issuer.raw == subject.raw,
            "_spki": spki.raw, "_tbs": tbs.raw, "_sig": sig.value[1:], "_issuer_raw": issuer.raw, "_subject_raw": subject.raw,
            "_serial_raw": serial.value}


def label(c):
    s = c["subject"]
    return s.get("CN") or s.get("O") or s.get("OU") or "(no name)"
