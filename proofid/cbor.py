"""Minimal CBOR (RFC 8949) encode/decode: enough for C2PA claims, assertions and COSE."""
from __future__ import annotations

import struct


class Tag:
    def __init__(self, tag, value):
        self.tag, self.value = tag, value

    def __eq__(self, o):
        return isinstance(o, Tag) and (o.tag, o.value) == (self.tag, self.value)

    def __repr__(self):
        return f"Tag({self.tag}, {self.value!r})"


def _head(major, n):
    if n < 24:
        return bytes([major << 5 | n])
    for ai, fmt in ((24, ">B"), (25, ">H"), (26, ">I"), (27, ">Q")):
        if n < 1 << (8 * struct.calcsize(fmt)):
            return bytes([major << 5 | ai]) + struct.pack(fmt, n)
    raise ValueError("int too large")


def dumps(v):
    if v is None:
        return b"\xf6"
    if v is True:
        return b"\xf5"
    if v is False:
        return b"\xf4"
    if isinstance(v, int):
        return _head(0, v) if v >= 0 else _head(1, -1 - v)
    if isinstance(v, float):
        return b"\xfb" + struct.pack(">d", v)
    if isinstance(v, (bytes, bytearray)):
        return _head(2, len(v)) + bytes(v)
    if isinstance(v, str):
        b = v.encode("utf-8")
        return _head(3, len(b)) + b
    if isinstance(v, (list, tuple)):
        return _head(4, len(v)) + b"".join(dumps(x) for x in v)
    if isinstance(v, dict):
        return _head(5, len(v)) + b"".join(dumps(k) + dumps(x) for k, x in v.items())
    if isinstance(v, Tag):
        return _head(6, v.tag) + dumps(v.value)
    raise TypeError(type(v))


def loads(b):
    v, i = _dec(b, 0)
    return v


def loads_prefix(b, i=0):
    """Decode one item starting at i -> (value, end)."""
    return _dec(b, i)


def _arg(b, i, ai):
    if ai < 24:
        return ai, i
    size = {24: 1, 25: 2, 26: 4, 27: 8}.get(ai)
    if size is None:
        raise ValueError("indefinite or reserved length not supported")
    if i + size > len(b):
        raise ValueError("truncated")
    return int.from_bytes(b[i:i + size], "big"), i + size


def _dec(b, i):
    if i >= len(b):
        raise ValueError("truncated")
    ib = b[i]; i += 1
    major, ai = ib >> 5, ib & 31
    if major == 7:
        if ai == 20: return False, i
        if ai == 21: return True, i
        if ai in (22, 23): return None, i
        if ai == 25:
            h = int.from_bytes(b[i:i + 2], "big"); i += 2
            s, e, m = h >> 15, (h >> 10) & 31, h & 1023
            val = (m / 1024) * 2 ** -14 if e == 0 else float("inf") if e == 31 else (1 + m / 1024) * 2 ** (e - 15)
            return (-val if s else val), i
        if ai == 26: return struct.unpack(">f", b[i:i + 4])[0], i + 4
        if ai == 27: return struct.unpack(">d", b[i:i + 8])[0], i + 8
        raise ValueError("unsupported simple value")
    n, i = _arg(b, i, ai)
    if major == 0: return n, i
    if major == 1: return -1 - n, i
    if major == 2:
        if i + n > len(b): raise ValueError("truncated")
        return bytes(b[i:i + n]), i + n
    if major == 3:
        if i + n > len(b): raise ValueError("truncated")
        return bytes(b[i:i + n]).decode("utf-8", "replace"), i + n
    if major == 4:
        out = []
        for _ in range(n):
            v, i = _dec(b, i); out.append(v)
        return out, i
    if major == 5:
        out = {}
        for _ in range(n):
            k, i = _dec(b, i); v, i = _dec(b, i)
            out[k if not isinstance(k, (list, dict)) else repr(k)] = v
        return out, i
    v, i = _dec(b, i)
    return Tag(n, v), i
